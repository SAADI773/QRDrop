import { motion, useReducedMotion } from 'framer-motion';

interface SkeletonBlockProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonBlockProps) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden rounded-xl bg-[#E9EDF3] dark:bg-[#1C2435] ${className}`}
    >
      {!prefersReducedMotion && (
        <span className="animate-skeleton-shimmer pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/60 dark:via-white/10 to-transparent" />
      )}
    </div>
  );
}

/**
 * Geometry-matched skeleton for the ScanView incoming transfer card.
 * Prevents layout jump while /api/transfers/:code loads and morphs smoothly
 * into the real transfer card.
 */
export function TransferSkeleton() {
  return (
    <motion.div
      key="transfer-skeleton"
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      role="status"
      aria-label="Loading transfer"
      className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7"
    >
      {/* Header matching incoming file title + icon */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EEF0F4] dark:border-[#1E293B]">
        <div className="min-w-0 flex-1 space-y-2.5">
          <Skeleton className="h-3.5 w-36 rounded-md" />
          <Skeleton className="h-6 w-3/4 max-w-[260px] rounded-lg" />
        </div>
        <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
      </div>

      {/* Metadata strip matching ext · size · device · countdown */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <Skeleton className="h-4 w-12 rounded-md" />
        <Skeleton className="h-4 w-16 rounded-md" />
        <Skeleton className="h-4 w-28 rounded-md" />
        <Skeleton className="h-4 w-20 rounded-md" />
      </div>

      {/* Thumbnail / PDF preview placeholder block */}
      <div className="mt-5 space-y-2.5">
        <Skeleton className="h-44 sm:h-52 w-full rounded-2xl" />
        <div className="grid grid-cols-4 gap-2">
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
        </div>
      </div>

      {/* Action button row matching Save / Preview / Scan Another */}
      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <Skeleton className="h-[50px] flex-1 rounded-xl" />
        <Skeleton className="h-[50px] w-full sm:w-36 rounded-xl" />
        <Skeleton className="h-[50px] w-full sm:w-40 rounded-xl" />
      </div>
    </motion.div>
  );
}
