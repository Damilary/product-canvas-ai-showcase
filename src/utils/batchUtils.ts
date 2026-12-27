import {
    BatchCapacityConfig,
    DEFAULT_CAPACITY_CONFIG,
    BatchQueueOptions,
    BatchQueueTelemetry
} from '../types/batch';

export { DEFAULT_CAPACITY_CONFIG };
export type { BatchCapacityConfig, BatchQueueOptions, BatchQueueTelemetry };

export interface BatchAdmission<TExisting, TIncoming = TExisting> {
    items: Array<TExisting | TIncoming>;
    accepted: TIncoming[];
    rejected: TIncoming[];
}

/** Adds as many incoming items as fit while preserving every existing item. */
export const admitBatchItems = <TExisting, TIncoming>(
    existingItems: TExisting[],
    incomingItems: TIncoming[],
    maxItems: number
): BatchAdmission<TExisting, TIncoming> => {
    const capacity = Number.isFinite(maxItems) ? Math.max(0, Math.floor(maxItems)) : 0;
    const availableSlots = Math.max(0, capacity - existingItems.length);
    const accepted = incomingItems.slice(0, availableSlots);

    return {
        items: [...existingItems, ...accepted],
        accepted,
        rejected: incomingItems.slice(accepted.length)
    };
};

/** Only failed items are retryable; pending items are run for the first time. */
export const isBatchTaskRetryable = (status: string): boolean => status === 'error';

/** Propagates a task failure into runBatchQueue so its retry and failure policy applies. */
export const throwIfBatchTaskFailed = (succeeded: boolean, error?: unknown): void => {
    if (succeeded) return;
    throw error ?? new Error('Batch task failed.');
};

// Approximate token costs based on Gemini vision capabilities
const TOKEN_COSTS = {
    standard: {
        imageInput: 258, // Flash is optimized
        baseOverhead: 10
    },
    pro: {
        imageInput: 1024, // Pro analyzes deeper details
        baseOverhead: 20
    }
};

/**
 * Estimates the input token usage for a batch.
 */
export const estimateBatchCost = (
    numImages: number,
    prompt: string,
    tier: 'standard' | 'pro'
): number => {
    if (numImages === 0) return 0;

    const costs = TOKEN_COSTS[tier];

    // 1 token ~= 4 characters for English text
    const promptTokens = Math.ceil(prompt.length / 4);

    const perImageCost = costs.imageInput + promptTokens + costs.baseOverhead;

    return numImages * perImageCost;
};

/**
 * Helper to determine if an error is transient and eligible for retry with backoff.
 */
export const isTransientError = (err: any): boolean => {
    if (!err) return false;
    const msg = typeof err === 'string' ? err : err.message || '';
    const status = err.status || err.statusCode;

    if (status === 429 || status === 503 || status === 504 || status === 502) {
        return true;
    }

    const lowerMsg = msg.toLowerCase();
    return (
        lowerMsg.includes('429') ||
        lowerMsg.includes('rate limit') ||
        lowerMsg.includes('resource exhausted') ||
        lowerMsg.includes('quota') ||
        lowerMsg.includes('timeout') ||
        lowerMsg.includes('network error') ||
        lowerMsg.includes('econnreset') ||
        lowerMsg.includes('temporarily unavailable')
    );
};

/**
 * Interface for the task processor function
 */
export type TaskProcessor<T> = (task: T, index: number, signal?: AbortSignal) => Promise<void>;

/**
 * Calculates exponential backoff delay with jitter.
 */
export const calculateBackoffDelay = (attempt: number, baseMs: number = 1000): number => {
    const exponential = Math.pow(2, attempt - 1) * baseMs;
    const jitter = Math.random() * 0.3 * exponential;
    return Math.min(exponential + jitter, 30000); // Max 30 seconds delay
};

/**
 * Interface for Queue Item identified by an ID or index.
 */
export interface IdentifiableTask {
    id?: string;
    [key: string]: any;
}

/**
 * Scalable Batch Engine / Queue runner with worker pool, controlled dynamic concurrency,
 * backpressure detection, exponential retry/backoff, per-item isolation, and cancellation.
 */
