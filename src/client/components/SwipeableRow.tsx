import { useCallback, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useReducedMotion } from '../lib/motion.ts';

const ACTION_WIDTH_PX = 84;
const LOCK_THRESHOLD_PX = 14;
const HORIZONTAL_RATIO = 2;
const OPEN_THRESHOLD_PX = ACTION_WIDTH_PX / 2;
const RUBBER_BAND_FACTOR = 0.25;
const SWIPE_TRANSITION = 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)';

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
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const contentRef = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(open ? -ACTION_WIDTH_PX : 0);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);

  const applyOffset = useCallback((value: number, dragging: boolean) => {
    const revealed = value < -2;
    const action = actionRef.current;
    if (action !== null) {
      action.style.visibility = revealed ? 'visible' : 'hidden';
      action.style.pointerEvents = revealed ? 'auto' : 'none';
    }
    const content = contentRef.current;
    if (content !== null) {
      content.style.transition = dragging || reducedMotionRef.current ? 'none' : SWIPE_TRANSITION;
      content.style.transform = `translate3d(${value}px, 0, 0)`;
    }
  }, []);

  useLayoutEffect(() => {
    if (dragRef.current?.axis === 'horizontal') return;
    const target = open ? -ACTION_WIDTH_PX : 0;
    offsetRef.current = target;
    applyOffset(target, false);
  }, [open, reducedMotion, applyOffset]);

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
        event.currentTarget.setPointerCapture(event.pointerId);
      } else {
        drag.axis = 'vertical';
        return;
      }
    }

    if (drag.axis !== 'horizontal') return;
    const next = clampSwipeOffset(drag.startOffset + dx);
    offsetRef.current = next;
    applyOffset(next, true);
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

    const shouldOpen = !cancelled && offsetRef.current <= -OPEN_THRESHOLD_PX;
    const target = shouldOpen ? -ACTION_WIDTH_PX : 0;
    offsetRef.current = target;
    applyOffset(target, false);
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

  return (
    <li className="relative overflow-hidden bg-surface">
      <div ref={actionRef} className="absolute inset-y-0 right-0 flex w-21 items-stretch">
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
        ref={contentRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
        onClickCapture={onClickCapture}
        className="relative touch-pan-y select-none bg-surface"
      >
        {children}
      </div>
    </li>
  );
}
