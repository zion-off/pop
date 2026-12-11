import {
  Code,
  CodeBlock,
  Endpoint,
  List,
  P,
  Section,
  SERVER_URL,
  Subsection,
  Table,
} from '../blocks.tsx';
import { LIMITS } from '../../../shared/limits.ts';

const MESSAGE_EXAMPLE = `{
  "id": 42,
  "channelId": "3f2c…",
  "channelName": "deploys",
  "title": "deploys",
  "message": "release 1.4 is live",
  "url": "https://github.com/acme/app/releases/v1.4",
  "createdAt": 1765399200000
}`;

type Route = [method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, purpose: string];

const SESSION_ROUTES: { title: string; routes: Route[] }[] = [
  {
    title: 'Sign-in',
    routes: [
      ['GET', '/api/auth/state', 'Whether a passkey is registered and the caller is signed in.'],
      [
        'POST',
        '/api/auth/register/options',
        'Start registering a passkey. Needs the setup token on a new instance.',
      ],
      ['POST', '/api/auth/register/verify', 'Finish registering a passkey.'],
      ['POST', '/api/auth/login/options', 'Start a passkey sign-in.'],
      ['POST', '/api/auth/login/verify', 'Finish a sign-in and set the session cookie.'],
      ['POST', '/api/auth/logout', 'End the session.'],
    ],
  },
  {
    title: 'Passkeys',
    routes: [
      ['GET', '/api/passkeys', 'List passkeys.'],
      ['DELETE', '/api/passkeys/:id', 'Remove a passkey. The last one cannot be removed.'],
    ],
  },
  {
    title: 'Channels and keys',
    routes: [
      ['GET', '/api/channels', 'List channels with their keys.'],
      [
        'POST',
        '/api/channels',
        'Create a channel: { name, retentionDays? }. Returns its first key.',
      ],
      ['PATCH', '/api/channels/:id', 'Update { name?, retentionDays?, pushEnabled? }.'],
      ['DELETE', '/api/channels/:id', 'Delete a channel with its messages and keys.'],
      ['POST', '/api/channels/:id/keys', 'Issue a key. It is shown once.'],
      ['DELETE', '/api/keys/:id', 'Revoke a key and close its open streams.'],
      ['DELETE', '/api/channels/:id/notifications', "Delete a channel's messages."],
      ['POST', '/api/channels/:id/messages', 'Send a message as the signed-in user.'],
    ],
  },
  {
    title: 'Messages',
    routes: [
      ['GET', '/api/notifications', 'Page through messages, newest first: ?channel=ID&before=ID.'],
      ['GET', '/api/notifications/:id', 'Read one message.'],
      ['DELETE', '/api/notifications/:id', 'Delete one message.'],
    ],
  },
  {
    title: 'Push and settings',
    routes: [
      ['POST', '/api/push/subscribe', "Register this device's push subscription."],
      ['POST', '/api/push/unsubscribe', 'Remove it: { endpoint }.'],
      ['POST', '/api/push/test', 'Send a test notification to every device.'],
      ['GET', '/api/config', 'The VAPID public key and the default retention.'],
      ['PUT', '/api/settings', 'Set the default retention: { defaultRetentionDays }.'],
    ],
  },
];