export const runBatchQueue = async <T extends IdentifiableTask>(
    items: T[],
    concurrencyInput: number | (() => number),
    processor: TaskProcessor<T>,
    abortSignal?: AbortSignal,
    options: BatchQueueOptions<T> = {}
): Promise<BatchQueueTelemetry> => {
    if (items.length === 0) {
        const emptyTelemetry: BatchQueueTelemetry = {
            totalItems: 0,
            processedItems: 0,
            successItems: 0,
            failedItems: 0,
            retriedItems: 0,
            activeWorkers: 0,
            backpressureActive: false,
            averageItemTimeMs: 0,
            estimatedTimeRemainingMs: 0
        };
        options.onTelemetryUpdate?.(emptyTelemetry);
        return emptyTelemetry;
    }

    const config: BatchCapacityConfig = {
        ...DEFAULT_CAPACITY_CONFIG,
        ...options.capacityConfig
    };

    let nextTaskIndex = 0;
    const itemsRef = [...items];
    const itemDurations: number[] = [];
    const itemAttemptsMap = new Map<number, number>();

    let activeWorkers = 0;
    let processedItems = 0;
    let successItems = 0;
    let failedItems = 0;
    let retriedItems = 0;
    const startTime = Date.now();

    const getConcurrency = (): number => {
        const inputVal = typeof concurrencyInput === 'function' ? concurrencyInput() : concurrencyInput;
        if (!Number.isFinite(inputVal)) return 1;
        return Math.max(1, Math.min(Math.floor(inputVal), config.maxConcurrency));
    };

    const updateTelemetry = (): BatchQueueTelemetry => {
        const currentConcurrency = getConcurrency();
        const pendingItems = itemsRef.length - processedItems;
        const avgDuration = itemDurations.length > 0
            ? itemDurations.reduce((a, b) => a + b, 0) / itemDurations.length
            : 0;

        const estRemainingMs = currentConcurrency > 0 && avgDuration > 0
            ? Math.ceil((pendingItems * avgDuration) / currentConcurrency)
            : 0;

        const isBackpressure = activeWorkers >= currentConcurrency || pendingItems > config.defaultOperatingCapacity;

        const telemetry: BatchQueueTelemetry = {
            totalItems: itemsRef.length,
            processedItems,
            successItems,
            failedItems,
            retriedItems,
            activeWorkers,
            backpressureActive: isBackpressure,
            averageItemTimeMs: Math.round(avgDuration),
            estimatedTimeRemainingMs: estRemainingMs
        };

        if (isBackpressure) {
            options.onBackpressure?.(activeWorkers, pendingItems);
        }

        options.onTelemetryUpdate?.(telemetry);
        return telemetry;
    };

    const sleep = (ms: number, signal?: AbortSignal): Promise<void> => {
        return new Promise((resolve, reject) => {
            if (signal?.aborted) {
                return reject(new Error('AbortError'));
            }
            const timer = setTimeout(() => {
                cleanup();
                resolve();
            }, ms);

            const onAbort = () => {
                cleanup();
                reject(new Error('AbortError'));
            };

            const cleanup = () => {
                clearTimeout(timer);
                signal?.removeEventListener('abort', onAbort);
            };

            signal?.addEventListener('abort', onAbort);
        });
    };

    const runSingleItemWithRetry = async (task: T, index: number): Promise<void> => {
        let attempt = (itemAttemptsMap.get(index) || 0) + 1;
        itemAttemptsMap.set(index, attempt);

        let taskSuccess = false;
        const taskStartTime = Date.now();

        options.onTaskStart?.(task);

        while (attempt <= config.maxRetries + 1 && !abortSignal?.aborted) {
            try {
                // Task timeout controller combined with parent abortSignal
                const timeoutController = new AbortController();
                const timeoutId = setTimeout(() => {
                    timeoutController.abort(new Error(`Task execution timed out after ${config.itemTimeoutMs}ms`));
                }, config.itemTimeoutMs);

                const onParentAbort = () => {
                    timeoutController.abort(abortSignal?.reason || new Error('Batch aborted by user'));
                };

                if (abortSignal) {
                    abortSignal.addEventListener('abort', onParentAbort);
                }

                try {
                    await processor(task, index, timeoutController.signal);
                    taskSuccess = true;
                } finally {
                    clearTimeout(timeoutId);
                    if (abortSignal) {
                        abortSignal.removeEventListener('abort', onParentAbort);
                    }
                }

                if (taskSuccess) {
                    const duration = Date.now() - taskStartTime;
                    itemDurations.push(duration);
                    successItems++;
                    options.onTaskSuccess?.(task, duration);
                    break;
                }
            } catch (err: any) {
                const isAborted = abortSignal?.aborted || err?.name === 'AbortError' || err?.message === 'AbortError';
                if (isAborted) {
                    throw err; // Escalate abort to stop queue processing cleanly
                }

                const transient = isTransientError(err);
                const canRetry = transient && attempt <= config.maxRetries;

                options.onTaskError?.(task, err instanceof Error ? err : new Error(String(err)), attempt, canRetry);

                if (canRetry) {
                    retriedItems++;
                    const backoffMs = calculateBackoffDelay(attempt, config.backoffBaseMs);
                    attempt++;
                    itemAttemptsMap.set(index, attempt);

                    try {
                        await sleep(backoffMs, abortSignal);
                    } catch (sleepErr) {
                        break; // Stop retry on abort during sleep
                    }
                } else {
                    failedItems++;
                    break; // Non-retryable error or exceeded max retries
                }
            }
        }
    };

    const worker = async (): Promise<void> => {
        while (!abortSignal?.aborted) {
            if (nextTaskIndex >= itemsRef.length) return;

            // Keep a pool at the configured ceiling so concurrency changes made
            // during a run can take effect without restarting the queue.
            if (activeWorkers >= getConcurrency()) {
                try {
                    await sleep(20, abortSignal);
                } catch {
                    return;
                }
                continue;
            }

            const taskIndex = nextTaskIndex++;
            if (taskIndex >= itemsRef.length) break;

            const task = itemsRef[taskIndex];
            if (task === undefined) continue;

            activeWorkers++;
            updateTelemetry();

            try {
                await runSingleItemWithRetry(task, taskIndex);
            } catch (workerErr: any) {
                // Per-item error isolation: log error but allow worker pool to continue
                if (workerErr?.name !== 'AbortError' && workerErr?.message !== 'AbortError') {
                    console.error(`Task ${taskIndex} failed unexpectedly:`, workerErr);
                }
            } finally {
                activeWorkers--;
                processedItems++;
                updateTelemetry();
            }
        }
    };

    const workerPoolSize = Math.min(config.maxConcurrency, itemsRef.length);
    const workerPool = Array.from({ length: workerPoolSize }, () => worker());

    await Promise.all(workerPool);

    return updateTelemetry();
};
