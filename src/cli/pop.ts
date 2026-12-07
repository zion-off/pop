#!/usr/bin/env node
import { realpathSync, renameSync, writeFileSync, chmodSync } from 'node:fs';
import { parseSendArgs, joinMessage } from './args.ts';
import { deleteKey, getKey, KeystoreError, setKey } from './keystore.ts';

const DEFAULT_URL = 'https://pop.zzzzion.com';
const DEFAULT_CHANNEL = 'default';

const channelName = (flag?: string) => flag || process.env.POP_CHANNEL || DEFAULT_CHANNEL;

const USAGE = `Usage: pop <command> [options]

Commands:
  send [-c CHANNEL] [-t TITLE] [-q] [MESSAGE...]   Send a notification
  login [CHANNEL]                                  Store the channel's API key in the system keystore (or a private file)
  logout [CHANNEL]                                 Remove the channel's stored API key
  update                                           Replace this CLI with the latest version

With no MESSAGE, or with "-", send reads the message from standard input.

Environment:
  POP_KEY       API key; takes precedence over the keystore
  POP_CHANNEL   Default channel name (default "${DEFAULT_CHANNEL}")
  POP_URL       Server URL (default ${DEFAULT_URL})

Examples:
  pop send "build finished"
  make 2>&1 | tail -n 5 | pop send -t make
  pop login deploys < keyfile
  pop send -c deploys "released v2"
`;

class UsageError extends Error {}

function fail(msg: string, code = 1): never {
  process.stderr.write(`pop: ${msg}\n`);
  process.exit(code);
}

async function readStdin(): Promise<string> {
  let data = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) data += chunk;
  return data;
}

// Prompts on stderr without echoing the typed characters.
async function promptSecret(prompt: string): Promise<string> {
  process.stderr.write(prompt);
  const stdin = process.stdin;
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let buf = '';
    const done = (err?: Error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', onData);
      process.stderr.write('\n');
      err ? reject(err) : resolve(buf);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') return done();
        if (ch === '\u0003') return done(new UsageError('interrupted'));
        if (ch === '\u007f' || ch === '\b') buf = buf.slice(0, -1);
        else buf += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function send(argv: string[]): Promise<void> {
  const args = parseSendArgs(argv);
  if (args.help) {
    process.stdout.write(USAGE);
    return;
  }

  const channel = channelName(args.channel);
  const key = process.env.POP_KEY?.trim() || getKey(channel);
  if (!key)
    throw new UsageError(
      `no API key for channel '${channel}'; run \`pop login ${channel}\` or set POP_KEY`,
    );

  const fromStdin =
    args.message.length === 0 || (args.message.length === 1 && args.message[0] === '-');
  if (fromStdin && process.stdin.isTTY) {
    throw new UsageError('no message given (pass it as an argument or on standard input)');
  }
  const message = (fromStdin ? await readStdin() : joinMessage(args.message)).trim();
  if (!message) throw new UsageError('message is empty');

  const base = (process.env.POP_URL || DEFAULT_URL).replace(/\/+$/, '');
  const body: { message: string; title?: string } = { message };
  if (args.title) body.title = args.title;

  let res: Response;
  try {
    res = await fetch(`${base}/api/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new Error(`cannot reach ${base}: ${(e as Error).message}`);
  }

  if (res.status === 201) {
    if (!args.quiet) {
      const { id } = (await res.json()) as { id: string };
      process.stdout.write(`${id}\n`);
    }
    return;
  }
  const detail =
    res.status === 401
      ? 'invalid or revoked API key'
      : res.status === 429
        ? 'rate limited'
        : await res.text();
  throw new Error(`send failed (${res.status}): ${detail.trim().slice(0, 300)}`);
}

async function login(argv: string[]): Promise<void> {
  const channel = channelName(argv[0]);
  const raw = process.stdin.isTTY
    ? await promptSecret(`API key for channel '${channel}': `)
    : await readStdin();
  const key = raw.trim();
  if (!key) throw new UsageError('empty key');
  setKey(channel, key);
}

function logout(argv: string[]): void {
  const channel = channelName(argv[0]);
  if (!deleteKey(channel)) throw new Error(`no stored key for channel '${channel}'`);
}

async function update(): Promise<void> {
  const self = realpathSync(process.argv[1]);
  if (self.endsWith('.ts')) throw new Error('running from source; update with git instead');
  const base = (process.env.POP_URL || DEFAULT_URL).replace(/\/+$/, '');
  const res = await fetch(`${base}/pop`).catch((e: Error) => {
    throw new Error(`cannot reach ${base}: ${e.message}`);
  });
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  const code = await res.text();
  if (!code.startsWith('#!')) throw new Error('downloaded file is not the pop CLI');
  const tmp = `${self}.new`;
  writeFileSync(tmp, code);
  chmodSync(tmp, 0o755);
  renameSync(tmp, self);
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  switch (cmd) {
    case 'send':
      return send(rest);
    case 'login':
      return login(rest);
    case 'logout':
      return logout(rest);
    case 'update':
      return update();
    case '-h':
    case '--help':
    case 'help':
      process.stdout.write(USAGE);
      return;
    case undefined:
      process.stderr.write(USAGE);
      process.exit(2);
    default:
      throw new UsageError(`unknown command '${cmd}'; try 'pop --help'`);
  }
}

main().catch((e: unknown) => {
  if (e instanceof UsageError) fail(e.message, 2);
  if (e instanceof KeystoreError) fail(e.message);
  const code = (e as { code?: string }).code;
  if (code?.startsWith('ERR_PARSE_ARGS')) fail(`${(e as Error).message}; try 'pop --help'`, 2);
  fail((e as Error).message);
});
