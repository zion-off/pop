#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { realpathSync, renameSync, writeFileSync, chmodSync } from 'node:fs';
import { resolve } from 'node:path';
import { ApiError, PopApi } from './api.ts';
import { parseSendArgs } from './args.ts';
import { ask } from './ask.ts';
import { channelName, DEFAULT_CHANNEL, resolveKey, serverUrl } from './config.ts';
import { configure, ensureServerUrl } from './configure.ts';
import { FatalError, TIMED_OUT_EXIT, TimedOutError, UsageError } from './errors.ts';
import { readMessage, readStdin } from './input.ts';
import { deleteKey, KeystoreError, setKey } from './keystore.ts';
import { logs } from './logs.ts';
import { installManPage, MAN_PAGE, manDir } from './manpage.ts';
import { tildify } from './paths.ts';
import { promptSecret } from './prompt.ts';

const USAGE = `Usage: pop <command> [options]

Commands:
  send [-c CHANNEL] [-t TITLE] [-u URL] [-q] [--no-push] [MESSAGE...]  Send a notification
  ask [-c CHANNEL] [-o OPTION]... [-i LABEL] [MESSAGE...]             Ask a question and print the answer
  logs [-c CHANNEL] [-n N|all] [-f] [--json]                          Print recent messages; -f keeps following
  config [url [URL]]                                                  Show or set the server URL
  login [CHANNEL]                                                     Store the channel's API key in the system keystore (or a private file)
  logout [CHANNEL]                                                    Remove the channel's stored API key
  update                                                              Replace this CLI with the latest version
  --version                                                           Print the version

Run 'pop send --help', 'pop ask --help' or 'pop logs --help' for their options.
Run 'man pop' for the full reference.

Environment:
  POP_KEY       API key; takes precedence over the keystore
  POP_CHANNEL   Default channel name (default "${DEFAULT_CHANNEL}")
  POP_URL       Server URL; overrides the one set with 'pop config url'

Examples:
  pop send "build finished"
  make 2>&1 | tail -n 5 | pop send -t make
  pop config url https://pop.example.com
  pop login deploys < keyfile
  pop send -c deploys -u https://github.com/acme/app/releases/v2 "released v2"
  pop ask -c agent -o Approve -o Reject "Deploy v2 to production?"
  pop logs -c deploys -n 20 -f
`;

const SEND_USAGE = `Usage: pop send [-c CHANNEL] [-t TITLE] [-u URL] [-q] [--no-push] [MESSAGE...]

Send a notification and print its id.

Options:
  -c, --channel CHANNEL   Channel to send to (default $POP_CHANNEL, else "${DEFAULT_CHANNEL}")
  -t, --title TITLE       Title (default the channel name)
  -u, --url URL           Link that tapping the notification opens, instead of the app
  -q, --quiet             Do not print the message id
      --no-push           Store and stream the message, but send no push notification

With no MESSAGE, or with "-", the message is read from standard input.

Examples:
  pop send "build finished"
  make 2>&1 | tail -n 5 | pop send -t make
  pop send -c deploys -u https://github.com/acme/app/releases/v2 "released v2"
`;

const BAD_REQUEST = 400;
const USAGE_EXIT = 2;

const HELP_FLAGS = new Set(['-h', '--help']);
const SIMPLE_COMMANDS = new Set(['login', 'logout', 'update']);

function fail(msg: string, code = 1): never {
  process.stderr.write(`pop: ${msg}\n`);
  process.exit(code);
}

async function send(argv: string[]): Promise<void> {
  const args = parseSendArgs(argv);
  if (args.help) {
    process.stdout.write(SEND_USAGE);
    return;
  }
  const api = new PopApi(serverUrl(), resolveKey(channelName(args.channel)));
  const message = await readMessage(args.message);
  const id = await api.send({
    message,
    title: args.title,
    url: args.url,
    ...(args.noPush ? { push: false } : {}),
  });
  if (!args.quiet) process.stdout.write(`${id}\n`);
}

async function login(argv: string[]): Promise<void> {
  if (argv.length > 1) throw new UsageError('usage: pop login [CHANNEL]');
  const channel = channelName(argv[0]);
  await ensureServerUrl();
  const raw = process.stdin.isTTY
    ? await promptSecret(`API key for channel '${channel}': `)
    : await readStdin();
  const key = raw.trim();
  if (!key) throw new UsageError('empty key');
  setKey(channel, key);
}

function logout(argv: string[]): void {
  if (argv.length > 1) throw new UsageError('usage: pop logout [CHANNEL]');
  const channel = channelName(argv[0]);
  if (!deleteKey(channel)) throw new Error(`no stored key for channel '${channel}'`);
}

