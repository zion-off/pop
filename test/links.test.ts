import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { splitLinks, type TextSegment } from '../src/client/lib/links.ts';

const text = (value: string): TextSegment => ({ kind: 'text', text: value });
const link = (href: string): TextSegment => ({ kind: 'link', href });

describe('splitLinks', () => {
  it('returns plain text as one segment', () => {
    assert.deepEqual(splitLinks('build finished'), [text('build finished')]);
  });

  it('returns nothing for empty text', () => {
    assert.deepEqual(splitLinks(''), []);
  });

  it('finds links among text, keeping their order', () => {
    assert.deepEqual(splitLinks('PR https://gh.io/1 and run http://ci.local/2 failed'), [
      text('PR '),
      link('https://gh.io/1'),
      text(' and run '),
      link('http://ci.local/2'),
      text(' failed'),
    ]);
  });

  it('leaves sentence punctuation out of a link', () => {
    assert.deepEqual(splitLinks('See https://example.com/a.'), [
      text('See '),
      link('https://example.com/a'),
      text('.'),
    ]);
  });

  it('drops a closing bracket the link did not open', () => {
    assert.deepEqual(splitLinks('(logs: https://ci.example/run/9).'), [
      text('(logs: '),
      link('https://ci.example/run/9'),
      text(').'),
    ]);
  });

  it('keeps brackets that are part of the link', () => {
    assert.deepEqual(splitLinks('https://en.wikipedia.org/wiki/Pop_(music)'), [
      link('https://en.wikipedia.org/wiki/Pop_(music)'),
    ]);
  });

  it('keeps an apostrophe inside a link and drops one that closes a quote', () => {
    assert.deepEqual(splitLinks("see https://en.wikipedia.org/wiki/The_Hitchhiker's_Guide"), [
      text('see '),
      link("https://en.wikipedia.org/wiki/The_Hitchhiker's_Guide"),
    ]);
    assert.deepEqual(splitLinks("'https://a.example/x'"), [
      text("'"),
      link('https://a.example/x'),
      text("'"),
    ]);
  });

  it('keeps a query string and fragment', () => {
    assert.deepEqual(splitLinks('https://a.example/p?x=1&y=2#top'), [
      link('https://a.example/p?x=1&y=2#top'),
    ]);
  });

  it('ignores other schemes and a scheme inside a word', () => {
    const input = 'javascript:alert(1) ftp://a.example xhttps://a.example';
    assert.deepEqual(splitLinks(input), [text(input)]);
  });

  it('keeps text intact when a match is not a URL', () => {
    assert.deepEqual(splitLinks('broken https://. here'), [text('broken https://. here')]);
  });
});
