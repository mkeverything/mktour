import { cn } from '@/lib/utils';
import type { Transition } from 'framer-motion';
import * as m from 'framer-motion/m';
import { ReactNode } from 'react';

const THUMB_SPRING: Transition = {
  type: 'spring',
  bounce: 0,
  visualDuration: 0.25,
};

/** equal-width options in one pill, the chosen one under a thumb that slides to it */
const SegmentedToggle = <T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
  className?: string;
}) => {
  const activeIndex = options.findIndex((option) => option.value === value);

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'bg-muted relative grid rounded-lg p-0.5 text-xs',
        className,
      )}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0.5">
        <m.span
          initial={false}
          animate={{ x: `${activeIndex * 100}%` }}
          transition={THUMB_SPRING}
          className="bg-background block h-full rounded-md shadow-xs"
          style={{ width: `${100 / options.length}%` }}
        />
      </div>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'focus-visible:ring-ring/50 relative z-10 rounded-md px-2.5 py-1 transition-[color,transform] duration-150 outline-none after:absolute after:inset-x-0 after:-inset-y-2 focus-visible:ring-[3px] focus-visible:ring-inset active:scale-[0.97] active:transition-none motion-reduce:transition-none',
            value === option.value
              ? 'text-foreground font-medium'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="block truncate">{option.label}</span>
        </button>
      ))}
    </div>
  );
};

export default SegmentedToggle;
