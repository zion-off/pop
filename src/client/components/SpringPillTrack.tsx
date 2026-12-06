import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface PillOption<T extends string> {
  value: T;
  label: string;
}

interface ItemMetrics<T extends string> {
  value: T;
  left: number;
  width: number;
}

interface SpringState {
  value: number;
  velocity: number;
  target: number;
}

type TrackVariant = 'floating' | 'segmented';
type TrackSize = 'sm' | 'base';

const STIFFNESS = 420;
const DAMPING = 30;
const PX_EPSILON = 0.05;
const SCALE_EPSILON = 0.001;
const DRAG_THRESHOLD_PX = 4;
const RUBBER_BAND_FACTOR = 0.18;
const MAX_RUBBER_BAND_PX = 14;

const DOCK_CLASSES: Record<TrackVariant, string> = {
  floating:
    'touch-none select-none rounded-full bg-surface-subtle/85 p-1 shadow-lg ring-1 ring-hairline backdrop-blur-xl',
  segmented:
    'inline-block touch-none select-none rounded-lg bg-surface-subtle p-0.5 ring-1 ring-hairline',
};

const PILL_CLASSES: Record<TrackVariant, string> = {
  floating: 'rounded-full bg-surface-elevated shadow-sm ring-1 ring-hairline',
  segmented: 'rounded-md bg-surface-elevated shadow-xs',
};

const BUTTON_SHAPE_CLASSES: Record<TrackVariant, string> = {
  floating: 'rounded-full px-4 py-2 text-[14px]',
  segmented: 'rounded-md',
};

