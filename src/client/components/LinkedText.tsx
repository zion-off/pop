import type { ReactNode } from 'react';
import { splitLinks } from '../lib/links.ts';

type ExternalLinkProps = { href: string; className?: string; children: ReactNode };

// Opens outside the app, so a Home Screen web app hands the page to the browser and stays put.
export function ExternalLink({ href, className = '', children }: ExternalLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`text-accent underline-offset-2 active:underline ${className}`}
    >
      {children}
    </a>
  );
}

// Plain text with every http(s) link in it made clickable.
export function LinkedText({ text }: { text: string }) {
  return splitLinks(text).map((segment, index) =>
    segment.kind === 'link' ? (
      <ExternalLink key={index} href={segment.href}>
        {segment.href}
      </ExternalLink>
    ) : (
      segment.text
    ),
  );
}
