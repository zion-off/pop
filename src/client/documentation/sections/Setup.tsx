import { Code, CodeBlock, P, Section, SERVER_URL, Steps, Subsection, Table } from '../blocks.tsx';

export function SetupSection() {
  return (
    <Section id="setup" title="Setup">
      <Subsection title="Getting started">
        <Steps>
          <li>
            Install the CLI. You need Node 22 or newer and curl.
            <CodeBlock
              code={`curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/install.sh | sh`}
            />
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
          You need Node 22.18 or newer, pnpm and a Cloudflare account with Workers, D1 and Durable
          Objects. This script checks your tools, forks the repository, logs you in to GitHub and
          Cloudflare, generates the keys, deploys and sets up the CLI, one step at a time:
        </P>
        <CodeBlock code="curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/deploy.sh | sh" />
        <P>
          It prints the setup token once. Running it again redeploys and keeps the existing secrets.
        </P>
        <P>
          The Worker takes its address from the request, so that is all it needs. Passkeys are tied
          to the address, so register yours on the one you plan to keep. A passkey made on{' '}
          <Code>workers.dev</Code> will not work on a custom domain you add later.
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
