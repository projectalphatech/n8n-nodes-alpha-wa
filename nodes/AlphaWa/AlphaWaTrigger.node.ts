import {
	NodeOperationError,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import { baseUrl, verifySignature, withHook, withoutHook, type Hook } from './helpers';

async function hooksApi(this: IHookFunctions, hooks?: Hook[]): Promise<Hook[]> {
	const creds = await this.getCredentials('alphaWaApi');
	const id = String(this.getNodeParameter('numberId')).trim();
	if (!id) throw new NodeOperationError(this.getNode(), 'Number ID is required');
	const res = (await this.helpers.httpRequestWithAuthentication.call(this, 'alphaWaApi', {
		method: hooks ? 'PUT' : 'GET',
		url: `${baseUrl(creds.baseUrl as string)}/sessions/${encodeURIComponent(id)}/webhooks`,
		body: hooks ? { urls: hooks } : undefined,
		json: true,
	})) as { hooks?: Hook[] };
	return res.hooks ?? [];
}

export class AlphaWaTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'alpha-wa-engine Trigger',
		name: 'alphaWaTrigger',
		icon: 'file:alphawa.svg',
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ") || "all events"}}',
		description: 'Starts the workflow on WhatsApp events from alpha-wa-engine',
		defaults: { name: 'alpha-wa-engine Trigger' },
		inputs: [],
		outputs: ['main'],
		credentials: [{ name: 'alphaWaApi', required: true }],
		webhooks: [{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' }],
		properties: [
			{
				displayName: 'This trigger needs a manager-mode engine and the admin token. It adds its URL to the number\'s webhooks (at most 5) and removes it when the workflow is deactivated.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Number ID',
				name: 'numberId',
				type: 'string',
				default: '',
				required: true,
				description: 'The number id on the manager (as in /n/{id}/)',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				default: ['messages.upsert'],
				description: 'Empty: every event. Ban Risk and Failover need engine v0.6 or later.',
				options: [
					{ name: 'Message Received', value: 'messages.upsert' },
					{ name: 'Message Delivered / Read', value: 'message.status' },
					{ name: 'Connection Update', value: 'connection.update' },
					{ name: 'QR Updated', value: 'qr.updated' },
					{ name: 'Logged Out', value: 'session.logout' },
					{ name: 'Call', value: 'call' },
					{ name: 'Ban Risk', value: 'ban.risk' },
					{ name: 'Failover', value: 'failover' },
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default') as string;
				const events = this.getNodeParameter('events', []) as string[];
				const mine = (await hooksApi.call(this)).find((h) => h.url === url);
				// Re-create when the event filter changed since activation.
				return !!mine && [...(mine.events ?? [])].sort().join() === [...events].sort().join();
			},
			// ponytail: GET then PUT replaces the whole list; two workflows activating at the same moment can drop one hook.
			async create(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default') as string;
				const events = this.getNodeParameter('events', []) as string[];
				const current = await hooksApi.call(this);
				let next: Hook[];
				try {
					next = withHook(current, url, events);
				} catch (e) {
					throw new NodeOperationError(this.getNode(), (e as Error).message);
				}
				await hooksApi.call(this, next);
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default') as string;
				const current = await hooksApi.call(this);
				if (current.some((h) => h.url === url)) await hooksApi.call(this, withoutHook(current, url));
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const creds = await this.getCredentials('alphaWaApi');
		const secret = String(creds.webhookSecret ?? '');
		if (secret) {
			// Re-serialized JSON never matches the engine's bytes, so without the raw body we can't verify.
			const raw = (req as unknown as { rawBody?: Buffer }).rawBody;
			if (!raw) {
				this.getResponseObject().status(500).send('raw body unavailable, cannot verify signature');
				return { noWebhookResponse: true };
			}
			if (!verifySignature(secret, raw, req.headers['x-alpha-signature'] as string | undefined)) {
				this.getResponseObject().status(401).send('bad signature');
				return { noWebhookResponse: true };
			}
		}
		const body = this.getBodyData() as IDataObject;
		// The engine filters by event already; this guards a hook someone edited by hand.
		const events = this.getNodeParameter('events', []) as string[];
		if (events.length && !events.includes(String(body.event))) return { webhookResponse: 'ignored' };
		return { workflowData: [this.helpers.returnJsonArray(body)] };
	}
}