declare const __POP_VERSION__: string | undefined;
const VERSION = typeof __POP_VERSION__ === 'undefined' ? 'dev' : __POP_VERSION__;

const RELEASES = 'https://github.com/zion-off/pop/releases';

async function fetchOk(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init).catch((e: Error) => {
    throw new Error(`cannot reach github.com: ${e.message}`);
  });
  if (!res.ok && !(init?.redirect === 'manual' && res.status >= 300 && res.status < 400)) {
    throw new Error(`download failed (${res.status})`);
  }
  return res;
}

async function download(url: string): Promise<Buffer> {
  return Buffer.from(await (await fetchOk(url)).arrayBuffer());
}

function matchesChecksum(sums: string, name: string, content: Buffer): boolean {
  const want = sums
    .split('\n')
    .find((line) => line.endsWith(`  ${name}`))
    ?.split(' ')[0];
  return want === createHash('sha256').update(content).digest('hex');
}

async function latestTag(): Promise<string> {
  const res = await fetchOk(`${RELEASES}/latest`, { redirect: 'manual' });
  const tag = res.headers.get('location')?.split('/tag/')[1];
  if (!tag) throw new Error('could not find the latest release');
  return tag;
}

async function updateManPage(base: string, sums: string, binary: string): Promise<void> {
  try {
    const page = await download(`${base}/${MAN_PAGE}`);
    if (!matchesChecksum(sums, MAN_PAGE, page)) throw new Error('checksum mismatch');
    process.stderr.write(`installed ${tildify(installManPage(manDir(binary), page))}\n`);
  } catch (e) {
    process.stderr.write(`pop: warning: manual page not installed: ${(e as Error).message}\n`);
  }
}

async function update(argv: string[]): Promise<void> {
  if (argv.length > 0) throw new UsageError('usage: pop update');
  const self = realpathSync(process.argv[1]);
  if (self.endsWith('.ts')) throw new Error('running from source; update with git instead');
  const latest = await latestTag();
  if (latest === `v${VERSION}`) {
    process.stderr.write(`pop ${VERSION} is already the latest\n`);
    return;
  }
  const base = `${RELEASES}/download/${latest}`;
  const code = await download(`${base}/pop`);
  const sums = await (await fetchOk(`${base}/checksums.txt`)).text();
  if (!matchesChecksum(sums, 'pop', code)) throw new Error('checksum mismatch; not updating');
  if (!code.subarray(0, 2).equals(Buffer.from('#!')))
    throw new Error('downloaded file is not the pop CLI');
  const tmp = `${self}.new`;
  writeFileSync(tmp, code);
  chmodSync(tmp, 0o755);
  renameSync(tmp, self);
  process.stderr.write(`updated pop ${VERSION} -> ${latest.replace(/^v/, '')}\n`);
  await updateManPage(base, sums, resolve(process.argv[1]));
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd !== undefined && SIMPLE_COMMANDS.has(cmd) && rest.some((arg) => HELP_FLAGS.has(arg))) {
    process.stdout.write(USAGE);
    return;
  }
  switch (cmd) {
    case 'send':
      return send(rest);
    case 'ask':
      return ask(rest);
    case 'logs':
      return logs(rest);
    case 'config':
      return configure(rest);
    case 'login':
      return login(rest);
    case 'logout':
      return logout(rest);
    case 'update':
      return update(rest);
    case '-v':
    case '--version':
      process.stdout.write(`${VERSION}\n`);
      return;
    case '-h':
    case '--help':
    case 'help':
      process.stdout.write(USAGE);
      return;
    case undefined:
      process.stderr.write(USAGE);
      process.exit(USAGE_EXIT);
    default:
      throw new UsageError(`unknown command '${cmd}'; try 'pop --help'`);
  }
}

main().catch((e: unknown) => {
  if (e instanceof UsageError) fail(e.message, USAGE_EXIT);
  // The server turned down what the arguments asked for, like a fifth option.
  if (e instanceof ApiError && e.status === BAD_REQUEST) fail(e.message, USAGE_EXIT);
  if (e instanceof FatalError) fail(e.message);
  if (e instanceof TimedOutError) fail(e.message, TIMED_OUT_EXIT);
  if (e instanceof KeystoreError) fail(e.message);
  const code = (e as { code?: string }).code;
  if (code?.startsWith('ERR_PARSE_ARGS')) {
    fail(`${(e as Error).message}; try 'pop --help'`, USAGE_EXIT);
  }
  fail((e as Error).message);
});