const SEGMENTED_SIZE_CLASSES: Record<TrackSize, string> = {
  sm: 'px-2.5 py-1 text-[13px]',
  base: 'px-3 py-1.5 text-[14px]',
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function rubberBand(delta: number): number {
  return clamp(delta * RUBBER_BAND_FACTOR, -MAX_RUBBER_BAND_PX, MAX_RUBBER_BAND_PX);
}

function stepSpring(spring: SpringState, dt: number, epsilon: number): boolean {
  const displacement = spring.value - spring.target;
  const force = -STIFFNESS * displacement - DAMPING * spring.velocity;
  spring.velocity += force * dt;
  spring.value += spring.velocity * dt;

  if (Math.abs(spring.value - spring.target) < epsilon && Math.abs(spring.velocity) < epsilon) {
    spring.value = spring.target;
    spring.velocity = 0;
    return false;
  }
  return true;
}

function findItemAtX<T extends string>(
  items: ItemMetrics<T>[],
  x: number,
): ItemMetrics<T> | undefined {
  let closest: ItemMetrics<T> | undefined;
  let best = Number.POSITIVE_INFINITY;
  for (const item of items) {
    const distance = Math.abs(x - (item.left + item.width / 2));
    if (distance < best) {
      best = distance;
      closest = item;
    }
  }
  return closest;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function SpringPillTrack<T extends string>({
  options,
  value,
  onChange,
  variant,
  size = 'base',
  ariaLabel,
}: {
  options: readonly PillOption<T>[];
  value: T;
  onChange: (next: T) => void;
  variant: TrackVariant;
  size?: TrackSize;
  ariaLabel?: string;
}) {
  const dockRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const metricsRef = useRef<ItemMetrics<T>[]>([]);

  const springsRef = useRef<{
    x: SpringState;
    width: SpringState;
    scale: SpringState;
    dockX: SpringState;
  }>({
    x: { value: 0, velocity: 0, target: 0 },
    width: { value: 0, velocity: 0, target: 0 },
    scale: { value: 1, velocity: 0, target: 1 },
    dockX: { value: 0, velocity: 0, target: 0 },
  });

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    scrubbing: boolean;
    activeValue: T;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [scrubValue, setScrubValue] = useState<T | null>(null);

  const valueRef = useRef<T>(value);
  valueRef.current = value;

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const applyDOM = useCallback(() => {
    const { x, width, scale, dockX } = springsRef.current;
    const pill = pillRef.current;
    if (pill !== null) {
      pill.style.width = `${width.value}px`;
      pill.style.transform = `translate3d(${x.value}px, 0, 0) scale(${scale.value})`;
    }
    const dock = dockRef.current;
    if (dock !== null) {
      dock.style.transform = `translate3d(${dockX.value}px, 0, 0)`;
    }
  }, []);

  const ensureAnimating = useCallback(() => {
    if (prefersReducedMotion()) {
      const springs = springsRef.current;
      springs.x.value = springs.x.target;
      springs.x.velocity = 0;
      springs.width.value = springs.width.target;
      springs.width.velocity = 0;
      springs.scale.value = springs.scale.target;
      springs.scale.velocity = 0;
      springs.dockX.value = springs.dockX.target;
      springs.dockX.velocity = 0;
      applyDOM();
      return;
    }

    if (rafRef.current !== null) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.032);
      lastFrameRef.current = now;

      const springs = springsRef.current;
      const movingX = stepSpring(springs.x, dt, PX_EPSILON);
      const movingWidth = stepSpring(springs.width, dt, PX_EPSILON);
      const movingScale = stepSpring(springs.scale, dt, SCALE_EPSILON);
      const movingDock = stepSpring(springs.dockX, dt, PX_EPSILON);

      applyDOM();

      if (movingX || movingWidth || movingScale || movingDock) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [applyDOM]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const measureItems = useCallback((): ItemMetrics<T>[] => {
    const track = trackRef.current;
    if (track === null) return [];
    const trackRect = track.getBoundingClientRect();
    const measured: ItemMetrics<T>[] = [];
    for (const option of optionsRef.current) {
      const button = buttonRefs.current.get(option.value);
      if (button === undefined) continue;
      const rect = button.getBoundingClientRect();
      measured.push({
        value: option.value,
        left: rect.left - trackRect.left,
        width: rect.width,
      });
    }
    metricsRef.current = measured;
    return measured;
  }, []);

  const syncToValue = useCallback(
    (targetValue: T, immediate: boolean) => {
      const items = measureItems();
      const target = items.find((item) => item.value === targetValue);
      if (target === undefined) return;

      const springs = springsRef.current;
      springs.x.target = target.left;
      springs.width.target = target.width;

      if (immediate) {
        springs.x.value = target.left;
        springs.x.velocity = 0;
        springs.width.value = target.width;
        springs.width.velocity = 0;
        applyDOM();
      } else {
        ensureAnimating();
      }
      setReady(true);
    },
    [applyDOM, ensureAnimating, measureItems],
  );

  useLayoutEffect(() => {
    syncToValue(value, !ready);
  }, [ready, value, syncToValue]);

  useEffect(() => {
    const track = trackRef.current;
    if (track === null) return;
    let lastWidth = track.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (track.offsetWidth === lastWidth) return;
      lastWidth = track.offsetWidth;
      if (!dragRef.current?.scrubbing) {
        syncToValue(valueRef.current, true);
      }
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, [syncToValue]);

  const displayedValue = scrubValue ?? value;
  const allowDockRubberBand = variant === 'floating';

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const track = trackRef.current;
    if (track === null) return;

    const items = measureItems();
    const localX = event.clientX - track.getBoundingClientRect().left;
    const hit = findItemAtX(items, localX);
    if (hit === undefined) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      scrubbing: false,
      activeValue: hit.value,
    };
    springsRef.current.scale.target = 1.04;
    ensureAnimating();
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (drag === null || drag.pointerId !== event.pointerId || track === null) return;

    const items = metricsRef.current;
    const first = items[0];
    const last = items[items.length - 1];
    if (first === undefined || last === undefined) return;

    if (!drag.scrubbing && Math.abs(event.clientX - drag.startX) >= DRAG_THRESHOLD_PX) {
      drag.scrubbing = true;
      springsRef.current.scale.target = 1.06;
    }

    if (!drag.scrubbing) return;

    const localX = event.clientX - track.getBoundingClientRect().left;
    const hovered = findItemAtX(items, localX);
    if (hovered === undefined) return;

    const minLeft = first.left;
    const maxLeft = last.left + last.width - hovered.width;
    const centeredLeft = localX - hovered.width / 2;
    const clampedLeft = clamp(centeredLeft, minLeft, maxLeft);

    const springs = springsRef.current;
    springs.x.target = clampedLeft;
    springs.width.target = hovered.width;
    if (allowDockRubberBand) {
      springs.dockX.target =
        centeredLeft < minLeft
          ? rubberBand(centeredLeft - minLeft)
          : centeredLeft > maxLeft
            ? rubberBand(centeredLeft - maxLeft)
            : 0;
    }
    ensureAnimating();

    if (drag.activeValue !== hovered.value) {
      drag.activeValue = hovered.value;
      setScrubValue(hovered.value);
    }
  }

  function finishGesture(event: React.PointerEvent<HTMLDivElement>, commit: boolean) {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const nextValue = commit ? drag.activeValue : value;
    dragRef.current = null;
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    setScrubValue(null);
    springsRef.current.scale.target = 1;
    springsRef.current.dockX.target = 0;

    if (commit && nextValue !== value) {
      onChange(nextValue);
    } else {
      syncToValue(value, false);
    }
    ensureAnimating();
  }

  const buttonBaseClass =
    variant === 'segmented'
      ? `${BUTTON_SHAPE_CLASSES.segmented} ${SEGMENTED_SIZE_CLASSES[size]}`
      : BUTTON_SHAPE_CLASSES.floating;

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (variant !== 'segmented' || options.length === 0) return;
    const currentIndex = options.findIndex((option) => option.value === value);
    if (currentIndex === -1) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % options.length;
    else if (event.key === 'ArrowLeft')
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = options.length - 1;

    if (nextIndex === null) return;
    const nextOption = options[nextIndex];
    if (nextOption === undefined) return;
    event.preventDefault();
    onChange(nextOption.value);
    buttonRefs.current.get(nextOption.value)?.focus();
  }

  return (
    <div
      ref={dockRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finishGesture(event, true)}
      onPointerCancel={(event) => finishGesture(event, false)}
      onKeyDown={onKeyDown}
      className={DOCK_CLASSES[variant]}
    >
      <div
        ref={trackRef}
        role={variant === 'segmented' ? 'tablist' : undefined}
        aria-label={variant === 'segmented' ? ariaLabel : undefined}
        className="relative flex items-center gap-0.5"
      >
        <span
          ref={pillRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 ${PILL_CLASSES[variant]} ${
            ready ? '' : 'invisible'
          }`}
        />
        {options.map((option) => {
          const active = displayedValue === option.value;
          return (
            <button
              key={option.value}
              ref={(node) => {
                if (node !== null) {
                  buttonRefs.current.set(option.value, node);
                } else {
                  buttonRefs.current.delete(option.value);
                }
              }}
              type="button"
              role={variant === 'segmented' ? 'tab' : undefined}
              tabIndex={variant === 'segmented' ? (value === option.value ? 0 : -1) : undefined}
              aria-selected={variant === 'segmented' ? value === option.value : undefined}
              aria-current={variant === 'floating' && value === option.value ? 'page' : undefined}
              onClick={() => {
                if (suppressClickRef.current) return;
                onChange(option.value);
              }}
              className={`relative font-medium whitespace-nowrap ${buttonBaseClass} ${
                active ? 'text-ink' : 'text-ink-secondary'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
