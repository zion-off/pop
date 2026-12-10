import { createInterface } from 'node:readline';
import { UsageError } from './errors.ts';

export function promptLine(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const rl = createInterface({ input: process.stdin, output: process.stderr });
    let settled = false;
    rl.on('SIGINT', () => {
      settled = true;
      rl.close();
      reject(new UsageError('interrupted'));
    });
    rl.on('close', () => {
      if (!settled) reject(new UsageError('no input'));
    });
    rl.question(prompt, (answer) => {
      settled = true;
      rl.close();
      resolve(answer.trim());
    });
  });
}

// Prompts on stderr without echoing the typed characters.
export async function promptSecret(prompt: string): Promise<string> {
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
