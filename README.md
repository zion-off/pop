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

Messages go to a named channel. pop keeps them for a while, sends a push notification to your phone if you turn that on, and streams them live to anything watching the channel.

pop is self-hosted, so you run your own instance. Examples here use `https://pop.zzzzion.com`, the instance this repository deploys to. Replace it with your own URL (see [Running your own](#running-your-own)).

## Getting started

1. Install the CLI. You need Node 24 or newer and curl.

   ```sh
   curl -fsSL https://pop.zzzzion.com/install.sh | sh
   ```

2. Open your instance in Safari and add it to your Home Screen. Open it from there, register a passkey (Face ID) and turn on notifications.
3. In the app, create a channel and copy its API key. The key is shown once.
4. Connect the CLI to your instance and store the key:

   ```sh
   pop login deploys
   ```

   It asks for the server URL (for example `https://pop.zzzzion.com`) and then the key.

5. Send a message and read it back:

   ```sh
   pop send -c deploys "hello"
   pop logs -c deploys
   ```

Your phone shows the notification, and the message is in the app.

## Channels and keys

A channel is a named stream of messages, like `deploys` or `agent-backend`. Each channel has its own retention (messages are deleted after that many days, 30 by default) and its own push setting.

A key belongs to one channel. Any key on a channel can send to it, read its history and stream it, and cannot touch other channels. Give each script or agent its own key, so you can revoke one without affecting the rest. A channel can have 10 active keys.

A message has an optional title (up to 200 characters, defaulting to the channel name) and a body (up to 4000).

## CLI

The CLI has no built-in server. `pop login` asks for the server URL the first time, or you can set it directly:

```sh
pop config url https://pop.zzzzion.com
```

The URL is saved in `~/.config/pop/config.json`. Until one is set, `send`, `logs` and `update` exit with an error. `pop config` shows the current URL.

```sh
pop login deploys                        # asks for the server URL if none is set, then the channel's key
pop send -c deploys "build finished"
make 2>&1 | tail -n 5 | pop send -c deploys -t make
pop logs -c deploys                      # the last 10 messages
pop logs -c deploys -n 50 -f             # the last 50, then new ones as they arrive
pop logout deploys
pop update                               # install the latest version
```

`send` takes the message from its arguments or from standard input and prints the message id (`-q` hides it). `-t` sets the title.

`logs` prints oldest first, one message per line: the time in UTC, the title, then the body. Extra lines of a multi-line body are indented. `-n N` picks how many of the most recent messages to show (`all` for everything, 10 by default). `-f` keeps running and prints new messages as they arrive. It reconnects if the connection drops and prints what it missed, and it exits with an error if the key is revoked. `-n 0 -f` prints only new messages. `--json` prints one JSON object per line, in the format described under [HTTP API](#http-api), which is the form to use when another program reads the output.

`login` reads the key from standard input when it is not a terminal, so `pop login deploys < keyfile` works. In that case there is nothing to ask, so set the server URL first with `pop config url`. The key goes into the macOS Keychain, or the Linux Secret Service through `secret-tool`. Without either, such as on a headless server, it is written to `~/.config/pop/keys.json` with mode 600 and the CLI tells you so.

The channel comes from `-c`, then `POP_CHANNEL`, then `default`. To use a key without storing it, set `POP_KEY`, which overrides any stored key. `POP_URL` likewise overrides the stored server URL. Both fit CI jobs and servers. Messages go to stdout and everything else to stderr. Exit codes are 0 for success, 1 for failure and 2 for bad usage. Every command takes `-h`.

## Examples

A coding agent. Install the CLI where the agent runs, give the agent its own channel and key, and set `POP_URL` and `POP_KEY` in its environment. Then add this to its instructions file (`AGENTS.md`, `CLAUDE.md`):

```text
When you finish a long task, or you're blocked and need my input, notify me:

pop send -t "<repo or task>" "<one sentence: what happened or what you need>"
```

Watching a channel from another machine, showing only new messages that contain "failed":

```sh
pop logs -c deploys -n 0 -f | grep --line-buffered failed
```

Reading the messages in another program, one JSON object per line:

```sh
pop logs -c deploys -n 0 -f --json | jq -r .message
```

## Web app

The web app is where you manage an instance. After signing in with a passkey you create channels, issue and revoke their keys, and set each channel's retention and push setting. You can read incoming messages, all together or grouped by channel, and delete one message or a whole channel's history. The default retention, your passkeys and the push switch for the current device are in Settings, next to a button that sends a test notification.

It is a PWA, so you can install it and receive push notifications without an app store or a native app. On an iPhone, push works only for a web app added to the Home Screen.

A push goes to every device that has notifications turned on. Its title is cut to 100 characters and its body to 700, and the stored message keeps the full text. Turning push off for a channel stops only the push. Its messages are still stored, shown in the app, readable with `pop logs` and sent to streams.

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

## HTTP API

The CLI is built on three endpoints, and anything that can make an HTTP request can use them. All three take the channel's key as `Authorization: Bearer <key>`.

`POST /api/send` takes JSON with a required `message` and an optional `title`. On success it returns `201` with `{ "id": 42, "delivered": 1 }`. `delivered` is how many devices the push service accepted the message for, and is `0` when the channel has push turned off. Errors: `400` for an invalid body, `401` for a wrong or revoked key, `413` for a body over 32 KB, `429` when rate limited.

`GET /api/messages` returns `{ "items": [...], "next": 31 }`. Each item is a message:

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

`GET /api/messages/stream` opens a WebSocket that delivers each new message as a JSON text frame in the same format. Browsers cannot set the `Authorization` header on a WebSocket, so use a client that can, such as Node's built-in `WebSocket` with its `headers` option. Send the text frame `ping` every 30 seconds to keep the connection open, and the server answers `pong`. The stream carries only messages sent while you are connected. After a reconnect, read `after=<last id you handled>` to get what you missed, and skip ids you have already seen, since messages sent at nearly the same moment can arrive out of id order. `pop logs -f` does exactly this. A key can have 10 streams open at once. If the key is revoked or the channel is deleted, the server closes the socket with code 1008.

## Running your own

The server reads these variables:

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
pnpm dev        # runs the server and the web app locally
```

`pnpm dev:mock` runs the web app against fixtures with no server, for UI work.

On a new instance, the first visit asks for the setup token and a passkey. Registration closes once a passkey exists, and you add other devices from Settings while signed in. There are no user accounts, so anyone who can sign in sees every channel.

Deploying is covered in the next section.

## For the nerds

pop is a Cloudflare Worker written in TypeScript with Hono, and the same Worker serves the web app as static assets. Messages, channels, keys and settings live in D1, Cloudflare's SQLite database. The tables are created on the first request after a deploy, so there is no migration step.

Sending a message inserts it into D1, then in parallel sends a Web Push to every subscribed device (unless the channel has push off) and hands the message to the channel's Durable Object. There is one Durable Object per channel. It holds the channel's open stream sockets and writes each new message to them. It uses the WebSocket Hibernation API, so a channel with idle listeners is evicted from memory while Cloudflare keeps the connections open, and it answers `ping` with `pong` without waking up. A failure in the Durable Object is logged and does not fail the send.

Retention is applied when reading, so an expired message disappears at once. An hourly cron trigger deletes the rows, along with expired sessions and passkey challenges. API keys are stored as SHA-256 hashes. Sign-in uses WebAuthn passkeys, and a session is an `HttpOnly`, `SameSite=Strict` cookie that lasts 30 days. The endpoints that take an API key do not use cookies.

Production is defined in `infra/main.tf` with Terraform. It creates the D1 database and the Worker, with its bindings, assets, Durable Object class and cron trigger. You need a Cloudflare account with Workers, D1 and Durable Objects. Set the hostname in the `hostname` local, and point that hostname at the Worker yourself, since Terraform does not create a route. `.github/workflows/deploy.yml` runs CI and deploys on every push to `main`, and `pnpm keygen --ssm` stores the VAPID keys and setup token in AWS SSM Parameter Store for that workflow. CI runs `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build` on Node 24 and 26.
