import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SpinnerIcon } from './icons.tsx';

const TRIGGER_DISTANCE = 64;
const HOLD_DISTANCE = 48;
const MIN_SPIN_MS = 600;
const MAX_SPIN_MS = 5000;
const RUBBER_BAND = 0.55;
const SPINNER_STEPS = 8;

// The pull turns the spinner one step at a time, a full turn by the trigger distance.
// iOS-style rubber banding: always follows the finger, with ever-growing resistance.
function rubberBand(distance: number, dimension: number): number {
  return (distance * dimension * RUBBER_BAND) / (dimension + RUBBER_BAND * distance);
}

function angleFor(distance: number): number {
  return Math.floor((distance / TRIGGER_DISTANCE) * SPINNER_STEPS) * (360 / SPINNER_STEPS);
}

type ScreenProps = {
  // Stays fixed above the scrolling list.
  header?: ReactNode;
  // Pulling down at the top of the list calls this. Omit to disable pull to refresh.
  onRefresh?: () => void;
  refreshBusy?: boolean;
  gap?: 4 | 5 | 6;
  children: ReactNode;
};

const GAP_CLASSES = { 4: 'gap-4', 5: 'gap-5', 6: 'gap-6' } as const;

// A fixed screen: the header never moves and only the list below it scrolls.
export function Screen({ header, onRefresh, refreshBusy = false, gap = 5, children }: ScreenProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [releaseAngle, setReleaseAngle] = useState(0);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  const sawBusyRef = useRef(false);
  const startedAtRef = useRef(0);

  useEffect(() => {
    const element = scrollRef.current;
    if (element === null) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;
    let decided = false;

    const setPullDistance = (value: number) => {
      pullRef.current = value;
      setPull(value);
    };

    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch === undefined || refreshingRef.current || element.scrollTop > 0) return;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
      decided = false;
    };

    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!tracking || touch === undefined) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (!decided) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        decided = true;
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || element.scrollTop > 0) {
          tracking = false;
          return;
        }
        setDragging(true);
      }
      event.preventDefault();
      setPullDistance(rubberBand(Math.max(0, dy), element.clientHeight));
    };

    const onEnd = () => {
      if (!tracking) return;
      tracking = false;
      setDragging(false);
      const refresh = onRefreshRef.current;
      if (decided && pullRef.current >= TRIGGER_DISTANCE && refresh !== undefined) {
        refreshingRef.current = true;
        sawBusyRef.current = false;
        startedAtRef.current = Date.now();
        setReleaseAngle(angleFor(pullRef.current));
        setRefreshing(true);
        setPullDistance(HOLD_DISTANCE);
        refresh();
      } else {
        setPullDistance(0);
      }
    };

    element.addEventListener('touchstart', onStart, { passive: true });
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', onEnd);
    return () => {
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  const busy = refreshBusy;
  useEffect(() => {
    if (!refreshing) return;
    if (busy) sawBusyRef.current = true;
    const finish = () => {
      refreshingRef.current = false;
      setRefreshing(false);
      pullRef.current = 0;
      setPull(0);
    };
    const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - startedAtRef.current));
    if (sawBusyRef.current && !busy) {
      const timer = setTimeout(finish, wait);
      return () => clearTimeout(timer);
    }
    const fallback = setTimeout(finish, MAX_SPIN_MS);
    return () => clearTimeout(fallback);
  }, [refreshing, busy]);

  const progress = Math.min(1, pull / TRIGGER_DISTANCE);

  return (
    <div className="fixed inset-0 flex flex-col bg-surface">
      {header !== undefined && (
        <header className="shrink-0 bg-surface pt-[env(safe-area-inset-top)]">
          <div className="mx-auto max-w-lg px-4 py-2">{header}</div>
        </header>
      )}
      <div className="relative min-h-0 flex-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center"
          style={{ opacity: refreshing ? 1 : Math.min(1, pull / 16) }}
        >
          <div
            className="mt-1 flex size-8 items-center justify-center text-ink-secondary"
            style={{
              transform: `scale(${refreshing ? 1 : 0.4 + 0.6 * progress})`,
              transition: dragging ? 'none' : 'transform 250ms cubic-bezier(0.2, 0.8, 0.2, 1)',
            }}
          >
            <SpinnerIcon
              size={22}
              progress={refreshing ? 1 : progress}
              angle={refreshing ? releaseAngle : angleFor(pull)}
              spinning={refreshing}
            />
          </div>
        </div>
        <div ref={scrollRef} className="h-full overflow-x-clip overflow-y-auto overscroll-y-none">
          <div
            style={{
              transform: pull > 0 ? `translateY(${pull}px)` : undefined,
              transition: dragging ? 'none' : 'transform 250ms cubic-bezier(0.2, 0.8, 0.2, 1)',
            }}
          >
            <main
              className={`mx-auto grid max-w-lg grid-cols-[minmax(0,1fr)] ${GAP_CLASSES[gap]} px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] ${header === undefined ? 'pt-[calc(0.5rem+env(safe-area-inset-top))]' : 'pt-4'}`}
            >
              {children}
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
