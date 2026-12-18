<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/banner.png">
    <img alt="pop" src="public/banner-light.png" width="100%">
  </picture>
</p>

# pop

pop sends messages from your agents, scripts, and tools to you.

```sh
pop send --channel deploys "release 1.4 is live"                # from a script, a CI job or an agent
pop logs --channel deploys --follow                             # on any machine, to watch the channel
pop ask --channel agent --option Ship --option Wait "Deploy?"   # wait for your answer, then print it
```

Messages go to a named channel. pop keeps them for a while, sends a push notification to your phone if you turn that on, and streams them live to anything watching the channel.

pop is self-hosted, so you run your own instance on Cloudflare. The documentation is at https://zion-off.github.io/pop/.

## Features

- The web app installs on your phone and sends a push for each message. There is no app store or native app involved.
- The CLI sends from anywhere a shell runs: scripts, CI, coding agents. Pipe any command into `pop send`.
- `pop logs -f` follows a channel from any machine, and `--json` gives another program one object per line.
- `pop ask` sends a question with options, a field to type in, or both, and waits until you answer it in the web app. It prints your answer, so an agent can ask before it acts.
- Every channel has its own retention, its own push setting and its own API keys, which you can revoke one at a time.
- You sign in with a passkey. There are no passwords and no user accounts.
- It is one Cloudflare Worker with D1 and Durable Objects, so there is nothing else to host.

## Deploy

You need Node 22.18 or newer, pnpm and a Cloudflare account. This walks you through everything:

```sh
curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/deploy.sh | sh
```

<img alt="Deploying pop with deploy.sh" src="src/demo/deploy.gif" width="100%">

## CLI

The deploy script sets up the CLI for you. To install it on another machine (Node 22 or newer):

```sh
curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/install.sh | sh
```

<img alt="Installing the pop CLI and sending a first message" src="src/demo/install.gif" width="100%">
