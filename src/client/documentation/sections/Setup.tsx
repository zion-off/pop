import { Code, CodeBlock, P, Section, SERVER_URL, Steps, Subsection, Table } from '../blocks.tsx';

const KEYGEN = `node -e "crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']).then(async p=>{const j=await crypto.subtle.exportKey('jwk',p.privateKey);console.log('SETUP_TOKEN='+Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url'));console.log('VAPID_PUBLIC_KEY='+Buffer.from(await crypto.subtle.exportKey('raw',p.publicKey)).toString('base64url'));console.log('VAPID_PRIVATE_KEY='+j.d)})"`;

export function SetupSection() {
  return (
    <Section id="setup" title="Setup">
      <Subsection title="Getting started">
        <Steps>
          <li>
            Install the CLI. You need Node 24 or newer and curl.
            <CodeBlock code={`curl -fsSL ${SERVER_URL}/install.sh | POP_URL=${SERVER_URL} sh`} />
          </li>
          <li>
            Open this instance in Safari and add it to your Home Screen. Open it from there,
            register a passkey and turn on notifications. On a new instance the first visit asks for
            the setup token.
          </li>
          <li>In the app, create a channel and copy its API key. The key is shown once.</li>
          <li>
            Tell the CLI where the instance is:
            <CodeBlock code={`pop config url ${SERVER_URL}`} />
          </li>
          <li>
            Store the channel's key. It asks for the key and does not echo it:
            <CodeBlock code="pop login deploys" />
          </li>
          <li>
            Send a message and read it back:
            <CodeBlock code={`pop send -c deploys "hello"\npop logs -c deploys`} />
          </li>
        </Steps>
      </Subsection>

      <Subsection title="Running your own">
        <P>
          You need a Cloudflare account with Workers, D1 and Durable Objects. The Deploy to
          Cloudflare button in the repository README copies the repository to your GitHub account
          and deploys it. Generate the keys first, because the setup page asks for them:
        </P>
        <CodeBlock code={KEYGEN} />
        <P>
          Paste the three values on the setup page. The Worker takes its address from the request,
          so that is all it needs. Passkeys are tied to the address, so register yours on the one
          you plan to keep. A passkey made on <Code>workers.dev</Code> will not work on a custom
          domain you add later.
        </P>
      </Subsection>

      <Subsection title="Server variables">
        <Table
          head={['Name', 'Purpose']}
          rows={[
            [<Code key="vapid">VAPID_PUBLIC_KEY</Code>, 'The Web Push public key.'],
            [<Code key="vapid-private">VAPID_PRIVATE_KEY</Code>, 'The Web Push private key.'],
            [
              <Code key="setup">SETUP_TOKEN</Code>,
              'A secret that allows registering the first passkey. An empty value keeps registration closed.',
            ],
            [<Code key="rp-name">RP_NAME</Code>, 'A display name for passkeys (pop by default).'],
            [
              <Code key="origin">ORIGIN</Code>,
              'Optional. The full origin. When unset, the address of the first request defines where passkeys work.',
            ],
            [<Code key="rp-id">RP_ID</Code>, 'Optional. The hostname passkeys are bound to.'],
            [<Code key="subject">VAPID_SUBJECT</Code>, 'Optional. A contact for the push service.'],
          ]}
        />
        <P>
          Set <Code>ORIGIN</Code> to fix the address: sign-in and writes from any other address are
          then refused. Replacing the VAPID keys later invalidates every push subscription, and each
          device has to turn notifications off and on again.
        </P>
      </Subsection>

      <Subsection title="First sign-in and passkeys">
        <P>
          The first visit asks for the setup token and a passkey. Registration closes once a passkey
          exists, and you add other devices from Settings while signed in. The last passkey cannot
          be removed. There are no user accounts, so anyone who can sign in sees every channel.
        </P>
      </Subsection>

      <Subsection title="Running locally">
        <CodeBlock
          code={`pnpm install\npnpm keygen     # writes .dev.vars with a VAPID key pair and a setup token\npnpm dev        # runs the server and the web app locally\npnpm dev:mock   # the web app against fixtures, with no server`}
        />
      </Subsection>
    </Section>
  );
}
