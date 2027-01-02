export interface RefreshSchedulerOptions {
  refresh: () => void
  isVisible: () => boolean
  minIntervalMs?: number
  now?: () => number
  setTimer?: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>
  clearTimer?: (timer: ReturnType<typeof setTimeout>) => void
}

export interface RefreshScheduler {
  signal(): void
  stop(): void
}

export function createRefreshScheduler(options: RefreshSchedulerOptions): RefreshScheduler
