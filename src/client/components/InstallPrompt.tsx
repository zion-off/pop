import { DeviceMobileIcon, ExportIcon, PlusSquareIcon } from '@phosphor-icons/react';

const STEPS = [
  { icon: ExportIcon, text: 'Tap the Share button in Safari.' },
  { icon: PlusSquareIcon, text: 'Choose “Add to Home Screen”.' },
  { icon: DeviceMobileIcon, text: 'Open the app from your Home Screen.' },
] as const;

export function InstallPrompt() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-4 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
      <div className="grid gap-1.5">
        <h1 className="text-[24px] font-semibold text-ink">Add to Home Screen</h1>
        <p className="text-[15px] text-ink-secondary">
          Notifications only work when this app is opened from your Home Screen.
        </p>
      </div>

      <ol className="-mx-4 divide-y divide-hairline border-y border-hairline">
        {STEPS.map(({ icon: StepIcon, text }, index) => (
          <li key={text} className="flex items-start gap-3 px-4 py-3.5 text-[15px] text-ink">
            <span className="mt-0.5 flex shrink-0 items-center text-accent">
              <StepIcon size={18} />
            </span>
            <span>
              <span className="font-medium">{index + 1}.</span> {text}
            </span>
          </li>
        ))}
      </ol>
    </main>
  );
}
