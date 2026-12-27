import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
    runBatchQueue,
    admitBatchItems,
    calculateBackoffDelay,
    isBatchTaskRetryable,
    isTransientError,
    throwIfBatchTaskFailed,
    estimateBatchCost,
    DEFAULT_CAPACITY_CONFIG
} from './batchUtils';

describe('Scalable Batch Architecture & Engine', () => {
    test('DEFAULT_CAPACITY_CONFIG exports expected capacity boundary safety contracts', () => {
        assert.equal(DEFAULT_CAPACITY_CONFIG.defaultOperatingCapacity, 50);
        assert.equal(DEFAULT_CAPACITY_CONFIG.maxQueueItems, 500);
        assert.equal(DEFAULT_CAPACITY_CONFIG.maxConcurrency, 8);
        assert.equal(DEFAULT_CAPACITY_CONFIG.maxRetries, 3);
        assert.ok(DEFAULT_CAPACITY_CONFIG.maxItemSizeBytes > 0);
        assert.ok(DEFAULT_CAPACITY_CONFIG.maxTotalBatchSizeBytes > 0);
    });

    test('admission preserves existing items, allows capacity beyond the initial 50, and reports overflow', () => {
        const initialItems = Array.from({ length: 50 }, (_, index) => `initial-${index}`);
        const additionalItems = Array.from({ length: 12 }, (_, index) => `additional-${index}`);
        const admitted = admitBatchItems(initialItems, additionalItems, DEFAULT_CAPACITY_CONFIG.maxQueueItems);

        assert.equal(admitted.items.length, 62);
        assert.equal(admitted.accepted.length, 12);
        assert.deepEqual(admitted.rejected, []);
        assert.deepEqual(admitted.items.slice(0, initialItems.length), initialItems);

        const overflow = admitBatchItems(admitted.items, ['extra-a', 'extra-b'], 63);
        assert.deepEqual(overflow.items, [...admitted.items, 'extra-a']);
        assert.deepEqual(overflow.accepted, ['extra-a']);
        assert.deepEqual(overflow.rejected, ['extra-b']);
    });

    test('V1 operating capacity is 50 while higher queue capacity remains configurable and overflow is counted', () => {
        const incoming = Array.from({ length: 53 }, (_, index) => `item-${index}`);
        const admitted = admitBatchItems([], incoming, DEFAULT_CAPACITY_CONFIG.defaultOperatingCapacity);

        assert.equal(DEFAULT_CAPACITY_CONFIG.defaultOperatingCapacity, 50);
        assert.ok(DEFAULT_CAPACITY_CONFIG.maxQueueItems > DEFAULT_CAPACITY_CONFIG.defaultOperatingCapacity);
        assert.equal(admitted.accepted.length, 50);
        assert.equal(admitted.rejected.length, 3);
        assert.deepEqual(admitted.rejected, ['item-50', 'item-51', 'item-52']);
    });

    test('only failed batch tasks are eligible for Retry Selected', () => {
        assert.equal(isBatchTaskRetryable('error'), true);
        assert.equal(isBatchTaskRetryable('pending'), false);
        assert.equal(isBatchTaskRetryable('processing'), false);
        assert.equal(isBatchTaskRetryable('success'), false);
    });

    test('isTransientError accurately identifies transient HTTP & rate-limit error conditions', () => {
        assert.equal(isTransientError({ status: 429 }), true);
        assert.equal(isTransientError({ status: 503 }), true);
        assert.equal(isTransientError(new Error('RESOURCE_EXHAUSTED: Rate limit exceeded')), true);
        assert.equal(isTransientError(new Error('Quota limit reached')), true);
        assert.equal(isTransientError(new Error('Network error during request')), true);
        assert.equal(isTransientError(new Error('Invalid argument provided')), false);
        assert.equal(isTransientError(null), false);
    });

    test('calculateBackoffDelay returns exponential values with jitter bounds', () => {
        const d1 = calculateBackoffDelay(1, 1000);
        const d2 = calculateBackoffDelay(2, 1000);
        const d3 = calculateBackoffDelay(3, 1000);

        assert.ok(d1 >= 1000 && d1 <= 1300, `Delay 1 (${d1}) within expected bounds`);
        assert.ok(d2 >= 2000 && d2 <= 2600, `Delay 2 (${d2}) within expected bounds`);
        assert.ok(d3 >= 4000 && d3 <= 5200, `Delay 3 (${d3}) within expected bounds`);
    });

    test('runBatchQueue respects dynamic concurrency limits and processes items', async () => {
        const items = Array.from({ length: 10 }, (_, i) => ({ id: `item-${i}` }));
        let maxActive = 0;
        let currentActive = 0;
        const processed: string[] = [];

        const telemetry = await runBatchQueue(
            items,
            2, // Concurrency 2
            async (task) => {
                currentActive++;
                maxActive = Math.max(maxActive, currentActive);
                await new Promise((res) => setTimeout(res, 10));
                processed.push(task.id);
                currentActive--;
            }
        );

        assert.equal(processed.length, 10);
        assert.ok(maxActive <= 2, `Max active workers (${maxActive}) did not exceed concurrency limit (2)`);
        assert.equal(telemetry.totalItems, 10);
        assert.equal(telemetry.processedItems, 10);
        assert.equal(telemetry.failedItems, 0);
    });

    test('runBatchQueue scales up when concurrency changes during an active run', async () => {
        const items = Array.from({ length: 6 }, (_, i) => ({ id: `scale-up-${i}` }));
        let concurrency = 1;
        let currentActive = 0;
        let maxActive = 0;

        const telemetry = await runBatchQueue(
            items,
            () => concurrency,
            async (task) => {
                currentActive++;
                maxActive = Math.max(maxActive, currentActive);
                if (task.id === 'scale-up-0') concurrency = 3;
                await new Promise((resolve) => setTimeout(resolve, task.id === 'scale-up-0' ? 120 : 25));
                currentActive--;
            },
            undefined,
            { capacityConfig: { maxConcurrency: 4 } }
        );

        assert.equal(telemetry.processedItems, items.length);
        assert.equal(telemetry.successItems, items.length);
        assert.equal(maxActive, 3, `Pool should grow to the changed limit, observed ${maxActive}`);
    });

    test('runBatchQueue honors a concurrency reduction before starting more work', async () => {
        const items = Array.from({ length: 7 }, (_, i) => ({ id: `scale-down-${i}` }));
        let concurrency = 3;
        let started = 0;
        let postReductionMax = 0;
        let currentActive = 0;

        await runBatchQueue(
            items,
            () => concurrency,
            async (_task, index) => {
                currentActive++;
                started++;
                if (started === 3) concurrency = 1;
                if (index >= 3) postReductionMax = Math.max(postReductionMax, currentActive);
                await new Promise((resolve) => setTimeout(resolve, index < 3 ? 60 : 10));
                currentActive--;
            },
            undefined,
            { capacityConfig: { maxConcurrency: 4 } }
        );

        assert.equal(started, items.length);
        assert.equal(postReductionMax, 1, `New work after reduction should be sequential, observed ${postReductionMax}`);
    });

    test('runBatchQueue executes retries with exponential backoff on transient failure and succeeds', async () => {
        const items = [{ id: 'flaky-task' }];
        let attempts = 0;

        const telemetry = await runBatchQueue(
            items,
            1,
            async (task) => {
                attempts++;
                if (attempts < 3) {
                    const err: any = new Error('429 Rate limit reached');
                    err.status = 429;
                    throw err;
                }
            },
            undefined,
            {
                capacityConfig: { backoffBaseMs: 10, maxRetries: 3 } // fast backoff for unit tests
            }
        );

        assert.equal(attempts, 3);
        assert.equal(telemetry.successItems, 1);
        assert.equal(telemetry.failedItems, 0);
        assert.equal(telemetry.retriedItems, 2);
    });

    test('the live task-result adapter propagates transient failures into queue retry and backoff', async () => {
        const items = [{ id: 'page-task' }];
        let attempts = 0;
        const telemetry = await runBatchQueue(
            items,
            1,
            async () => {
                attempts += 1;
                const succeeded = attempts > 1;
                const error = succeeded ? undefined : Object.assign(new Error('Provider temporarily unavailable'), { status: 503 });
                throwIfBatchTaskFailed(succeeded, error);
            },
            undefined,
            { capacityConfig: { backoffBaseMs: 1, maxRetries: 1 } }
        );

        assert.equal(attempts, 2);
        assert.equal(telemetry.retriedItems, 1);
        assert.equal(telemetry.successItems, 1);
        assert.equal(telemetry.failedItems, 0);
    });

    test('runBatchQueue enforces per-item error isolation when item fails permanently', async () => {
        const items = [{ id: 'pass-1' }, { id: 'fail-perm' }, { id: 'pass-2' }];
        const succeeded: string[] = [];
        const failed: string[] = [];

        const telemetry = await runBatchQueue(
            items,
            2,
            async (task) => {
                if (task.id === 'fail-perm') {
                    throw new Error('Fatal non-transient error');
                }
                succeeded.push(task.id);
            },
            undefined,
            {
                onTaskError: (task) => failed.push(task.id)
            }
        );

        assert.equal(succeeded.length, 2);
        assert.equal(failed.length, 1);
        assert.equal(failed[0], 'fail-perm');
        assert.equal(telemetry.processedItems, 3);
        assert.equal(telemetry.successItems, 2);
        assert.equal(telemetry.failedItems, 1);
    });

    test('runBatchQueue respects AbortSignal cancellation', async () => {
        const items = Array.from({ length: 20 }, (_, i) => ({ id: `cancel-item-${i}` }));
        const controller = new AbortController();
        const processed: string[] = [];

        const queuePromise = runBatchQueue(
            items,
            1,
            async (task) => {
                await new Promise((res) => setTimeout(res, 20));
                processed.push(task.id);
                if (processed.length === 3) {
                    controller.abort();
                }
            },
            controller.signal
        );

        const telemetry = await queuePromise;

        assert.ok(processed.length < 20, `Processing halted early due to cancellation (processed ${processed.length})`);
    });

    test('estimateBatchCost calculates tokens correctly for standard and pro tiers', () => {
        const stdCost = estimateBatchCost(10, 'A test prompt', 'standard');
        const proCost = estimateBatchCost(10, 'A test prompt', 'pro');

        assert.ok(stdCost > 0);
        assert.ok(proCost > stdCost, 'Pro tier estimated cost should be higher than standard');
    });
});
