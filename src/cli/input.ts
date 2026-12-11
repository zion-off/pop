import { joinMessage } from './args.ts';
import { UsageError } from './errors.ts';

export async function readStdin(): Promise<string> {
  let data = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) data += chunk;
  return data;
}

// The message in the words given, or on standard input when there are none or just "-".
export async function readMessage(words: string[]): Promise<string> {
  const fromStdin = words.length === 0 || (words.length === 1 && words[0] === '-');
  if (fromStdin && process.stdin.isTTY) {
    throw new UsageError('no message given (pass it as an argument or on standard input)');
  }
  const message = (fromStdin ? await readStdin() : joinMessage(words)).trim();
  if (!message) throw new UsageError('message is empty');
  return message;
}
