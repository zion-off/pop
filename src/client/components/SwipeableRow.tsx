import { useEffect, useRef, useState, type ReactNode } from 'react';

const ACTION_WIDTH_PX = 84;
const LOCK_THRESHOLD_PX = 14;
const HORIZONTAL_RATIO = 2;
const OPEN_THRESHOLD_PX = ACTION_WIDTH_PX / 2;
const RUBBER_BAND_FACTOR = 0.25;

type DragAxis = 'none' | 'horizontal' | 'vertical';

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  startOffset: number;
  axis: DragAxis;
}

function clampSwipeOffset(raw: number): number {
  if (raw >= 0) return 0;
  if (raw >= -ACTION_WIDTH_PX) return raw;
  return -ACTION_WIDTH_PX + (raw + ACTION_WIDTH_PX) * RUBBER_BAND_FACTOR;
}

export function SwipeableRow({
  open,
  disabled,
  actionLabel = 'Delete',
  onOpenChange,
  onDelete,
  children,
}: {
  open: boolean;
  disabled: boolean;
  actionLabel?: string;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  const [offset, setOffset] = useState(open ? -ACTION_WIDTH_PX : 0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (!dragging) {
      setOffset(open ? -ACTION_WIDTH_PX : 0);
    }
  }, [dragging, open]);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startOffset: open ? -ACTION_WIDTH_PX : 0,
      axis: 'none',
    };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (drag.axis === 'none') {
      if (Math.hypot(dx, dy) < LOCK_THRESHOLD_PX) return;
      const intendsHorizontal = Math.abs(dx) > Math.abs(dy) * HORIZONTAL_RATIO && (open || dx < 0);
      if (intendsHorizontal) {
        drag.axis = 'horizontal';
        setDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
      } else {
        drag.axis = 'vertical';
        return;
      }
    }

    if (drag.axis !== 'horizontal') return;
    setOffset(clampSwipeOffset(drag.startOffset + dx));
  }

  function finishDrag(event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const wasHorizontal = drag.axis === 'horizontal';
    dragRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (!wasHorizontal) return;

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    setDragging(false);
    const shouldOpen = !cancelled && offset <= -OPEN_THRESHOLD_PX;
    setOffset(shouldOpen ? -ACTION_WIDTH_PX : 0);
    if (shouldOpen !== open) {
      onOpenChange(shouldOpen);
    }
  }

  function onClickCapture(event: React.MouseEvent<HTMLDivElement>) {
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (open) {
      event.preventDefault();
      event.stopPropagation();
      onOpenChange(false);
    }
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealed = offset < -2;

  return (
    <li className="relative overflow-hidden bg-surface">
      <div
        className={
          revealed
            ? 'absolute inset-y-0 right-0 flex w-21 items-stretch'
            : 'pointer-events-none invisible absolute inset-y-0 right-0 flex w-21 items-stretch'
        }
      >
        <button
          type="button"
          disabled={disabled}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          onClick={onDelete}
          className="flex w-full items-center justify-center bg-danger text-[15px] font-medium text-on-accent disabled:opacity-50"
        >
          {actionLabel}
        </button>
      </div>

      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
        onClickCapture={onClickCapture}
        style={{
          transform: `translate3d(${offset}px, 0, 0)`,
          transition:
            dragging || reducedMotion ? 'none' : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative touch-pan-y select-none bg-surface"
      >
        {children}
      </div>
    </li>
  );
}
