import type { MouseEvent } from 'react';
import { ArchitectureSection } from './sections/Architecture.tsx';
import { CliSection } from './sections/Cli.tsx';
import { HttpApiSection } from './sections/HttpApi.tsx';
import { LimitsSection } from './sections/Limits.tsx';
import { OverviewSection } from './sections/Overview.tsx';
import { SetupSection } from './sections/Setup.tsx';

const SECTIONS = [
  { id: 'overview', title: 'Overview', Component: OverviewSection },
  { id: 'setup', title: 'Setup', Component: SetupSection },
  { id: 'cli', title: 'CLI', Component: CliSection },
  { id: 'http', title: 'HTTP API', Component: HttpApiSection },
  { id: 'limits', title: 'Limits', Component: LimitsSection },
  { id: 'architecture', title: 'Architecture', Component: ArchitectureSection },
];

// Scrolls in place instead of navigating, so the page is never reloaded by a link.
function jumpTo(id: string) {
  return (event: MouseEvent) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView();
    window.history.replaceState(null, '', `#${id}`);
  };
}

// A public, scrolling page outside the signed-in app, so it needs no session.
export function DocumentationPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 pb-[calc(4rem+env(safe-area-inset-bottom))] md:flex-row md:gap-14 md:pt-10">
      <nav
        aria-label="Documentation sections"
        className="sticky top-0 z-10 -mx-4 flex items-center gap-5 overflow-x-auto border-b border-hairline bg-surface px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 whitespace-nowrap md:top-10 md:mx-0 md:h-fit md:w-44 md:shrink-0 md:flex-col md:items-start md:gap-2 md:overflow-visible md:border-b-0 md:px-0 md:pt-0 md:pb-0"
      >
        <a href="/" className="text-[15px] font-bold tracking-tight text-ink">
          pop
        </a>
        {SECTIONS.map(({ id, title }) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={jumpTo(id)}
            className="text-[14px] text-ink-secondary active:opacity-60"
          >
            {title}
          </a>
        ))}
      </nav>
      <main className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-10 md:max-w-3xl">
        <header className="grid gap-2">
          <h1 className="text-[34px] leading-tight font-bold tracking-tight text-ink">
            Documentation
          </h1>
          <p className="text-[16px] text-ink-secondary">
            Setup, the CLI, the HTTP API, and how it all works.
          </p>
        </header>
        {SECTIONS.map(({ id, Component }) => (
          <Component key={id} />
        ))}
      </main>
    </div>
  );
}
