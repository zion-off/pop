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

pop is self-hosted, so you run your own instance on Cloudflare.

## Features

- The web app installs on your phone and sends a push for each message. There is no app store or native app involved.
- The CLI sends from anywhere a shell runs: scripts, CI, coding agents. Pipe any command into `pop send`.
- `pop logs -f` follows a channel from any machine, and `--json` gives another program one object per line.
- `pop ask` sends a question with options, a field to type in, or both, and waits until you answer it in the web app. It prints your answer, so an agent can ask before it acts.
- Every channel has its own retention, its own push setting and its own API keys, which you can revoke one at a time.
- You sign in with a passkey. There are no passwords and no user accounts.
- It is one Cloudflare Worker with D1 and Durable Objects, so there is nothing else to host.

## Deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/zion-off/pop)

The button copies this repository to your GitHub account and deploys it to your Cloudflare account. Generate the keys first, since the setup page asks for them:

```sh
node -e "crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']).then(async p=>{const j=await crypto.subtle.exportKey('jwk',p.privateKey);console.log('SETUP_TOKEN='+Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url'));console.log('VAPID_PUBLIC_KEY='+Buffer.from(await crypto.subtle.exportKey('raw',p.publicKey)).toString('base64url'));console.log('VAPID_PRIVATE_KEY='+j.d)})"
```

Paste the three values on the setup page. Then open your instance, register a passkey with the setup token and create a channel.
