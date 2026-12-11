import { Code, CodeBlock, List, P, Section, SERVER_URL, Subsection, Table } from '../blocks.tsx';

export function CliSection() {
  return (
    <Section id="cli" title="CLI">
      <P>
        The CLI has no built-in server, so set one first. It is saved in{' '}
        <Code>~/.config/pop/config.json</Code>. Until a URL is set, <Code>send</Code>,{' '}
        <Code>logs</Code> and <Code>update</Code> exit with an error.
      </P>
      <CodeBlock code={`pop config url ${SERVER_URL}`} />

      <Subsection title="Commands">
        <Table
          head={['Command', 'What it does']}
          rows={[
            [
              <Code key="send">send [-c CHANNEL] [-t TITLE] [-u URL] [-q] [MESSAGE...]</Code>,
              'Send a message.',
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
          Every command takes <Code>-h</Code>.
        </P>
      </Subsection>

      <Subsection title="send">
        <P>
          Takes the message from its arguments or from standard input (no message, or a lone{' '}
          <Code>-</Code>), and prints the message id. <Code>-q</Code> hides the id, <Code>-t</Code>{' '}
          sets the title, and <Code>-u</Code> (<Code>--url</Code>) attaches a link. Tapping the
          notification opens the link instead of the app.
        </P>
        <CodeBlock
          code={`pop send -c deploys "build finished"\npop send -c deploys -u https://ci.example.com/runs/812 "build failed"\nmake 2>&1 | tail -n 5 | pop send -c deploys -t make`}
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
              'One JSON object per line, for other programs. Fields: id, channelId, channelName, title, message, url (null without a link), createdAt (Unix milliseconds).',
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
          success, 1 for failure, 2 for bad usage.
        </P>
      </Subsection>

      <Subsection title="Example: a coding agent">
        <P>
          Install the CLI where the agent runs, give it its own channel and key, and set{' '}
          <Code>POP_URL</Code> and <Code>POP_KEY</Code> in its environment. Then add this to its
          instructions file (<Code>AGENTS.md</Code>, <Code>CLAUDE.md</Code>):
        </P>
        <CodeBlock
          code={`When you finish a long task, or you're blocked and need my input, notify me:\n\npop send -t "<repo or task>" "<one sentence: what happened or what you need>"`}
        />
      </Subsection>
    </Section>
  );
}
