import { LIMITS } from '../../../shared/limits.ts';
import { Code, CodeBlock, List, P, Section, SERVER_URL, Subsection, Table } from '../blocks.tsx';

export function CliSection() {
  return (
    <Section id="cli" title="CLI">
      <P>
        The CLI has no built-in server, so set one first. It is saved in{' '}
        <Code>~/.config/pop/config.json</Code>. Until a URL is set, <Code>send</Code>,{' '}
        <Code>ask</Code>, <Code>logs</Code> and <Code>update</Code> exit with an error.
      </P>
      <CodeBlock code={`pop config url ${SERVER_URL}`} />

      <Subsection title="Commands">
        <Table
          head={['Command', 'What it does']}
          rows={[
            [
              <Code key="send">
                send [-c CHANNEL] [-t TITLE] [-u URL] [-q] [--no-push] [MESSAGE...]
              </Code>,
              'Send a message.',
            ],
            [
              <Code key="ask">
                ask [-c CHANNEL] [-o OPTION]... [-m] [-i LABEL] [--timeout D] [MESSAGE...]
              </Code>,
              'Ask a question, wait for the answer in the app, and print it.',
            ],
            [
              <Code key="logs">logs [-c CHANNEL] [-n N|all] [-f] [--json]</Code>,
              'Print recent messages; -f keeps following.',
            ],
            [
              <Code key="config">config [url [URL]]</Code>,
              'Show the settings, print the stored URL, or set it.',
            ],
            [
              <Code key="login">login [CHANNEL]</Code>,
              "Store the channel's API key in the system keystore (or a private file).",
            ],
            [<Code key="logout">logout [CHANNEL]</Code>, "Remove the channel's stored API key."],
            [<Code key="update">update</Code>, 'Replace this CLI with the latest version.'],
          ]}
        />
        <P>
          Every command takes <Code>-h</Code>. The installer and <Code>pop update</Code> also put
          the manual page in <Code>~/.local/share/man/man1</Code>, so <Code>man pop</Code> has the
          full reference.
        </P>
      </Subsection>

      <Subsection title="send">
        <P>
          Takes the message from its arguments or from standard input (no message, or a lone{' '}
          <Code>-</Code>), and prints the message id. <Code>-q</Code> hides the id, <Code>-t</Code>{' '}
          sets the title, and <Code>-u</Code> (<Code>--url</Code>) attaches a link. Tapping the
          notification opens the link instead of the app. <Code>--no-push</Code> sends no push
          notification: the message is still stored and streamed, and the channel's push setting
          still applies. <Code>ask</Code> always pushes.
        </P>
        <CodeBlock
          code={`pop send -c deploys "build finished"\npop send -c deploys -u https://ci.example.com/runs/812 "build failed"\nmake 2>&1 | tail -n 5 | pop send -c deploys -t make`}
        />
      </Subsection>

      <Subsection title="ask">
        <P>
          Sends the question as a message with a card, then waits until you answer it in the app.
          Tapping its notification opens the card, even when it has a link. Takes <Code>-c</Code>,{' '}
          <Code>-t</Code> and <Code>-u</Code> like <Code>send</Code>, and the question the same way.
        </P>
        <Table
          head={['Option', 'Meaning']}
          rows={[
            [
              <Code key="o">-o OPTION</Code>,
              `An answer to pick. Repeat it for up to ${LIMITS.askOptions}. One can be picked, unless -m is given.`,
            ],
            [<Code key="m">-m</Code>, 'Allow picking one or more of the options.'],
            [
              <Code key="i">-i LABEL</Code>,
              'A field to type the answer in, with this label. With -o it is optional; alone it is the whole answer.',
            ],
            [
              <Code key="timeout">--timeout D</Code>,
              'How long to wait: 30s, 10m, 2h. 10m by default, up to a week. The question closes when the wait ends, so it cannot be answered late. 0 waits until it is answered.',
            ],
            [
              <Code key="json">--json</Code>,
              "Print { id, options, text }, with null for what is absent. id is the answer's, not the ask's.",
            ],
          ]}
        />
        <P>
          With neither <Code>-o</Code> nor <Code>-i</Code>, the answer is typed in a field labelled
          Reply. It prints each picked option on its own line, then the typed text, and exits with
          0. With both <Code>-o</Code> and <Code>-i</Code>, use <Code>--json</Code> to tell the
          options from the text. If nothing is answered in time it exits with 124. While it waits it
          holds one of the key's {LIMITS.maxListenersPerKey} open streams, so give agents that ask
          several questions at once their own keys.
        </P>
        <CodeBlock
          code={`pop ask -c agent -o Approve -o Reject -i Reason "Deploy v2 to production?"\npop ask -c agent -m -o eu-west-1 -o us-east-1 "Which regions get the cache change?"\nbranch=$(pop ask -c agent --timeout 1h "Which branch should I rebase onto?")`}
        />
      </Subsection>

      <Subsection title="logs">
        <P>
          Prints oldest first, one message per line: the time in UTC, the title, then the body.
          Extra lines of a multi-line body are indented, and a link follows on its own indented
          line.
        </P>
        <Table
          head={['Option', 'Meaning']}
          rows={[
            [
              <Code key="n">-n N</Code>,
              'How many of the most recent messages to show: a number, or all. 10 by default.',
            ],
            [
              <Code key="f">-f</Code>,
              'Keep running and print new messages as they arrive. It reconnects if the connection drops, prints what it missed, and exits with an error if the key is revoked.',
            ],
            [<Code key="n0">-n 0 -f</Code>, 'Print only new messages.'],
            [
              <Code key="json">--json</Code>,
              'One JSON object per line, for other programs. Fields: id, channelId, channelName, title, message, url (null without a link), replyTo, action, createdAt (Unix milliseconds). See the message object under HTTP API.',
            ],
          ]}
        />
        <CodeBlock
          code={`pop logs -c deploys                      # the last 10 messages\npop logs -c deploys -n 50 -f             # the last 50, then new ones\npop logs -c deploys -n 0 -f --json | jq -r .message`}
        />
      </Subsection>

      <Subsection title="login and logout">
        <P>
          <Code>login</Code> asks for the server URL if none is set (on a terminal), then reads the
          key without echoing it. When standard input is not a terminal it reads the key from there,
          so <Code>pop login deploys &lt; keyfile</Code> works; set the URL first in that case.
        </P>
        <List>
          <li>macOS: the Keychain.</li>
          <li>Linux: the Secret Service, through secret-tool.</li>
          <li>
            Neither (such as a headless server): <Code>~/.config/pop/keys.json</Code> with mode 600,
            and the CLI tells you so.
          </li>
        </List>
      </Subsection>

      <Subsection title="Environment">
        <Table
          head={['Variable', 'Effect']}
          rows={[
            [
              <Code key="key">POP_KEY</Code>,
              'API key. Overrides any stored key, and is not stored.',
            ],
            [
              <Code key="channel">POP_CHANNEL</Code>,
              'Default channel. The channel is picked from -c, then POP_CHANNEL, then default.',
            ],
            [
              <Code key="url">POP_URL</Code>,
              'Server URL. Overrides the one set with pop config url.',
            ],
          ]}
        />
        <P>
          Messages go to standard output and everything else to standard error. Exit codes: 0 for
          success, 1 for failure, 2 for bad usage, and 124 when <Code>ask</Code> gets no answer in
          time.
        </P>
      </Subsection>

      <Subsection title="Example: a coding agent">
        <P>
          Install the CLI where the agent runs, give it its own channel and key, and set{' '}
          <Code>POP_URL</Code> and <Code>POP_KEY</Code> in its environment. Then add this to its
          instructions file (<Code>AGENTS.md</Code>, <Code>CLAUDE.md</Code>):
        </P>
        <CodeBlock
          code={`When you finish a long task, notify me:\n\npop send -t "<repo or task>" "<one sentence: what happened>"\n\nWhen you're blocked on a decision, ask me and use the answer it prints:\n\npop ask -t "<repo or task>" -o "<choice>" -o "<choice>" "<the question>"\n\nIt exits with 124 if I don't answer within 10 minutes.`}
        />
      </Subsection>
    </Section>
  );
}
