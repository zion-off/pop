import { LIMITS } from '../../../shared/limits.ts';
import { Code, P, Section, Subsection, Table } from '../blocks.tsx';

export function OverviewSection() {
  return (
    <Section id="overview" title="Overview">
      <P>
        pop sends messages from your scripts and tools to you. When a coding agent finishes, a
        deploy fails or a nightly job has something to report, it runs one command or makes one HTTP
        request. The message lands on your phone, in the web app and in any terminal watching the
        channel.
      </P>
      <Subsection title="Concepts">
        <Table
          head={['Term', 'Meaning']}
          rows={[
            [
              'Channel',
              <>
                A named stream of messages, like <Code>deploys</Code> or <Code>agent-backend</Code>.
                Each has its own retention and push setting.
              </>,
            ],
            [
              'Key',
              <>
                An API key that belongs to one channel. It can send to that channel, read its
                history and stream it, and nothing else. A channel can have{' '}
                {LIMITS.maxActiveKeysPerChannel} active keys, so give every script its own.
              </>,
            ],
            [
              'Message',
              <>
                An optional title (up to {LIMITS.title} characters, the channel name by default), a
                body (up to {LIMITS.message}) and an optional link (up to {LIMITS.url}).
              </>,
            ],
            [
              'Ask',
              'A message with a card: options to pick (one, or several), a field to type in, or both. A script sends one with pop ask and waits for the answer you give in the app.',
            ],
            [
              'Retention',
              'Messages are deleted after a number of days, set per channel with a default for the instance.',
            ],
          ]}
        />
      </Subsection>
      <Subsection title="Ways in">
        <Table
          head={['Interface', 'Authenticates with', 'Used for']}
          rows={[
            ['CLI', 'A channel API key', 'Sending and reading from scripts and terminals'],
            ['HTTP API', 'A channel API key', 'The same, from any language'],
            [
              'Web app',
              'A passkey and a session cookie',
              'Managing channels and keys, reading messages',
            ],
          ]}
        />
      </Subsection>
    </Section>
  );
}
