import { createHmac, timingSafeEqual } from 'crypto';

// Number routes live under /n/{id} on a manager; a single-mode engine serves them at the root.
export function routePath(numberId: string, route: string): string {
	const id = numberId.trim();
	return id ? `/n/${encodeURIComponent(id)}${route}` : route;
}

export function baseUrl(raw: string): string {
	return raw.trim().replace(/\/+$/, '');
}

// X-Alpha-Signature: sha256=<hex HMAC-SHA256 of the raw body>
export function verifySignature(secret: string, body: Buffer | string, header: string | undefined): boolean {
	if (!header || !header.startsWith('sha256=')) return false;
	const want = Buffer.from(createHmac('sha256', secret).update(body).digest('hex'));
	const got = Buffer.from(header.slice(7));
	return want.length === got.length && timingSafeEqual(want, got);
}

export type Hook = { url: string; events?: string[] };

// The engine replaces the whole list on PUT, so add or remove our entry and keep the rest.
export function withHook(hooks: Hook[], url: string, events: string[]): Hook[] {
	const rest = hooks.filter((h) => h.url !== url);
	if (rest.length >= 5) throw new Error('This number already has 5 webhooks, the engine maximum. Remove one first.');
	return [...rest, events.length ? { url, events } : { url }];
}

export function withoutHook(hooks: Hook[], url: string): Hook[] {
	return hooks.filter((h) => h.url !== url);
}

// Bare phone digits become a person JID; anything else (JIDs, groups) passes through.
export function toJid(chat: string): string {
	const c = chat.trim();
	return /^\+?\d{6,}$/.test(c) ? `${c.replace('+', '')}@s.whatsapp.net` : c;
}
