export type TextSegment = { kind: 'text'; text: string } | { kind: 'link'; href: string };

// An apostrophe can sit inside a URL (…/The_Hitchhiker's_Guide), so only a trailing one is trimmed.
const URL_PATTERN = /\bhttps?:\/\/[^\s<>"`]+/gi;
// Punctuation that ends a sentence or markdown emphasis rather than a URL, as in
// "see https://example.com." or "_https://example.com_". The same set GitHub trims.
const TRAILING_PUNCTUATION = /[.,;:!?*_~']+$/;
const OPENER_OF = new Map([
  [')', '('],
  [']', '['],
  ['}', '{'],
]);

function count(text: string, character: string): number {
  return text.split(character).length - 1;
}

// A closing bracket belongs to the URL only when the URL opened one, so "(https://a.b/c)" loses
// its ")" while "https://en.wikipedia.org/wiki/Pop_(music)" keeps it.
function endsWithUnmatchedCloser(url: string): boolean {
  const last = url.at(-1) ?? '';
  const opener = OPENER_OF.get(last);
  return opener !== undefined && count(url, last) > count(url, opener);
}

// Not URL.canParse, which Safari only has from 17, while Home Screen web push works from 16.4.
function isUrl(text: string): boolean {
  try {
    new URL(text);
    return true;
  } catch {
    return false;
  }
}

function trimTrailing(candidate: string): string {
  let url = candidate.replace(TRAILING_PUNCTUATION, '');
  while (endsWithUnmatchedCloser(url)) url = url.slice(0, -1).replace(TRAILING_PUNCTUATION, '');
  return url;
}

// Splits text into plain runs and the http(s) links inside it, in order. Joining every segment's
// text (a link's text is its href) gives back the input.
export function splitLinks(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const href = trimTrailing(match[0]);
    if (!isUrl(href)) continue;
    if (match.index > cursor) {
      segments.push({ kind: 'text', text: text.slice(cursor, match.index) });
    }
    segments.push({ kind: 'link', href });
    cursor = match.index + href.length;
  }
  if (cursor < text.length) segments.push({ kind: 'text', text: text.slice(cursor) });
  return segments;
}
