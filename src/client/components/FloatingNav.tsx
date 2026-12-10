import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { ROUTE_LABELS, ROUTES, navigateToRoute, type Route } from '../hooks.ts';

const NAV_OPTIONS = ROUTES.map((value) => ({
  value,
  label: ROUTE_LABELS[value],
}));

export function FloatingNav({ route }: { route: Route }) {
  return (
    <nav
      aria-label="Main"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-20 -translate-x-1/2"
    >
      <GlassTabs
        aria-label="Sections"
        options={NAV_OPTIONS}
        value={route}
        onValueChange={navigateToRoute}
        size="lg"
        className="bg-surface-subtle/90!"
      />
    </nav>
  );
}
