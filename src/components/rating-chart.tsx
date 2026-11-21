'use client';

import {
  findPeak,
  getEstablishedRuns,
  getIndexAt,
  getLineY,
  getMonthTicks,
  getNearestIndex,
  getRatingDomain,
  getRatingPath,
  getRatingTicks,
  scaleLinear,
  type RatingPoint,
} from '@/lib/rating-chart';
import { cn } from '@/lib/utils';
import { useReducedMotion, useSpring, useTransform } from 'framer-motion';
import * as m from 'framer-motion/m';
import { useFormatter, useTranslations } from 'next-intl';
import {
  FC,
  KeyboardEvent,
  PointerEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

// room around the plot for the peak label, the rating labels and the month labels
const GUTTER = { top: 18, right: 38, bottom: 22 };
const DAY_MS = 24 * 60 * 60 * 1000;
// a touch scrubs once it moves sideways or rests this long, so a vertical swipe still scrolls the page
const TOUCH_HOLD_MS = 120;
const TOUCH_SLOP_PX = 6;
const CURSOR_SPRING = { bounce: 0, visualDuration: 0.22 };
const DOMAIN_SPRING = { bounce: 0, visualDuration: 0.4, restDelta: 0.0005 };

type Size = { width: number; height: number };

/**
 * a player's rating over time as a linear polyline that holds the final rating
 * horizontally until today
 */
const RatingChart: FC<{
  points: RatingPoint[];
  /** how far back from today to show, in milliseconds; the whole history when omitted */
  period?: number;
  /** index of the highlighted point, owned by the parent so it can show the readout */
  activeIndex: number | null;
  onActiveIndexChange: (_index: number | null) => void;
  label: string;
  className?: string;
}> = ({
  points,
  period,
  activeIndex,
  onActiveIndexChange,
  label,
  className,
}) => {
  const format = useFormatter();
  const containerRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    timer: number;
    isScrubbing: boolean;
  } | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [now] = useState(() => Date.now());

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const firstTime = points[0].publishedAt.getTime();
  const startTarget = Math.max(period ? now - period : firstTime, firstTime);
  const end = Math.max(now, startTarget + DAY_MS);
  const maxIndex = points.length - 1;
  // one navigable range shared by scrubbing, keyboard arrows, aria and the plot cursor
  const firstInWindow = period
    ? points.findIndex((point) => point.publishedAt.getTime() >= startTarget)
    : 0;
  const minIndex = firstInWindow === -1 ? maxIndex : firstInWindow;
  const clampIndex = (index: number) =>
    Math.min(Math.max(index, minIndex), maxIndex);
  const [minTarget, maxTarget] = getRatingDomain(
    points.slice(getIndexAt(points, startTarget)).map(({ rating }) => rating),
  );
  const [start, ratingMin, ratingMax] = useEased(
    firstTime,
    end - firstTime,
    startTarget,
    minTarget,
    maxTarget,
  );

  const plotWidth = Math.max(0, (size?.width ?? 0) - GUTTER.right);
  const activePoint = activeIndex === null ? null : points[activeIndex];

  const scrubTo = (clientX: number) => {
    const container = containerRef.current;
    if (!container || !plotWidth) return;
    const x = Math.min(
      Math.max(clientX - container.getBoundingClientRect().left, 0),
      plotWidth,
    );
    onActiveIndexChange(
      clampIndex(
        getNearestIndex(points, start + (x / plotWidth) * (end - start)),
      ),
    );
  };
  const commitTouchScrub = (pointerId: number, clientX: number) => {
    const touch = touchRef.current;
    if (!touch || touch.isScrubbing) return;
    touch.isScrubbing = true;
    window.clearTimeout(touch.timer);
    try {
      containerRef.current?.setPointerCapture(pointerId);
    } catch {
      // pointer may already be released
    }
    scrubTo(clientX);
  };
  const release = () => {
    window.clearTimeout(touchRef.current?.timer);
    touchRef.current = null;
    onActiveIndexChange(null);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') return scrubTo(event.clientX);
    const { pointerId, clientX, clientY } = event;
    touchRef.current = {
      pointerId,
      startX: clientX,
      startY: clientY,
      isScrubbing: false,
      timer: window.setTimeout(
        () => commitTouchScrub(pointerId, clientX),
        TOUCH_HOLD_MS,
      ),
    };
  };
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const touch = touchRef.current;
    if (event.pointerType !== 'mouse') {
      if (!touch) return;
      if (!touch.isScrubbing) {
        const dx = Math.abs(event.clientX - touch.startX);
        const dy = Math.abs(event.clientY - touch.startY);
        if (dy >= TOUCH_SLOP_PX && dy >= dx) {
          window.clearTimeout(touch.timer);
          touchRef.current = null;
          return;
        }
        if (dx < TOUCH_SLOP_PX) return;
        commitTouchScrub(touch.pointerId, event.clientX);
        return;
      }
    }
    scrubTo(event.clientX);
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = {
      ArrowLeft: activeIndex === null ? maxIndex : clampIndex(activeIndex - 1),
      ArrowRight: activeIndex === null ? maxIndex : clampIndex(activeIndex + 1),
      Home: minIndex,
      End: maxIndex,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onActiveIndexChange(next);
  };

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={minIndex}
      aria-valuemax={maxIndex}
      aria-valuenow={activeIndex ?? maxIndex}
      aria-valuetext={`${format.dateTime(
        (activePoint ?? points[maxIndex]).publishedAt,
        { dateStyle: 'medium' },
      )}: ${(activePoint ?? points[maxIndex]).rating}`}
      className={cn(
        'focus-visible:ring-ring/50 focus-visible:ring-offset-background relative touch-pan-y rounded-md outline-none select-none focus-visible:ring-[3px] focus-visible:ring-offset-2',
        className,
      )}
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => event.pointerType !== 'mouse' && release()}
      onPointerLeave={(event) => event.pointerType === 'mouse' && release()}
      onPointerCancel={release}
      onKeyDown={handleKeyDown}
      onBlur={release}
    >
      {size && plotWidth > 0 && (
        <Plot
          points={points}
          size={size}
          time={[start, end]}
          rating={[ratingMin, ratingMax]}
          minIndex={minIndex}
          activeIndex={activeIndex}
        />
      )}
    </div>
  );
};

