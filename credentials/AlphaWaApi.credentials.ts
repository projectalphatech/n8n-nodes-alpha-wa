import type { IAuthenticateGeneric, ICredentialType, INodeProperties } from 'n8n-workflow';

export class AlphaWaApi implements ICredentialType {
	name = 'alphaWaApi';
	displayName = 'alpha-wa-engine API';
	documentationUrl = 'https://github.com/projectalphatech/alpha-wa-engine/blob/main/docs/api.md';
	properties: INodeProperties[] = [
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'http://127.0.0.1:3100',
			description: 'Where the engine listens, without a trailing slash',
		},
		{
			displayName: 'Token',
			name: 'token',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description: 'Admin token, or a per-number key (awk_...). The trigger and Send Media need the admin token.',
		},
		{
			displayName: 'Webhook Secret',
			name: 'webhookSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description: 'ALPHA_WA_WEBHOOK_SECRET of the engine. When set, the trigger drops requests without a valid X-Alpha-Signature.',
		},
	];
	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { Authorization: '=Bearer {{$credentials.token}}' } },
	};
}
