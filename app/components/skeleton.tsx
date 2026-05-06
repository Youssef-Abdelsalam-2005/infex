'use client';

import { cn } from '@/lib/utils';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('animate-shimmer rounded-[4px]', className)}
      style={{ background: 'var(--color-sand)' }}
      {...props}
    />
  );
}

export function CardSkeleton() {
  return (
    <div
      className="rounded-[6px] border p-6 space-y-4"
      style={{ background: 'var(--color-cream)', borderColor: 'var(--color-stone)' }}
    >
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-[6px]" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <Skeleton className="h-3 w-1/4" />
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      className="rounded-[6px] border overflow-hidden"
      style={{ background: 'var(--color-cream)', borderColor: 'var(--color-stone)' }}
    >
      <div className="border-b p-4" style={{ borderColor: 'var(--color-stone)' }}>
        <Skeleton className="h-4 w-full" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 p-4 border-b last:border-0"
          style={{ borderColor: 'var(--color-stone)' }}
        >
          <Skeleton className="h-4 w-4 rounded-[2px]" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="mb-8 flex items-center justify-between">
      <div className="space-y-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-9 w-32 rounded-[4px]" />
    </div>
  );
}