const Plot: FC<{
  points: RatingPoint[];
  size: Size;
  time: readonly [number, number];
  rating: readonly [number, number];
  minIndex: number;
  activeIndex: number | null;
}> = ({ points, size, time, rating, minIndex, activeIndex }) => {
  const format = useFormatter();
  const clipId = useId();
  const width = size.width - GUTTER.right;
  const height = size.height - GUTTER.top - GUTTER.bottom;
  const x = scaleLinear(time, [0, width]);
  const y = scaleLinear(rating, [height, 0]);

  const coords = points.map((point) => ({
    x: x(point.publishedAt.getTime()),
    y: y(point.rating),
  }));
  const line = getRatingPath(coords, width);
  const establishedRuns = getEstablishedRuns(points);
  const peakPoint = findPeak(points);
  const peakIndex = peakPoint ? points.indexOf(peakPoint) : -1;
  const peak = peakIndex >= minIndex ? coords[peakIndex] : null;
  const lastCoord = coords[coords.length - 1];
  const isActiveInView = activeIndex !== null && activeIndex >= minIndex;
  const active = isActiveInView ? coords[activeIndex] : null;
  const targetX = active ? Math.max(0, active.x) : null;
  const cursorX = useCursorX(targetX);
  const cursorY = useTransform(cursorX, (value) =>
    active && Math.abs(value - Math.max(0, active.x)) < 0.5
      ? active.y
      : getLineY(coords, value),
  );

  return (
    <svg
      width={size.width}
      height={size.height}
      className="text-2xs block overflow-visible tabular-nums"
      aria-hidden
    >
      <defs>
        <clipPath id={clipId}>
          <rect y={-GUTTER.top} width={width} height={height + GUTTER.top} />
        </clipPath>
        <clipPath id={`${clipId}-established`}>
          {establishedRuns.map(([first, last]) => {
            const x0 = coords[first].x;
            const x1 = coords[last + 1]?.x ?? width;
            return (
              <rect
                key={first}
                x={x0}
                y={-GUTTER.top}
                width={Math.max(0, x1 - x0)}
                height={height + GUTTER.top + GUTTER.bottom}
              />
            );
          })}
        </clipPath>
        <clipPath id={`${clipId}-past`}>
          {targetX === null ? (
            <rect y={-GUTTER.top} width={width} height={height + GUTTER.top} />
          ) : (
            <m.rect
              y={-GUTTER.top}
              width={cursorX}
              height={height + GUTTER.top}
            />
          )}
        </clipPath>
        <linearGradient id={`${clipId}-fade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.07" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g transform={`translate(0,${GUTTER.top})`}>
        {getRatingTicks(rating, Math.max(3, Math.floor(height / 44))).map(
          (tick) => (
            <g key={tick} transform={`translate(0,${y(tick)})`}>
              <line x2={width} className="stroke-border/60" />
              <text
                x={width + 8}
                dominantBaseline="central"
                className="fill-muted-foreground"
              >
                {tick}
              </text>
            </g>
          ),
        )}
        {getMonthTicks(time, Math.max(3, Math.floor(width / 64))).map(
          (month) => (
            <text
              key={month.getTime()}
              x={x(month.getTime())}
              y={height + 16}
              className="fill-muted-foreground lowercase"
            >
              {month.getMonth() === 0
                ? format.dateTime(month, { year: 'numeric' })
                : format.dateTime(month, { month: 'short' })}
            </text>
          ),
        )}
        <g clipPath={`url(#${clipId})`}>
          {/* what came after the cursor steps back, so the eye stays on the picked moment */}
          <g
            className={cn(
              'transition-opacity duration-150 motion-reduce:transition-none',
              targetX !== null && 'opacity-30',
            )}
          >
            <ChartLine
              line={line}
              establishedClipId={`${clipId}-established`}
            />
          </g>
          <g clipPath={`url(#${clipId}-past)`}>
            <path
              d={`${line}V${height}H${coords[0].x}Z`}
              fill={`url(#${clipId}-fade)`}
            />
            <ChartLine
              line={line}
              establishedClipId={`${clipId}-established`}
            />
          </g>
          {peak && peakPoint && (
            <PeakMarker
              coord={peak}
              rating={peakPoint.rating}
              width={width}
              isDimmed={targetX !== null}
            />
          )}
        </g>
        {targetX !== null ? (
          <m.g style={{ x: cursorX }}>
            <line y1={0} y2={height} className="stroke-foreground/40" />
            <m.circle
              cy={cursorY}
              r={4}
              className="fill-foreground stroke-background stroke-2"
            />
          </m.g>
        ) : (
          <circle
            cx={width}
            cy={lastCoord.y}
            r={3.5}
            className="fill-foreground stroke-background stroke-2"
          />
        )}
      </g>
    </svg>
  );
};

const PeakMarker: FC<{
  coord: { x: number; y: number };
  rating: number;
  width: number;
  isDimmed: boolean;
}> = ({ coord, rating, width, isDimmed }) => {
  const t = useTranslations('Player.Rating');
  return (
    <g
      transform={`translate(${coord.x},${coord.y})`}
      className={cn(
        'transition-opacity duration-150 motion-reduce:transition-none',
        isDimmed && 'opacity-25',
      )}
    >
      <circle
        r={2.5}
        className="fill-background stroke-foreground stroke-[1.5]"
      />
      <text
        y={-8}
        textAnchor={
          coord.x < 48 ? 'start' : coord.x > width - 48 ? 'end' : 'middle'
        }
        className="fill-muted-foreground"
      >
        {t('peak', { rating })}
      </text>
    </g>
  );
};

// the whole line is drawn faint and dashed, and its established stretches solid on top
const ChartLine: FC<{ line: string; establishedClipId: string }> = ({
  line,
  establishedClipId,
}) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={line} strokeDasharray="1 3" className="stroke-muted-foreground" />
    <path
      d={line}
      strokeWidth={1.5}
      clipPath={`url(#${establishedClipId})`}
      className="stroke-foreground"
    />
  </g>
);

/** glides the cursor between selected points, appearing immediately on first entry */
function useCursorX(target: number | null) {
  const shouldReduceMotion = useReducedMotion();
  const x = useSpring(target ?? 0, CURSOR_SPRING);
  const isShownRef = useRef(false);

  useLayoutEffect(() => {
    if (target === null) {
      isShownRef.current = false;
      return;
    }
    if (shouldReduceMotion || !isShownRef.current) {
      x.jump(target);
    } else {
      x.set(target);
    }
    isShownRef.current = true;
  }, [target, shouldReduceMotion, x]);

  return x;
}

/** springs the drawn domain towards a new one, settling on exact target values */
function useEased(
  origin: number,
  span: number,
  start: number,
  min: number,
  max: number,
) {
  const shouldReduceMotion = useReducedMotion();
  const safeSpan = Math.max(1, span);
  const startRatio = (start - origin) / safeSpan;
  const startSpring = useSpring(startRatio, DOMAIN_SPRING);
  const minSpring = useSpring(min, DOMAIN_SPRING);
  const maxSpring = useSpring(max, DOMAIN_SPRING);
  const [values, setValues] = useState([start, min, max]);

  useEffect(() => {
    if (shouldReduceMotion) {
      startSpring.jump(startRatio);
      minSpring.jump(min);
      maxSpring.jump(max);
      return;
    }
    startSpring.set(startRatio);
    minSpring.set(min);
    maxSpring.set(max);
  }, [
    startRatio,
    min,
    max,
    shouldReduceMotion,
    startSpring,
    minSpring,
    maxSpring,
  ]);

  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const isSettled =
          !startSpring.isAnimating() &&
          !minSpring.isAnimating() &&
          !maxSpring.isAnimating();
        setValues(
          isSettled
            ? [start, min, max]
            : [
                origin + startSpring.get() * safeSpan,
                minSpring.get(),
                maxSpring.get(),
              ],
        );
      });
    };
    const unsubStart = startSpring.on('change', schedule);
    const unsubMin = minSpring.on('change', schedule);
    const unsubMax = maxSpring.on('change', schedule);
    const unsubStartDone = startSpring.on('animationComplete', schedule);
    const unsubMinDone = minSpring.on('animationComplete', schedule);
    const unsubMaxDone = maxSpring.on('animationComplete', schedule);
    return () => {
      cancelAnimationFrame(frame);
      unsubStart();
      unsubMin();
      unsubMax();
      unsubStartDone();
      unsubMinDone();
      unsubMaxDone();
    };
  }, [origin, safeSpan, start, min, max, startSpring, minSpring, maxSpring]);

  return shouldReduceMotion ? [start, min, max] : values;
}

export default RatingChart;
