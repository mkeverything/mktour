import { cn } from '@/lib/utils';
import { FC, PropsWithChildren, ReactNode, Ref } from 'react';

/** a part of a column, headed the way the club page heads its panels */
const Section: FC<
  PropsWithChildren<{
    title: ReactNode;
    className?: string;
    ref?: Ref<HTMLElement>;
  }>
> = ({ title, className, ref, children }) => (
  <section ref={ref} className={cn('flex min-w-0 flex-col gap-2', className)}>
    <h2 className="flex h-9 shrink-0 items-center gap-1.5 text-sm font-medium">
      {title}
    </h2>
    {children}
  </section>
);

export const SidebarBlock: FC<PropsWithChildren<{ title: ReactNode }>> = ({
  title,
  children,
}) => (
  <section className="flex flex-col gap-2.5">
    <h2 className="text-muted-foreground flex min-w-0 items-baseline gap-1.5 text-xs font-normal">
      {title}
    </h2>
    {children}
  </section>
);

export default Section;
