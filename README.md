<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/banner.png">
    <img alt="pop" src="public/banner-light.png" width="100%">
  </picture>
</p>

# pop

pop sends messages from your scripts and tools to you. A coding agent finishes a long task, or stops because it needs an answer, and your phone gets a notification. A deploy fails and the error shows up in a terminal on another machine. A nightly job reports what it did. Each one is a single command:

```sh
pop send -c deploys "release 1.4 is live"    # from a script, a CI job or an agent
pop logs -c deploys -f                       # on any machine, to watch the channel
```

Messages go to a named channel. pop keeps them for a while, sends a push notification to your phone if you turn that on, and streams them live to anything watching the channel. The same things work over plain HTTP, so you can use it without the CLI.

pop runs on Cloudflare Workers and you host it yourself. Examples here use `https://pop.zzzzion.com`, the instance this repository deploys to and the CLI's default server. Replace it with your own URL (see [Running your own](#running-your-own)).

## Getting started

1. Open your instance in Safari and add it to your Home Screen.
2. Open it from there, register a passkey (Face ID) and turn on notifications.
3. Create a channel. You get an API key, shown once, so copy it.
4. Send a message, as shown in the next section. Your phone shows the notification, and the message is in the app.

## Channels and keys

A channel is a named stream of messages, like `deploys` or `agent-backend`. Each channel has its own retention (messages are deleted after that many days, 30 by default) and its own push setting.

A key belongs to one channel. Any key on a channel can send to it, read its history and stream it, and cannot touch other channels. Give each script or agent its own key, so you can revoke one without affecting the rest. A channel can have 10 active keys.

A message has an optional title (up to 200 characters, defaulting to the channel name) and a body (up to 4000).

## Send a message

```sh
curl -X POST https://pop.zzzzion.com/api/send \
  -H "Authorization: Bearer $POP_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "Deploy", "message": "Finished"}'
```

On success you get `201` with `{ "id": 42, "delivered": 1 }`. `delivered` is how many devices the push service accepted the message for, and is `0` when the channel has push turned off.

Errors: `400` for an invalid body, `401` for a wrong or revoked key, `413` for a body over 32 KB, `429` when you are rate limited.

## Read messages

```sh
curl "https://pop.zzzzion.com/api/messages?limit=20" -H "Authorization: Bearer $POP_KEY"
```

The response is `{ "items": [...], "next": 31 }`, and each item looks like this:

```json
{
  "id": 42,
  "channelId": "6f1c0c1e-5b7e-4a0a-9a52-2f0f0a1d9c11",
  "channelName": "deploys",
  "title": "Deploy",
  "message": "Finished",
  "createdAt": 1796880053000
}
```

`createdAt` is Unix time in milliseconds. Items come newest first. Pass `next` back as `before` to get the following page, and `next` is `null` on the last one. `after=<id>` reads the other way, oldest first, and then `next` is the value for the following `after`. `limit` is 1 to 100 and defaults to 30.

## Stream messages

`GET /api/messages/stream` opens a WebSocket that delivers each new message in the channel as JSON, in the format above. The key goes in the `Authorization` header, which browsers cannot set on a WebSocket. Node's built-in `WebSocket` accepts a `headers` option:

```js
const ws = new WebSocket('wss://pop.zzzzion.com/api/messages/stream', {
  headers: { Authorization: `Bearer ${process.env.POP_KEY}` },
});
ws.onmessage = ({ data }) => {
  if (data !== 'pong') console.log(JSON.parse(data));
};
ws.onopen = () => setInterval(() => ws.send('ping'), 30_000);
```

Send `ping` every 30 seconds to keep the connection open. The server answers `pong`.

The stream only carries messages sent while you are connected. After a reconnect, fetch `after=<last id you handled>` to get what you missed, and skip ids you have already seen, since messages sent at nearly the same moment can arrive out of id order. `pop logs -f` does exactly this.

A key can have 10 streams open at once. If the key is revoked or the channel is deleted, the server closes the socket with code 1008.

## CLI

```sh
curl -fsSL https://pop.zzzzion.com/install.sh | sh
```

You need Node 24 or newer and curl. The script installs `pop` to `~/.local/bin` (change it with `POP_INSTALL_DIR`) and adds that directory to your `PATH` if it is missing. The CLI defaults to `https://pop.zzzzion.com`. For your own server, set `POP_URL` to its URL when you run the installer and in your shell profile.

```sh
pop login deploys                        # asks for the channel's key, or reads it from stdin
pop send -c deploys "build finished"
make 2>&1 | tail -n 5 | pop send -c deploys -t make
pop logs -c deploys                      # the last 10 messages
pop logs -c deploys -n 50 -f             # the last 50, then new ones as they arrive
pop logout deploys
pop update                               # install the latest version
```

