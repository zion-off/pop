# pop

Push notifications from your AI agents to your iPhone. When an agent finishes a long task, or gets stuck and needs an answer, it makes an HTTP request and you get a notification on your phone.

pop is a Cloudflare Worker with a D1 database. You install it on your Home Screen as a web app, so there's no native app and no Apple developer account.

## Getting started

1. Open `https://pop.zzzzion.com` in Safari and add it to your Home Screen.
2. Open it from there, register a passkey (Face ID) and turn on notifications.
3. Create a channel. You'll get an API key, and it's only shown once, so copy it.
4. Send a notification:

```sh
curl -X POST https://pop.zzzzion.com/api/send \
  -H "Authorization: Bearer $POP_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "Deploy", "message": "Finished"}'
```

`message` is required and can be up to 4000 characters. `title` is optional (200 max) and falls back to the channel name. On success you get a `201` with `{ "id", "delivered" }`, where `delivered` is how many devices the push service accepted the message for.

If you get a `401`, the key is wrong or has been revoked. A `429` means you hit a rate limit: 30 requests a minute per key, and 10 a minute per address for bad keys and sign-in attempts.

A channel can have several keys, and you can revoke each one separately. In the app you can read all your notifications together or filter by channel.

### Reading a channel

A channel's key can also read that channel's messages:

```sh
curl "https://pop.zzzzion.com/api/messages?limit=20" -H "Authorization: Bearer $POP_KEY"
```

You get `{ "items", "next" }`, newest first. Pass `before=<next>` to page back, or `after=<id>` to page forward (oldest first). `limit` is 1 to 100 and defaults to 30. Expired messages are never returned. Reads are limited to 120 requests a minute per key.

`GET /api/messages/stream` upgrades to a WebSocket and sends each new message of the channel as JSON the moment it is sent. Send the text `ping` every 30 seconds or so and the server answers `pong`. A key can hold at most 10 sockets open at once. Revoking the key or deleting the channel closes the socket with code 1008.

## The CLI

There is also a CLI:

```sh
curl -fsSL https://pop.zzzzion.com/install.sh | sh
```

You need Node 24+ and curl. The script installs `pop` to `~/.local/bin` (set `POP_INSTALL_DIR` to change that) and adds the directory to your `PATH` in `.zshrc` or `.bashrc` if it isn't there already.

```sh
pop login deploys                      # asks for the channel's key, or reads it from stdin
pop send -c deploys "build finished"
make 2>&1 | tail -n 5 | pop send -c deploys -t make
pop logs -c deploys                    # the last 10 messages
pop logs -c deploys -n 50 -f           # the last 50, then new ones as they arrive
pop logout deploys
pop update                             # install the latest version
```

Keys live in your system keystore, one per channel: the macOS Keychain, or the Secret Service on Linux (through `secret-tool`, from libsecret-tools). If there is no usable keystore, such as on a headless Linux box, `login` stores the key in `~/.config/pop/keys.json` (mode 600) and says so on stderr. The name you pass to `login` is a label of your choosing. It doesn't have to match the channel's name in the app.

Which channel `send` uses comes from `-c`, then `POP_CHANNEL`, then `default`. `POP_KEY` is a key for a single run: if it's set, `send` uses it instead of any stored key, whatever the channel. That suits an agent or CI job that has one channel's key in its environment, or a server with no keyring. `POP_URL` points the CLI at a different server.

`logs` prints a channel's messages oldest first, like `docker logs`. `-n N` (or `--tail N`) picks how many of the most recent to show, with `all` for everything, and defaults to 10. With `-f` it keeps running and prints new messages as they arrive. If the connection drops it reconnects and prints anything it missed. It exits with an error if the key is rejected or revoked.

On success `send` prints the notification id (`-q` hides it). Errors go to stderr. Exit codes are 0 for success, 1 for failure and 2 for bad usage.

## Using it with an agent

Give each agent its own channel, so you can revoke one agent's key without affecting the others. Put its key in the environment as `POP_KEY`, then add something like this to its instructions file (`AGENTS.md`, `CLAUDE.md`, etc.):

```text
When you finish a long task, or you're blocked and need my input, notify me:

curl -s -X POST https://pop.zzzzion.com/api/send \
  -H "Authorization: Bearer $POP_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "<repo or task>", "message": "<one sentence: what happened or what you need>"}'
```

## How it works

- The app is a PWA served from `pop.zzzzion.com`, and its service worker turns each push into a notification.
- API keys are only stored as SHA-256 hashes.
- `POST /api/send` saves the notification and sends a Web Push to every subscribed device.
- Each channel keeps notifications for its own number of days, or the default from Settings. Expired ones are hidden right away and deleted by an hourly cron.
- Registration needs a setup token and only works while no passkey exists. To add more devices, sign in and do it from Settings.
