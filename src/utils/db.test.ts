import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
    hydrateBatchStateRecords,
    prepareBatchStateSave,
    type BatchStateTask
} from './db';
import { DEFAULT_CAPACITY_CONFIG } from './batchUtils';

const makeTask = (overrides: Partial<BatchStateTask> & Pick<BatchStateTask, 'id' | 'name'>): BatchStateTask => ({
    id: overrides.id,
    name: overrides.name,
    file: overrides.file || { name: overrides.name, type: 'image/png' },
    status: overrides.status || 'pending',
    error: overrides.error,
    imageUrl: overrides.imageUrl,
    resultUrl: overrides.resultUrl
});

describe('batch local persistence planning and recovery', () => {
    test('records failed image reads per item and persists valid sibling data with truthful flags', async () => {
        const plan = await prepareBatchStateSave(
            [
                makeTask({ id: 'source-unavailable', name: 'Unavailable', imageUrl: 'blob:missing-source' }),
                makeTask({
                    id: 'source-and-result-available',
                    name: 'Available',
                    file: new File(['source'], 'available.png', { type: 'image/png' }),
                    status: 'success',
                    resultUrl: 'blob:result'
                })
            ],
            [],
            [],
            { ...DEFAULT_CAPACITY_CONFIG, maxTotalBatchSizeBytes: 32 },
            async url => {
                if (url === 'blob:missing-source') throw new Error('Object URL expired');
                return new Blob(['result'], { type: 'image/png' });
            }
        );

        assert.equal(plan.manifestOps[0]?.hasSourceBlob, false);
        assert.equal(plan.manifestOps[1]?.hasSourceBlob, true);
        assert.equal(plan.manifestOps[1]?.hasResultBlob, true);
        assert.equal(plan.blobOps.length, 1);
        assert.equal(plan.blobOps[0]?.id, 'source-and-result-available');
        assert.deepEqual(plan.issues.map(issue => [issue.taskId, issue.asset]), [
            ['source-unavailable', 'source']
        ]);
    });

    test('does not claim storage for items that exceed the total capacity and reports each item', async () => {
        const plan = await prepareBatchStateSave(
            [
                makeTask({ id: 'fits', name: 'Fits', file: new File(['12345'], 'fits.png', { type: 'image/png' }) }),
                makeTask({ id: 'overflow', name: 'Overflow', file: new File(['67890'], 'overflow.png', { type: 'image/png' }) })
            ],
            [],
            [],
            { ...DEFAULT_CAPACITY_CONFIG, maxTotalBatchSizeBytes: 7 }
        );

        assert.equal(plan.manifestOps[0]?.hasSourceBlob, true);
        assert.equal(plan.manifestOps[1]?.hasSourceBlob, false);
        assert.equal(plan.blobOps.length, 1);
        assert.deepEqual(plan.issues.map(issue => [issue.taskId, issue.asset]), [['overflow', 'source']]);
    });

    test('rejects an over-capacity snapshot instead of truncating task records', async () => {
        let fetchCount = 0;
        const config = { ...DEFAULT_CAPACITY_CONFIG, maxQueueItems: 1 };

        await assert.rejects(
            prepareBatchStateSave(
                [makeTask({ id: 'one', name: 'One' }), makeTask({ id: 'two', name: 'Two' })],
                [],
                [],
                config,
                async () => {
                    fetchCount++;
                    return new Blob(['image']);
                }
            ),
            RangeError
        );
        assert.equal(fetchCount, 0);
    });

    test('recovery retains manifests with missing source blobs and keeps recoverable results', () => {
        const manifests = [
            { id: 'missing-source', name: 'No source', status: 'pending' as const, timestamp: 1, hasSourceBlob: false, hasResultBlob: false },
            { id: 'result-only', name: 'Result only', status: 'success' as const, timestamp: 2, hasSourceBlob: false, hasResultBlob: true }
        ];
        const records = hydrateBatchStateRecords(
            manifests,
            [{ id: 'result-only', resultBlob: new Blob(['output'], { type: 'image/png' }) }],
            blob => `blob:recovered/${blob.size}`
        );

        assert.equal(records.length, manifests.length);
        assert.deepEqual(records.map(record => record.id), ['missing-source', 'result-only']);
        assert.equal(records[0]?.status, 'error');
        assert.match(records[0]?.error || '', /Source image is missing/);
        assert.equal(records[1]?.status, 'success');
        assert.match(records[1]?.error || '', /Source image is missing/);
        assert.equal(records[1]?.resultUrl, 'blob:recovered/6');
    });
});
