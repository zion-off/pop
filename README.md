# pop

Notifications for your iPhone that AI agents can send. An agent makes an HTTP request and your phone gets a notification, for example when a long task finishes or when it is blocked and needs an answer. It is a Cloudflare Worker with a D1 database, installed as a web app on the Home Screen, so it needs no native app or Apple developer account.

## Usage

1. Open `https://pop.zzzzion.com` in Safari and add it to the Home Screen.
2. Open it from the Home Screen, register a passkey (Face ID) and enable notifications.
3. Create a channel. This gives you an API key, which is shown once.
4. Send a notification:

```sh
curl -X POST https://pop.zzzzion.com/api/send \
  -H "Authorization: Bearer $POP_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "Deploy", "message": "Finished"}'
```

`message` is required (up to 4000 characters). `title` is optional (up to 200) and defaults to the channel name. The response is `201` with `{ "id", "delivered" }`, where `delivered` is the number of devices the push service accepted the message for. `401` means the key is invalid or revoked. `429` means a limit was hit: 30 requests a minute per key, and 10 a minute per address for failed keys and sign-in attempts.

Each channel can have several keys, and each key can be revoked on its own. Notifications can be viewed all together or grouped by channel.

## Using it from an agent

Give each agent its own channel, so a key can be revoked without affecting the others. Put the key in the agent's environment as `POP_KEY`, and add an instruction like this to its instructions file (`AGENTS.md`, `CLAUDE.md` or similar):

```text
When you finish a long task, or you are blocked and need my input, notify me:

curl -s -X POST https://pop.zzzzion.com/api/send \
  -H "Authorization: Bearer $POP_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "<repo or task>", "message": "<one sentence: what happened or what you need>"}'
```

## How it works

- The app is a PWA served from `pop.zzzzion.com`. Its service worker shows each push as a notification.
- Keys are stored as SHA-256 hashes.
- `POST /api/send` stores the notification and sends a Web Push to every subscribed device.
- Each channel keeps notifications for its own number of days, or the default set in Settings. Expired notifications are hidden immediately and deleted by an hourly cron.
- Registration needs a setup token and works only while no passkey exists. More devices are added from Settings while signed in.

## Development

```sh
pnpm install
node scripts/keygen.ts   # writes .dev.vars with VAPID keys and a setup token
pnpm dev
```

Local dev serves the app on `localhost:5173`. The service worker is only built into production builds, so test push with `pnpm build && pnpm exec vite preview --port 5173`. Passkeys are bound to the origin, so the dev origin is `localhost` and the deployed one is `pop.zzzzion.com`.

| Command             | Purpose                                              |
| ------------------- | ---------------------------------------------------- |
| `pnpm typecheck`    | Type check the app, worker, service worker and tests |
| `pnpm test`         | Run the unit tests                                   |
| `pnpm build`        | Build the Worker and the client                      |
| `pnpm format`       | Format with Prettier                                 |
| `pnpm format:check` | Check formatting without changing files              |
