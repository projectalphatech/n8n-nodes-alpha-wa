const test = require('node:test');
const assert = require('node:assert');
const { AlphaWa } = require('../dist/nodes/AlphaWa/AlphaWa.node.js');
const { AlphaWaTrigger } = require('../dist/nodes/AlphaWa/AlphaWaTrigger.node.js');

const creds = { baseUrl: 'http://e:3100/', token: 't', webhookSecret: '' };

function ctx(params, reply, calls) {
	return {
		getInputData: () => [{ json: {} }],
		getCredentials: async () => creds,
		getNodeParameter: (n, _i, fb) => (n in params ? params[n] : fb),
		getNode: () => ({ name: 'x' }),
		getNodeWebhookUrl: () => 'https://n8n/webhook/abc',
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (name, req) => {
				assert.equal(name, 'alphaWaApi');
				calls.push(req);
				return typeof reply === 'function' ? reply(req) : reply;
			},
		},
	};
}

test('send text on a manager number', async () => {
	const calls = [];
	const out = await new AlphaWa().execute.call(
		ctx({ operation: 'sendText', numberId: 'sales', chatId: '+201001234567', message: 'hi' }, { success: true, id: 'M1' }, calls),
	);
	assert.equal(calls[0].url, 'http://e:3100/n/sales/send');
	assert.deepEqual(calls[0].body, { chatId: '201001234567@s.whatsapp.net', message: 'hi' });
	assert.equal(out[0][0].json.id, 'M1');
});

test('refused send throws', async () => {
	await assert.rejects(
		new AlphaWa().execute.call(ctx({ operation: 'sendText', chatId: '1@lid', message: 'x' }, { success: false, error: 'opted_out' }, [])),
		/Refused: opted_out/,
	);
});

test('schedule, history, check number', async () => {
	const calls = [];
	const run = (p) => new AlphaWa().execute.call(ctx(p, {}, calls));
	await run({ operation: 'schedule', chatId: '1@lid', message: 'm', at: '2027-01-01T10:00:00Z', repeat: 'daily' });
	assert.deepEqual(calls[0].body, { at: '2027-01-01T10:00:00.000Z', repeat: 'daily', body: { chatId: '1@lid', message: 'm' } });
	await run({ operation: 'getHistory', chatId: '1@lid', q: 'price', limit: 5 });
	assert.equal(calls[1].method, 'GET');
	assert.deepEqual(calls[1].qs, { chatId: '1@lid', limit: 5, q: 'price' });
	await run({ operation: 'checkNumber', phones: '111111, 222222 ,' });
	assert.deepEqual(calls[2].body, { phones: ['111111', '222222'] });
	await run({ operation: 'deleteScheduled', scheduleId: 7 });
	assert.equal(calls[3].method, 'DELETE');
	assert.equal(calls[3].url, 'http://e:3100/schedule/7');
});

test('trigger adds and removes its hook, keeping others', async () => {
	let hooks = [{ url: 'https://other' }];
	const calls = [];
	const reply = (req) => {
		if (req.method === 'PUT') hooks = req.body.urls;
		return { hooks };
	};
	const t = new AlphaWaTrigger();
	const c = ctx({ numberId: 'sales', events: ['messages.upsert'] }, reply, calls);
	assert.equal(await t.webhookMethods.default.checkExists.call(c), false);
	await t.webhookMethods.default.create.call(c);
	assert.equal(calls.at(-1).url, 'http://e:3100/sessions/sales/webhooks');
	assert.deepEqual(hooks, [{ url: 'https://other' }, { url: 'https://n8n/webhook/abc', events: ['messages.upsert'] }]);
	assert.equal(await t.webhookMethods.default.checkExists.call(c), true);
	await t.webhookMethods.default.delete.call(c);
	assert.deepEqual(hooks, [{ url: 'https://other' }]);
});

test('trigger webhook: signature and event filter', async () => {
	const { createHmac } = require('node:crypto');
	const t = new AlphaWaTrigger();
	const run = async (secret, { body, sig, raw = true, events = ['call'] }) => {
		const status = [];
		const bytes = Buffer.from(JSON.stringify(body));
		const c = {
			getCredentials: async () => ({ ...creds, webhookSecret: secret }),
			getNodeParameter: (n, fb) => (n === 'events' ? events : fb),
			getRequestObject: () => ({ rawBody: raw ? bytes : undefined, headers: { 'x-alpha-signature': sig }, body }),
			getResponseObject: () => ({ status: (code) => ({ send: () => status.push(code) }) }),
			getBodyData: () => body,
			helpers: { returnJsonArray: (b) => [{ json: b }] },
		};
		return { res: await t.webhook.call(c), status };
	};
	const body = { event: 'call', instance: 'sales', data: {} };
	const good = 'sha256=' + createHmac('sha256', 'k').update(JSON.stringify(body)).digest('hex');

	let r = await run('k', { body, sig: good });
	assert.deepEqual(r.res.workflowData, [[{ json: body }]]);
	r = await run('k', { body, sig: 'sha256=00' });
	assert.deepEqual([r.res, r.status], [{ noWebhookResponse: true }, [401]]);
	r = await run('k', { body, sig: undefined });
	assert.deepEqual(r.status, [401]);
	r = await run('k', { body, sig: good, raw: false });
	assert.deepEqual(r.status, [500]);
	r = await run('', { body, sig: undefined });
	assert.ok(r.res.workflowData);
	r = await run('', { body, sig: undefined, events: ['messages.upsert'] });
	assert.deepEqual(r.res, { webhookResponse: 'ignored' });
});
