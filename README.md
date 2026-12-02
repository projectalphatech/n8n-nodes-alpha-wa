# n8n-nodes-alpha-wa

[n8n](https://n8n.io) community nodes for [alpha-wa-engine](https://github.com/projectalphatech/alpha-wa-engine), the self-hosted WhatsApp engine.

- **alpha-wa-engine**: send text or media, react, list chats, read history, schedule sends, check numbers, delivery status.
- **alpha-wa-engine Trigger**: starts a workflow on engine webhooks (messages, delivery and read, connection, QR, logout, calls, ban risk, failover).

## Install

In n8n: **Settings > Community Nodes > Install**, then enter `n8n-nodes-alpha-wa`.

## Credentials

| Field | Value |
|---|---|
| Base URL | where the engine listens, like `http://127.0.0.1:3100` |
| Token | the admin token, or a per-number key `awk_...` |
| Webhook Secret | the engine's `ALPHA_WA_WEBHOOK_SECRET`, if set |

- A per-number key can do everything in the action node except **Send Media**. Send Media reads a file on the engine host, so it needs the admin token.
- The trigger needs the admin token, because it edits the number's webhooks.

## Number ID

On a manager, set **Number ID** to the number's id (the `{id}` in `/n/{id}/`). On a single-mode engine, leave it empty.

## Trigger

- When the workflow is activated, the trigger adds n8n's webhook URL to the number's webhooks, with the events you picked. It keeps the other webhooks there. The engine allows 5 per number.
- When the workflow is deactivated, the trigger removes the URL.
- With a webhook secret, requests without a valid `X-Alpha-Signature` get 401 and do not start the workflow.
- The engine must be able to reach n8n's webhook URL.
- Ban Risk and Failover events need engine v0.6 or later.

## Refused sends

The engine refuses some sends (`opted_out`, `rate_limited`, `risk_blocked`, ...). The node then fails with `Refused: <reason>`. Turn on **Continue On Fail** to route those items instead.

## Develop

```sh
npm install
npm test     # builds with tsc, then runs node:test
```

To try it in a local n8n, run `npm link` here, then `npm link n8n-nodes-alpha-wa` in `~/.n8n/custom`.

## License

MIT
