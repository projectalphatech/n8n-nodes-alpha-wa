const test = require('node:test');
const assert = require('node:assert');
const { createHmac } = require('node:crypto');
const h = require('../dist/nodes/AlphaWa/helpers.js');

test('routePath', () => {
	assert.equal(h.routePath('', '/send'), '/send');
	assert.equal(h.routePath(' sales ', '/send'), '/n/sales/send');
	assert.equal(h.routePath('a/b', '/chats'), '/n/a%2Fb/chats');
});

test('toJid', () => {
	assert.equal(h.toJid('+201001234567'), '201001234567@s.whatsapp.net');
	assert.equal(h.toJid('123@lid'), '123@lid');
	assert.equal(h.toJid('1203630-1@g.us'), '1203630-1@g.us');
});

test('verifySignature', () => {
	const body = Buffer.from('{"event":"call"}');
	const sig = 'sha256=' + createHmac('sha256', 's3cret').update(body).digest('hex');
	assert.ok(h.verifySignature('s3cret', body, sig));
	assert.ok(!h.verifySignature('other', body, sig));
	assert.ok(!h.verifySignature('s3cret', Buffer.from('{"event":"x"}'), sig));
	assert.ok(!h.verifySignature('s3cret', body, undefined));
	assert.ok(!h.verifySignature('s3cret', body, 'sha256=abc'));
});

test('withHook / withoutHook', () => {
	const cur = [{ url: 'https://a' }, { url: 'https://me', events: ['call'] }];
	assert.deepEqual(h.withHook(cur, 'https://me', ['messages.upsert']), [
		{ url: 'https://a' },
		{ url: 'https://me', events: ['messages.upsert'] },
	]);
	assert.deepEqual(h.withHook([], 'https://me', []), [{ url: 'https://me' }]);
	const five = [1, 2, 3, 4, 5].map((i) => ({ url: `https://${i}` }));
	assert.throws(() => h.withHook(five, 'https://me', []), /5 webhooks/);
	assert.equal(h.withHook(five, 'https://3', []).length, 5);
	assert.deepEqual(h.withoutHook(cur, 'https://me'), [{ url: 'https://a' }]);
});