`send` takes the message from its arguments or from standard input and prints the message id (`-q` hides it). `-t` sets the title.

`logs` prints oldest first, one message per line: the time in UTC, the title, then the body. `-n N` picks how many of the most recent messages to show (`all` for everything, 10 by default). `-f` keeps running and prints new messages as they arrive. It reconnects if the connection drops and prints what it missed, and it exits with an error if the key is revoked. `-n 0 -f` prints only new messages.

`login` stores the key in the macOS Keychain, or in the Linux Secret Service through `secret-tool`. Without either, such as on a headless server, it writes `~/.config/pop/keys.json` with mode 600 and tells you so.

The channel comes from `-c`, then `POP_CHANNEL`, then `default`. To use a key without storing it, set `POP_KEY`, which overrides any stored key. That fits CI jobs and servers. Errors go to stderr, and exit codes are 0 for success, 1 for failure and 2 for bad usage.

## Examples

A coding agent. Give each agent its own channel and put its key in the environment as `POP_KEY`, then add this to its instructions file (`AGENTS.md`, `CLAUDE.md`):

```text
When you finish a long task, or you're blocked and need my input, notify me:

curl -s -X POST https://pop.zzzzion.com/api/send \
  -H "Authorization: Bearer $POP_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "<repo or task>", "message": "<one sentence: what happened or what you need>"}'
```

Watching a channel from another machine, showing only new messages that contain "failed":

```sh
pop logs -c deploys -n 0 -f | grep --line-buffered failed
```

A multi-line message prints as several lines, so a filter sees each line separately.

## Web app

The web app is where you manage an instance. After signing in with a passkey you create channels, issue and revoke their keys, and set each channel's retention and push setting. You can read incoming messages, all together or grouped by channel, and delete one message or a whole channel's history. The default retention, your passkeys and the push switch for the current device are in Settings, next to a button that sends a test notification.

It is a PWA, so you can install it and receive Web Push without an app store or a native app. On an iPhone, Web Push works only for a web app added to the Home Screen.

A push goes to every device that has notifications turned on. Its title is cut to 100 characters and its body to 700, and the stored message keeps the full text. Turning push off for a channel stops only the push. Its messages are still stored, shown in the app, readable through the API and sent to streams.

## Limits

| Item                          | Limit                                                       |
| ----------------------------- | ----------------------------------------------------------- |
| Channels                      | 50                                                          |
| Active keys per channel       | 10                                                          |
| Open streams per key          | 10                                                          |
| Message body                  | 4000 characters                                             |
| Title                         | 200 characters                                              |
| Request body for send         | 32 KB                                                       |
| Retention                     | 1 to 3650 days per channel, 30 by default (set in Settings) |
| `send`                        | 30 requests a minute per key                                |
| Reading and opening a stream  | 120 requests a minute per key                               |
| Bad keys and sign-in attempts | 10 a minute per address                                     |

## Running your own

You need a Cloudflare account. pop uses Workers, D1 and Durable Objects.

The Worker reads these variables:

| Name                                    | Purpose                                                             |
| --------------------------------------- | ------------------------------------------------------------------- |
| `RP_ID`, `RP_NAME`, `ORIGIN`            | The hostname, a display name and the full origin, used for passkeys |
| `VAPID_SUBJECT`                         | A `mailto:` or `https:` contact for the push service                |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | The Web Push key pair                                               |
| `SETUP_TOKEN`                           | Required to register the first passkey                              |

Replacing the VAPID keys later invalidates every push subscription, and each device has to turn notifications off and on again.

```sh
pnpm install
pnpm keygen     # writes .dev.vars with a VAPID key pair and a setup token
pnpm dev        # runs the Worker and the web app locally
```

`pnpm dev:mock` runs the web app against fixtures with no Worker, for UI work. CI runs `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build` on Node 24 and 26.

Production is defined in `infra/main.tf` with Terraform. It creates the D1 database and the Worker. Set the hostname in the `hostname` local there, and point that hostname at the Worker yourself, since Terraform does not create a route. `.github/workflows/deploy.yml` deploys on every push to `main`, and `pnpm keygen --ssm` stores the VAPID keys and setup token in AWS SSM Parameter Store for that workflow. The database tables are created on the first request, so there is no migration step.

On a new instance, the first visit asks for the setup token and a passkey. Registration closes once a passkey exists, and you add other devices from Settings while signed in. There are no user accounts, so anyone who can sign in sees every channel.
