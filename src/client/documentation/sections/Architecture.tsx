import { Code, P, Section, Subsection, Table } from '../blocks.tsx';

export function ArchitectureSection() {
  return (
    <Section id="architecture" title="Architecture">
      <P>
        pop is a single Cloudflare Worker, written in TypeScript with Hono. It serves the web app as
        static assets, handles <Code>/api</Code> and hands out the CLI at <Code>/pop</Code>.
        Messages, channels, keys and settings live in D1, Cloudflare's SQLite database. The tables
        are created on the first request after a deploy, so there is no migration step.
      </P>

      <Subsection title="Sending a message">
        <P>
          A send is authenticated by its API key and rate limited per key. The message is inserted
          into D1, then two things happen in parallel: a Web Push goes to every subscribed device
          (unless the channel has push off or the sender sent push: false), and the message is
          handed to the channel's Durable Object. A failure in the Durable Object is logged and does
          not fail the send.
        </P>
        <P>
          Pushes use the Web Push protocol with VAPID keys. Each one is a Declarative Web Push
          message, so Safari on iOS 18.4 and later shows it straight from the push, without starting
          the web app. Other browsers pass it to the service worker, which shows it. The push
          service tells the server when a subscription is gone, and the server deletes it. A message
          written in the web app is pushed to every device except the sender's.
        </P>
        <P>
          Tapping a notification opens its link if it has one, and the message in the app if not.
          Opening or deleting a message in the app, or clearing its channel, closes its notification
          on that device.
        </P>
      </Subsection>

      <Subsection title="Asking and answering">
        <P>
          An ask is stored like any message, with its card in a JSON <Code>action</Code> column. An
          answer is a message too: its <Code>reply_to</Code> points at the ask, its{' '}
          <Code>action</Code> holds the picked options and text, and its body is built from them so
          every reader can show it. Answering marks the ask with <Code>answeredAt</Code> and inserts
          the answer in one transaction, and the insert only runs if the mark was just made. So an
          ask is answered once, even if two answers arrive together or the first is later deleted. A
          unique index on the answer's <Code>reply_to</Code> backs this up.
        </P>
        <P>
          Answers are not pushed. They reach the waiting CLI through the channel's stream, which the
          CLI opens before it sends the ask so a quick answer is not missed. After a reconnect it
          reads what it missed with <Code>after</Code>, like <Code>logs -f</Code>.
        </P>
      </Subsection>

      <Subsection title="Streaming">
        <P>
          There is one Durable Object per channel. It holds the channel's open WebSockets and writes
          each new message to them. It uses the WebSocket Hibernation API, so a channel with idle
          listeners is evicted from memory while Cloudflare keeps the connections open, and it
          answers <Code>ping</Code> with <Code>pong</Code> without waking up.
        </P>
      </Subsection>

      <Subsection title="Retention and cleanup">
        <P>
          Retention is applied when reading, so an expired message disappears at once. An hourly
          cron trigger deletes the rows, along with expired sessions and passkey challenges.
        </P>
      </Subsection>

      <Subsection title="Security">
        <P>
          API keys are stored as SHA-256 hashes, so the full key exists only when it is issued.
          Sign-in uses WebAuthn passkeys, and a session is an <Code>HttpOnly</Code>,{' '}
          <Code>SameSite=Strict</Code> cookie that lasts 30 days, stored as a hash. Writes from the
          web app must come from the instance's own origin. The endpoints that take an API key do
          not use cookies.
        </P>
      </Subsection>

      <Subsection title="Code layout">
        <Table
          head={['Path', 'Contents']}
          rows={[
            [
              <Code key="routes">src/worker/http</Code>,
              'Hono routes and middleware: authentication, rate limits, validation.',
            ],
            [
              <Code key="services">src/worker/services</Code>,
              'The logic: sending, push, sessions, passkeys, retention.',
            ],
            [<Code key="repos">src/worker/repositories</Code>, 'The only code that talks to D1.'],
            [<Code key="hub">src/worker/hub</Code>, 'The per-channel Durable Object.'],
            [
              <Code key="shared">src/shared</Code>,
              'Schemas and limits used by the Worker, the web app and the CLI.',
            ],
            [
              <Code key="client">src/client</Code>,
              'The web app (a React PWA) and its service worker.',
            ],
            [
              <Code key="cli">src/cli</Code>,
              'The CLI, bundled into one file that the Worker serves.',
            ],
          ]}
        />
      </Subsection>
    </Section>
  );
}
