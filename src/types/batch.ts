export interface BatchCapacityConfig {
    /** Maximum allowed items in queue before blocking new additions */
    maxQueueItems: number;
    /** Default operating capacity target (initial baseline capacity) */
    defaultOperatingCapacity: number;
    /** Maximum allowable worker concurrency ceiling */
    maxConcurrency: number;
    /** Maximum allowed individual file size in bytes */
    maxItemSizeBytes: number;
    /** Maximum total batch size in bytes across all items */
    maxTotalBatchSizeBytes: number;
    /** Maximum automatic retry attempts for transient errors */
    maxRetries: number;
    /** Base milliseconds for exponential backoff calculations */
    backoffBaseMs: number;
    /** Timeout threshold per individual task execution in milliseconds */
    itemTimeoutMs: number;
}

export const DEFAULT_CAPACITY_CONFIG: BatchCapacityConfig = {
    maxQueueItems: 500,
    defaultOperatingCapacity: 50,
    maxConcurrency: 8,
    maxItemSizeBytes: 20 * 1024 * 1024, // 20 MB
    maxTotalBatchSizeBytes: 500 * 1024 * 1024, // 500 MB
    maxRetries: 3,
    backoffBaseMs: 1000,
    itemTimeoutMs: 120000 // 2 minutes
};

export interface QueueItemState {
    id: string;
    status: 'pending' | 'processing' | 'success' | 'error';
    attempts: number;
    lastAttemptTime?: number;
    error?: string;
    isTransientError?: boolean;
}

export interface BatchQueueTelemetry {
    totalItems: number;
    processedItems: number;
    successItems: number;
    failedItems: number;
    retriedItems: number;
    activeWorkers: number;
    backpressureActive: boolean;
    averageItemTimeMs: number;
    estimatedTimeRemainingMs: number;
}

export interface BatchQueueOptions<T> {
    concurrency?: number | (() => number);
    capacityConfig?: Partial<BatchCapacityConfig>;
    onTaskStart?: (task: T) => void;
    onTaskSuccess?: (task: T, durationMs: number) => void;
    onTaskError?: (task: T, error: Error, attempt: number, willRetry: boolean) => void;
    onBackpressure?: (activeCount: number, pendingCount: number) => void;
    onTelemetryUpdate?: (telemetry: BatchQueueTelemetry) => void;
}
