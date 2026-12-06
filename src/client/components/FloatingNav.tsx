import { ROUTE_LABELS, ROUTES, navigateToRoute, type Route } from '../hooks.ts';
import { SpringPillTrack } from './SpringPillTrack.tsx';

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
      <SpringPillTrack
        options={NAV_OPTIONS}
        value={route}
        onChange={navigateToRoute}
        variant="floating"
      />
    </nav>
  );
}
