#!/usr/bin/env node
import { realpathSync, renameSync, writeFileSync, chmodSync } from 'node:fs';
import { parseSendArgs, joinMessage } from './args.ts';
import { failureDetail } from './api.ts';
import { channelName, DEFAULT_CHANNEL, DEFAULT_URL, resolveKey, serverUrl } from './config.ts';
import { FatalError, UsageError } from './errors.ts';
import { deleteKey, KeystoreError, setKey } from './keystore.ts';
import { logs } from './logs.ts';

const USAGE = `Usage: pop <command> [options]

Commands:
  send [-c CHANNEL] [-t TITLE] [-q] [MESSAGE...]   Send a notification
  logs [-c CHANNEL] [-n N|all] [-f]                Print recent messages; -f keeps following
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
  pop logs -c deploys -n 20 -f
`;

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
  const key = resolveKey(channel);

  const fromStdin =
    args.message.length === 0 || (args.message.length === 1 && args.message[0] === '-');
  if (fromStdin && process.stdin.isTTY) {
    throw new UsageError('no message given (pass it as an argument or on standard input)');
  }
  const message = (fromStdin ? await readStdin() : joinMessage(args.message)).trim();
  if (!message) throw new UsageError('message is empty');

  const base = serverUrl();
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
  throw new Error(`send failed (${res.status}): ${await failureDetail(res)}`);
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
  const base = serverUrl();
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
    case 'logs':
      return logs(rest);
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
  if (e instanceof FatalError) fail(e.message);
  if (e instanceof KeystoreError) fail(e.message);
  const code = (e as { code?: string }).code;
  if (code?.startsWith('ERR_PARSE_ARGS')) fail(`${(e as Error).message}; try 'pop --help'`, 2);
  fail((e as Error).message);
});
