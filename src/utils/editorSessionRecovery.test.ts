import assert from 'node:assert/strict';
import test from 'node:test';
import { canPersistEditorSession, readEditorSessionSafely } from './editorSessionRecovery';

test('a successful empty read is classified as a new workspace', async () => {
    const result = await readEditorSessionSafely(async () => undefined, async () => null);

    assert.deepEqual(result, { status: 'ready-empty', session: null });
});

test('a successful session read is classified as recoverable state', async () => {
    const session = { uploadedImage: new Blob(['saved-image'], { type: 'image/png' }) };
    const result = await readEditorSessionSafely(async () => undefined, async () => session);

    assert.deepEqual(result, { status: 'ready-restored', session });
});

test('a persisted settings-only record remains an empty workspace', async () => {
    const session = { uploadedImage: null, rawOutputUrl: null, sessionHistory: [], history: [] };
    const result = await readEditorSessionSafely(async () => undefined, async () => session);

    assert.deepEqual(result, { status: 'ready-empty', session: null });
});

test('a session with saved output or image history is recoverable', async () => {
    const outputSession = { uploadedImage: null, rawOutputUrl: new Blob(['output'], { type: 'image/png' }) };
    const historySession = { uploadedImage: null, rawOutputUrl: null, sessionHistory: [{ imageUrl: new Blob(['history'], { type: 'image/png' }) }] };

    assert.equal((await readEditorSessionSafely(async () => undefined, async () => outputSession)).status, 'ready-restored');
    assert.equal((await readEditorSessionSafely(async () => undefined, async () => historySession)).status, 'ready-restored');
});

test('initialization failure is unavailable and does not attempt a load', async () => {
    const error = new Error('IndexedDB is unavailable');
    let loadCalled = false;
    const result = await readEditorSessionSafely(
        async () => { throw error; },
        async () => { loadCalled = true; return null; },
    );

    assert.deepEqual(result, { status: 'unavailable', error });
    assert.equal(loadCalled, false);
});

test('session load failure is unavailable rather than an empty workspace', async () => {
    const error = new Error('Session read failed');
    const result = await readEditorSessionSafely(async () => undefined, async () => { throw error; });

    assert.deepEqual(result, { status: 'unavailable', error });
});

test('persistence waits for a successful read and meaningful content in a new workspace', () => {
    assert.equal(canPersistEditorSession('loading'), false);
    assert.equal(canPersistEditorSession('unavailable'), false);
    assert.equal(canPersistEditorSession('ready-empty'), false);
    assert.equal(canPersistEditorSession('ready-empty', true), true);
    assert.equal(canPersistEditorSession('ready-restored'), true);
});
