import { useCallback, useRef, useState } from "react";

export const DIRECTION_LOCK_THRESHOLD_PX = 10;
const HORIZONTAL_DOMINANCE_RATIO = 1.15;

type GestureMode = "idle" | "pending" | "horizontal" | "vertical";

interface GestureState {
  mode: GestureMode;
  pointerId: number | null;
  startX: number;
  startY: number;
  captured: boolean;
}

const IDLE_GESTURE: GestureState = {
  mode: "idle",
  pointerId: null,
  startX: 0,
  startY: 0,
  captured: false,
};

interface BeforeAfterComparatorProps {
  before: string;
  after: string;
  ariaLabel: string;
  min?: number;
  max?: number;
  initialPosition?: number;
  position?: number;
  onPositionChange?: (pos: number) => void;
  className?: string;
  imageFit?: "cover" | "contain";
  beforeLabel?: string;
  afterLabel?: string;
  beforeBadgeClassName?: string;
  afterBadgeClassName?: string;
  handleSize?: "sm" | "md";
  testId?: string;
}

export default function BeforeAfterComparator({
  before,
  after,
  ariaLabel,
  min = 2,
  max = 98,
  initialPosition = 50,
  position,
  onPositionChange,
  className = "aspect-[4/3]",
  imageFit = "cover",
  beforeLabel = "Avant",
  afterLabel = "✨ Après",
  beforeBadgeClassName = "top-2 left-2 px-2 py-0.5 text-[10px] font-semibold bg-background/80 text-muted-foreground",
  afterBadgeClassName = "top-2 right-2 px-2 py-0.5 text-[10px] font-semibold bg-primary/90 text-primary-foreground",
  handleSize = "sm",
  testId,
}: BeforeAfterComparatorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<GestureState>(IDLE_GESTURE);
  const [internalPos, setInternalPos] = useState(initialPosition);
  const [dragging, setDragging] = useState(false);

  const pos = position ?? internalPos;

  const setPos = useCallback(
    (next: number) => {
      const clamped = Math.max(min, Math.min(max, next));
      if (position === undefined) setInternalPos(clamped);
      onPositionChange?.(clamped);
    },
    [min, max, position, onPositionChange],
  );

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      setPos(((clientX - rect.left) / rect.width) * 100);
    },
    [setPos],
  );

  const capturePointer = useCallback((pointerId: number) => {
    const el = containerRef.current;
    if (!el || typeof el.setPointerCapture !== "function") return false;
    try {
      el.setPointerCapture(pointerId);
      return true;
    } catch {
      return false;
    }
  }, []);

  const endGesture = useCallback(() => {
    const el = containerRef.current;
    const current = gestureRef.current;
    if (el && current.captured && current.pointerId !== null && typeof el.releasePointerCapture === "function") {
      try {
        if (!el.hasPointerCapture || el.hasPointerCapture(current.pointerId)) {
          el.releasePointerCapture(current.pointerId);
        }
      } catch {
        // Pointer already released
      }
    }
    gestureRef.current = IDLE_GESTURE;
    setDragging(false);
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest("button, a, input")) return;
      if (e.pointerType === "mouse") {
        if (e.button !== 0) return;
        const captured = capturePointer(e.pointerId);
        gestureRef.current = {
          mode: "horizontal",
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          captured,
        };
        setDragging(true);
        updateFromClientX(e.clientX);
        return;
      }
      // Touch / pen: defer capture until horizontal intent is confirmed so native vertical scroll stays unobstructed.
      gestureRef.current = {
        mode: "pending",
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        captured: false,
      };
    },
    [capturePointer, updateFromClientX],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const g = gestureRef.current;
      if (g.mode === "idle" || g.mode === "vertical" || g.pointerId !== e.pointerId) return;

      if (g.mode === "pending") {
        const absX = Math.abs(e.clientX - g.startX);
        const absY = Math.abs(e.clientY - g.startY);
        if (Math.max(absX, absY) < DIRECTION_LOCK_THRESHOLD_PX) return;

        if (absX > absY * HORIZONTAL_DOMINANCE_RATIO) {
          const captured = capturePointer(e.pointerId);
          gestureRef.current = { ...g, mode: "horizontal", captured };
          setDragging(true);
          updateFromClientX(e.clientX);
        } else {
          gestureRef.current = { ...g, mode: "vertical" };
        }
        return;
      }

      updateFromClientX(e.clientX);
    },
    [capturePointer, updateFromClientX],
  );

  const onPointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (gestureRef.current.pointerId === e.pointerId) endGesture();
    },
    [endGesture],
  );

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = e.shiftKey ? 15 : 5;
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        setPos(pos - step);
      } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        setPos(pos + step);
      } else if (e.key === "Home") {
        e.preventDefault();
        setPos(min);
      } else if (e.key === "End") {
        e.preventDefault();
        setPos(max);
      }
    },
    [max, min, pos, setPos],
  );

  const imgClass = `absolute inset-0 w-full h-full pointer-events-none ${
    imageFit === "contain" ? "object-contain" : "object-cover"
  }`;
  const roundedPos = Math.round(pos);

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      data-dragging={dragging ? "true" : "false"}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={roundedPos}
      aria-valuetext={`${roundedPos} % avant`}
      className={`relative overflow-hidden cursor-col-resize select-none touch-pan-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={endGesture}
      onKeyDown={onKeyDown}
    >
      <img src={before} alt="Avant" draggable={false} className={imgClass} />
      <div className="absolute inset-0 overflow-hidden pointer-events-none" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
        <img src={after} alt="Après" draggable={false} className={imgClass} />
      </div>
      <div className="absolute top-0 bottom-0 w-0.5 bg-white/90 shadow-lg pointer-events-none" style={{ left: `${pos}%` }}>
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white shadow-lg flex items-center justify-center ${
            handleSize === "md" ? "w-8 h-8" : "w-7 h-7"
          }`}
        >
          <div className="flex gap-0.5">
            <div className={`w-0.5 bg-muted-foreground/50 rounded-full ${handleSize === "md" ? "h-3" : "h-2.5"}`} />
            <div className={`w-0.5 bg-muted-foreground/50 rounded-full ${handleSize === "md" ? "h-3" : "h-2.5"}`} />
          </div>
        </div>
      </div>
      <div className={`absolute rounded-md backdrop-blur-sm pointer-events-none ${beforeBadgeClassName}`}>
        {beforeLabel}
      </div>
      <div className={`absolute rounded-md backdrop-blur-sm pointer-events-none ${afterBadgeClassName}`}>
        {afterLabel}
      </div>
    </div>
  );
}