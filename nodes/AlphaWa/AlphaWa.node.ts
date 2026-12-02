import {
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestMethods,
	type INodeExecutionData,
	type INodeProperties,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { baseUrl, routePath, toJid } from './helpers';

const show = (...operation: string[]) => ({ show: { operation } });
const chatField = (ops: string[], required = true): INodeProperties => ({
	displayName: 'Chat ID',
	name: 'chatId',
	type: 'string',
	default: '',
	required,
	placeholder: '15551234567 or 15551234567@s.whatsapp.net',
	description: 'Phone digits, a person JID (@s.whatsapp.net or @lid) or a group JID (@g.us)',
	displayOptions: show(...ops),
});

export class AlphaWa implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'alpha-wa-engine',
		name: 'alphaWa',
		icon: 'file:alphawa.svg',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description: 'Send and read WhatsApp messages through alpha-wa-engine',
		defaults: { name: 'alpha-wa-engine' },
		inputs: ['main'],
		outputs: ['main'],
		credentials: [{ name: 'alphaWaApi', required: true }],
		properties: [
			{
				displayName: 'Number ID',
				name: 'numberId',
				type: 'string',
				default: '',
				description: 'The number id on a manager (as in /n/{id}/). Leave empty for a single-mode engine or a per-number key on its own URL.',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				default: 'sendText',
				options: [
					{ name: 'Send Text', value: 'sendText', action: 'Send a text message' },
					{ name: 'Send Media', value: 'sendMedia', action: 'Send a file from the engine host' },
					{ name: 'React', value: 'react', action: 'React to a message' },
					{ name: 'List Chats', value: 'listChats', action: 'List recent chats' },
					{ name: 'Get History', value: 'getHistory', action: 'Get messages of a chat' },
					{ name: 'Schedule Text', value: 'schedule', action: 'Schedule a text message' },
					{ name: 'List Scheduled', value: 'listScheduled', action: 'List scheduled sends' },
					{ name: 'Delete Scheduled', value: 'deleteScheduled', action: 'Delete a scheduled send' },
					{ name: 'Check Number', value: 'checkNumber', action: 'Check if numbers are on WhatsApp' },
					{ name: 'Delivery Status', value: 'deliveryStatus', action: 'Get delivered and read times' },
				],
			},
			chatField(['sendText', 'sendMedia', 'react', 'getHistory', 'schedule']),
			{ ...chatField(['deliveryStatus'], false), description: 'Only this chat. Empty: all chats.' },
			{
				displayName: 'Message',
				name: 'message',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
				required: true,
				displayOptions: show('sendText', 'schedule'),
			},
			{
				displayName: 'Reply To Message ID',
				name: 'replyTo',
				type: 'string',
				default: '',
				displayOptions: show('sendText'),
			},
			{
				displayName: 'File Path',
				name: 'filePath',
				type: 'string',
				default: '',
				required: true,
				description: 'Absolute path of the file on the engine host. Needs the admin token.',
				displayOptions: show('sendMedia'),
			},
			{
				displayName: 'Caption',
				name: 'caption',
				type: 'string',
				default: '',
				displayOptions: show('sendMedia'),
			},
			{
				displayName: 'Media Type',
				name: 'mediaType',
				type: 'options',
				default: '',
				options: [
					{ name: 'From File Type', value: '' },
					{ name: 'Image', value: 'image' },
					{ name: 'Video', value: 'video' },
					{ name: 'Document', value: 'document' },
					{ name: 'Audio', value: 'audio' },
					{ name: 'Sticker', value: 'sticker' },
				],
				displayOptions: show('sendMedia'),
			},
			{
				displayName: 'Voice Note',
				name: 'ptt',
				type: 'boolean',
				default: false,
				displayOptions: show('sendMedia'),
			},
			{
				displayName: 'Message ID',
				name: 'messageId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: show('react'),
			},
			{
				displayName: 'Emoji',
				name: 'emoji',
				type: 'string',
				default: '\u{1F44D}',
				description: 'Empty removes the reaction',
				displayOptions: show('react'),
			},
			{
				displayName: 'Our Message',
				name: 'fromMe',
				type: 'boolean',
				default: false,
				description: 'Whether the message was sent by this number',
				displayOptions: show('react'),
			},
			{
				displayName: 'Participant',
				name: 'participant',
				type: 'string',
				default: '',
				description: 'In a group: who sent the message (not needed when Our Message is on)',
				displayOptions: show('react'),
			},
			{
				displayName: 'Search Text',
				name: 'q',
				type: 'string',
				default: '',
				displayOptions: show('getHistory'),
			},
			{
				displayName: 'Before (Unix Seconds)',
				name: 'before',
				type: 'number',
				default: 0,
				description: 'For paging: only messages older than this. 0 = newest.',
				displayOptions: show('getHistory'),
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				displayOptions: show('listChats', 'getHistory', 'deliveryStatus'),
			},
			{
				displayName: 'Send At',
				name: 'at',
				type: 'dateTime',
				default: '',
				required: true,
				displayOptions: show('schedule'),
			},
			{
				displayName: 'Repeat',
				name: 'repeat',
				type: 'options',
				default: '',
				options: [
					{ name: 'Once', value: '' },
					{ name: 'Daily', value: 'daily' },
					{ name: 'Weekly', value: 'weekly' },
				],
				displayOptions: show('schedule'),
			},
			{
				displayName: 'Schedule ID',
				name: 'scheduleId',
				type: 'number',
				default: 0,
				required: true,
				displayOptions: show('deleteScheduled'),
			},
			{
				displayName: 'Phone Numbers',
				name: 'phones',
				type: 'string',
				default: '',
				required: true,
				placeholder: '15551234567, 201001234567',
				description: 'Comma-separated, with country code',
				displayOptions: show('checkNumber'),
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];
		const creds = await this.getCredentials('alphaWaApi');
		const base = baseUrl(creds.baseUrl as string);

		for (let i = 0; i < items.length; i++) {
			try {
				const p = (name: string, fallback?: unknown) => this.getNodeParameter(name, i, fallback) as any;
				const op = p('operation') as string;
				const chat = () => toJid(String(p('chatId', '')));
				let method: IHttpRequestMethods = 'POST';
				let route = '';
				let body: IDataObject | undefined;
				let qs: IDataObject | undefined;

				switch (op) {
					case 'sendText':
						route = '/send';
						body = { chatId: chat(), message: p('message') };
						if (p('replyTo', '')) body.replyTo = p('replyTo');
						break;
					case 'sendMedia':
						route = '/send-media';
						body = { chatId: chat(), filePath: p('filePath'), ptt: p('ptt', false) };
						if (p('caption', '')) body.caption = p('caption');
						if (p('mediaType', '')) body.mediaType = p('mediaType');
						break;
					case 'react':
						route = '/react';
						body = { chatId: chat(), messageId: p('messageId'), emoji: p('emoji', ''), fromMe: p('fromMe', false) };
						if (p('participant', '')) body.participant = toJid(p('participant'));
						break;
					case 'listChats':
						method = 'GET';
						route = '/chats';
						qs = { limit: p('limit', 50) };
						break;
					case 'getHistory':
						method = 'GET';
						route = '/history';
						qs = { chatId: chat(), limit: p('limit', 50) };
						if (p('q', '')) qs.q = p('q');
						if (p('before', 0)) qs.before = p('before');
						break;
					case 'schedule':
						route = '/schedule';
						body = { at: new Date(p('at')).toISOString(), body: { chatId: chat(), message: p('message') } };
						if (p('repeat', '')) body.repeat = p('repeat');
						break;
					case 'listScheduled':
						method = 'GET';
						route = '/schedule';
						break;
					case 'deleteScheduled':
						method = 'DELETE';
						route = `/schedule/${Number(p('scheduleId'))}`;
						break;
					case 'checkNumber':
						route = '/onwhatsapp';
						body = { phones: String(p('phones')).split(',').map((s) => s.trim()).filter(Boolean) };
						break;
					case 'deliveryStatus':
						method = 'GET';
						route = '/receipts';
						qs = { limit: p('limit', 50) };
						if (p('chatId', '')) qs.chat = chat();
						break;
					default:
						throw new NodeOperationError(this.getNode(), `Unknown operation ${op}`, { itemIndex: i });
				}

				const res = (await this.helpers.httpRequestWithAuthentication.call(this, 'alphaWaApi', {
					method,
					url: base + routePath(String(p('numberId', '')), route),
					body,
					qs,
					json: true,
				})) as IDataObject;
				// The engine answers a refused send (opted_out, rate_limited, risk_blocked...) with 200 and success:false.
				if (res && res.success === false) {
					throw new NodeOperationError(this.getNode(), `Refused: ${res.error ?? 'unknown'}`, {
						itemIndex: i,
						description: JSON.stringify(res),
					});
				}
				out.push({ json: res ?? {}, pairedItem: { item: i } });
			} catch (err) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (err as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throw err;
			}
		}
		return [out];
	}
}
