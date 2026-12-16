import type { ReactNode } from 'react';

export const SERVER_URL = 'https://pop.example.com';

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 border-t border-hairline md:scroll-mt-8 pt-8">
      <h2 className="mb-4 text-[24px] leading-tight font-bold tracking-tight text-ink">{title}</h2>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">{children}</div>
    </section>
  );
}

export function Subsection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 pt-2">
      <h3 className="text-[17px] font-semibold text-ink">{title}</h3>
      {children}
    </div>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="text-[15px] leading-relaxed text-ink-secondary">{children}</p>;
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-mono text-[13px] [overflow-wrap:anywhere] text-ink">
      {children}
    </code>
  );
}

export function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl bg-surface-subtle p-4 font-mono text-[13px] leading-relaxed text-ink">
      <code>{code}</code>
    </pre>
  );
}

export function List({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] list-disc gap-1.5 pl-5 text-[15px] leading-relaxed text-ink-secondary marker:text-ink-tertiary">
      {children}
    </ul>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return (
    <ol className="grid grid-cols-[minmax(0,1fr)] list-decimal gap-3 pl-5 text-[15px] leading-relaxed text-ink-secondary marker:text-ink-tertiary">
      {children}
    </ol>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-hairline">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead className="bg-surface-subtle text-ink">
          <tr>
            {head.map((label) => (
              <th key={label} className="px-3 py-2 font-semibold whitespace-nowrap">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline text-ink-secondary">
          {rows.map((cells, rowIndex) => (
            <tr key={rowIndex}>
              {cells.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export function Endpoint({ method, path, note }: { method: Method; path: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-md bg-accent-tint px-2 py-0.5 font-mono text-[12px] font-semibold text-accent">
        {method}
      </span>
      <code className="font-mono text-[14px] text-ink">{path}</code>
      {note !== undefined && <span className="text-[13px] text-ink-tertiary">{note}</span>}
    </div>
  );
}