export function HttpApiSection() {
  return (
    <Section id="http" title="HTTP API">
      <P>
        Everything is under <Code>/api</Code> on your instance. Requests and responses are JSON, and
        every error has the form <Code>{'{ "error": "..." }'}</Code>.
      </P>

      <Subsection title="Authentication">
        <P>
          The endpoints for sending and reading take a channel's API key as a bearer token. They do
          not use cookies and are not restricted by origin:
        </P>
        <CodeBlock code="Authorization: Bearer <key>" />
      </Subsection>

      <Subsection title="Errors">
        <Table
          head={['Status', 'Meaning']}
          rows={[
            ['400', 'The request body or query is invalid.'],
            ['401', 'Missing, unknown or revoked API key.'],
            ['413', 'The request body is over 32 KB.'],
            ['426', 'The stream endpoint needs a WebSocket upgrade.'],
            ['429', 'Rate limited, or too many open streams for the key.'],
          ]}
        />
      </Subsection>

      <Subsection title="The message object">
        <CodeBlock code={MESSAGE_EXAMPLE} />
        <P>
          <Code>url</Code> is the attached link, or <Code>null</Code> when there is none.{' '}
          <Code>createdAt</Code> is Unix time in milliseconds, and <Code>id</Code> grows with every
          message.
        </P>
      </Subsection>

      <Subsection title="Send a message">
        <Endpoint method="POST" path="/api/send" />
        <Table
          head={['Field', 'Type', 'Notes']}
          rows={[
            [
              <Code key="title">title</Code>,
              'string, optional',
              `1 to ${LIMITS.title} characters. Defaults to the channel name.`,
            ],
            [<Code key="message">message</Code>, 'string', `1 to ${LIMITS.message} characters.`],
            [
              <Code key="url">url</Code>,
              'string, optional',
              `An http or https link, up to ${LIMITS.url} characters. Tapping the notification opens it instead of the app.`,
            ],
          ]}
        />
        <CodeBlock
          code={`curl -X POST ${SERVER_URL}/api/send \\\n  -H "Authorization: Bearer $POP_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"title": "deploys", "message": "release 1.4 is live"}'\n\n# 201\n{ "id": 42, "delivered": 2 }`}
        />
        <P>
          <Code>id</Code> is the new message's id, and <Code>delivered</Code> is how many devices
          the push service accepted the push for (0 when the channel's push is off).
        </P>
      </Subsection>

      <Subsection title="Read messages">
        <Endpoint method="GET" path="/api/messages" />
        <Table
          head={['Query', 'Meaning']}
          rows={[
            [
              <Code key="limit">limit</Code>,
              `1 to ${LIMITS.maxMessagePage}. ${LIMITS.pageSize} by default.`,
            ],
            [<Code key="before">before</Code>, 'Messages older than this id, newest first.'],
            [<Code key="after">after</Code>, 'Messages newer than this id, oldest first.'],
          ]}
        />
        <P>
          <Code>before</Code> and <Code>after</Code> cannot be combined. With neither, you get the
          latest messages, newest first.
        </P>
        <CodeBlock
          code={`curl "${SERVER_URL}/api/messages?limit=2" -H "Authorization: Bearer $POP_KEY"\n\n# 200\n{ "items": [ { …message }, { …message } ], "next": 40 }`}
        />
        <P>
          <Code>next</Code> is the cursor to pass back to continue in the same direction (as{' '}
          <Code>before</Code> or <Code>after</Code>), and is <Code>null</Code> on the last page.
          Messages past their retention are not returned.
        </P>
      </Subsection>

      <Subsection title="Stream messages">
        <Endpoint method="GET" path="/api/messages/stream" note="WebSocket" />
        <P>
          Open a WebSocket with the same <Code>Authorization</Code> header. Each new message in the
          channel arrives as a text frame holding one message object.
        </P>
        <List>
          <li>
            Send the text <Code>ping</Code> to keep the connection alive. The server answers{' '}
            <Code>pong</Code>.
          </li>
          <li>
            Up to {LIMITS.maxListenersPerKey} open streams per key. Beyond that the upgrade is
            refused with 429.
          </li>
          <li>
            If the key is revoked, the server closes the socket with code 1008 (
            <Code>access revoked</Code>).
          </li>
          <li>
            Messages sent while you were disconnected are not replayed. Fetch them with{' '}
            <Code>/api/messages?after=ID</Code> using the last id you saw.
          </li>
        </List>
      </Subsection>

      <Subsection title="The web app's endpoints">
        <P>
          The web app uses the endpoints below. They need the <Code>pop_session</Code> cookie from a
          passkey sign-in (<Code>HttpOnly</Code>, <Code>SameSite=Strict</Code>, 30 days), and a
          write must carry an <Code>Origin</Code> header matching the instance. They are not meant
          for scripts, which should use an API key.
        </P>
        {SESSION_ROUTES.map(({ title, routes }) => (
          <div key={title} className="grid grid-cols-[minmax(0,1fr)] gap-2">
            <h4 className="text-[14px] font-semibold text-ink">{title}</h4>
            <Table
              head={['Method', 'Path', 'Purpose']}
              rows={routes.map(([method, path, purpose]) => [
                method,
                <Code key={path}>{path}</Code>,
                purpose,
              ])}
            />
          </div>
        ))}
        <P>
          A message sent from the app with <Code>POST /api/channels/:id/messages</Code> is pushed to
          every device except the sender. The sender names its own push endpoint in the{' '}
          <Code>x-push-endpoint</Code> header.
        </P>
      </Subsection>
    </Section>
  );
}
