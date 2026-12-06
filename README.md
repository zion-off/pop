# pop

Push notifications for my own iPhone. A Cloudflare Worker accepts `POST` requests and sends them to the installed web app as notifications.

## How it works

- The app is a PWA served from `pop.zzzzion.com`. Add it to the Home Screen, register a passkey (Face ID), and turn notifications on.
- A channel groups notifications and has one or more API keys. Keys are shown once and stored as SHA-256 hashes, and each key can be revoked.
- `POST /api/send` with a key stores the notification and sends a Web Push to every subscribed device.
- Each channel keeps notifications for its own number of days, or the default from Settings. Expired notifications are hidden immediately and deleted by an hourly cron.
- Only one person can use the app. Registration needs the setup token and works only while no passkey exists. Other devices are added from Settings while signed in.

## Sending

```sh
curl -X POST https://pop.zzzzion.com/api/send \
  -H "Authorization: Bearer $POP_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "Deploy", "message": "Finished"}'
```

`message` is required (up to 4000 characters) and `title` is optional (up to 200, defaults to the channel name). The response is `201` with `{ "id", "delivered" }`. `401` means the key is invalid or revoked, and `429` means a limit was hit: 30 requests a minute per key, and 10 a minute per address for failed keys and sign-in attempts.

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

## Deployment

A push to `main` runs CI (`.github/workflows/ci.yml`: format check, typecheck, tests and build) and, if it passes, deploys through the reusable workflow in zion-off/workflows. CI also runs on every pull request. `infra/main.tf` declares the Worker, the D1 database, the rate limits and the cron trigger. The hostname `pop.zzzzion.com` is attached by zion-off/infra, and D1 migrations run from the Worker on first use.

First-time setup:

1. Add the project and the custom domain in zion-off/infra, and apply it.
2. Store the secrets, which the script generates without printing them. It refuses to overwrite existing ones, because new VAPID keys invalidate every subscription.

   ```sh
   node scripts/keygen.ts --ssm
   ```

3. Push to `main`.
4. Open `https://pop.zzzzion.com` in Safari, add it to the Home Screen, open it from there, and enter the setup token to register. Read the token with:

   ```sh
   aws ssm get-parameter --region ap-southeast-2 --with-decryption \
     --name /deploy/pop/TF_VAR_setup_token --query Parameter.Value --output text
   ```
