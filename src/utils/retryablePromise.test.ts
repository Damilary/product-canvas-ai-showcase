import assert from 'node:assert/strict';
import test from 'node:test';
import { createRetryablePromiseCache } from './retryablePromise';

test('a rejected initialization is retried on the next request', async () => {
    let openCount = 0;
    const openDatabase = createRetryablePromiseCache(async () => {
        openCount += 1;
        if (openCount === 1) throw new Error('IndexedDB open failed');
        return 'database';
    });

    await assert.rejects(openDatabase(), /IndexedDB open failed/);
    assert.equal(await openDatabase(), 'database');
    assert.equal(openCount, 2);
});

test('concurrent requests share one initialization attempt', async () => {
    let openCount = 0;
    let resolveOpen: ((value: string) => void) | undefined;
    const openDatabase = createRetryablePromiseCache(() => {
        openCount += 1;
        return new Promise<string>((resolve) => { resolveOpen = resolve; });
    });

    const first = openDatabase();
    const second = openDatabase();
    assert.strictEqual(first, second);
    assert.equal(openCount, 0, 'the async factory starts in the next microtask');

    await Promise.resolve();
    assert.equal(openCount, 1);
    resolveOpen?.('database');
    assert.equal(await first, 'database');
    assert.equal(await openDatabase(), 'database');
    assert.equal(openCount, 1);
});
