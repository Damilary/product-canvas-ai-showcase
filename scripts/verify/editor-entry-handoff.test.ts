import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { canPersistEditorSession, hasMeaningfulEditorSession, readEditorSessionSafely } from '../../src/utils/editorSessionRecovery';

// Execute the production effect callback without a DOM/provider dependency.
// This proves callback sequencing and state changes, not React scheduling,
// authenticated navigation, image decoding, or actual IndexedDB persistence.
const sourcePath = process.env.PCA_EDITOR_ENTRY_SOURCE
    ?? new URL('../../src/pages/MainEditorPage/MainEditorPage.tsx', import.meta.url);
const source = readFileSync(sourcePath, 'utf8');
const ast = ts.createSourceFile('MainEditorPage.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function findEffect(marker: string, hook = 'useEffect'): string {
    const matches: string[] = [];
    const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node) && node.expression.getText(ast) === hook) {
            const callback = node.arguments[0];
            if (callback && ts.isArrowFunction(callback) && callback.getText(ast).includes(marker)) {
                matches.push(callback.getText(ast));
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(ast);
    assert.equal(matches.length, 1, `expected one production effect containing ${marker}`);
    return matches[0]!;
}

function compileEffect(marker: string, context: Record<string, unknown>, hook = 'useEffect'): () => (() => void) | undefined {
    const compiled = ts.transpileModule(`(${findEffect(marker, hook)})`, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText;
    return vm.runInNewContext(compiled, context) as () => (() => void) | undefined;
}

function harness(entry: Record<string, unknown>, status = 'loading') {
    const previousHistory = [{ id: 'saved-generation' }];
    const state: Record<string, unknown> = {
        customPrompt: 'saved prompt', uploadedFile: { name: 'saved.png' },
        uploadedImageUrl: 'blob:saved-input', uploadedImageDimensions: { width: 10, height: 10 },
        rawFinalImageUrl: 'blob:saved-output', finalImageUrl: 'blob:saved-output',
        outputImageDimensions: { width: 10, height: 10 }, selectedGenerationSource: previousHistory[0],
        history: ['blob:saved-output'], historyIndex: 0, sessionHistory: previousHistory,
        sessionPromptVisible: true,
    };
    let image: { width: number; height: number; onload: (() => void) | null; onerror: (() => void) | null; src: string } | undefined;
    const context: Record<string, unknown> = {
        ...state, entryState: entry, location: { key: 'home-entry-1', state: entry, pathname: '/main-editor', search: '?fixture=1', hash: '#workspace' },
        hasEntryHandoff: true, sessionLoadStatus: status, appliedEntryKeyRef: { current: null },
        sessionReadVersionRef: { current: 0 }, entryImageVersionRef: { current: 0 },
        entryImageRef: { current: null },
        objectUrlsToRevoke: { current: [] },
        URL: { createObjectURL: () => 'blob:editor-owned-file', revokeObjectURL: () => undefined },
        Image: class {
            width = 30; height = 20; onload: (() => void) | null = null;
            onerror: (() => void) | null = null; src = '';
            constructor() { image = this; }
        },
    };
    const navigation: Array<{ to: unknown; options: unknown }> = [];
    context.navigate = (to: unknown, options: unknown) => {
        navigation.push(JSON.parse(JSON.stringify({ to, options })) as { to: unknown; options: unknown });
    };
    const writes: string[] = [];
    for (const name of [
        'customPrompt', 'sessionPromptVisible', 'sessionLoadStatus', 'uploadedFile', 'uploadedImageUrl',
        'uploadedImageDimensions', 'selectedGenerationSource', 'rawFinalImageUrl', 'finalImageUrl',
        'outputImageDimensions', 'history', 'historyIndex', 'aiSuggestions', 'isAnalyzing', 'error',
    ]) {
        context[`set${name[0]!.toUpperCase()}${name.slice(1)}`] = (value: unknown) => {
            writes.push(name); state[name] = value; context[name] = value;
        };
    }
    const apply = compileEffect('initialImageUrl', context);
    return { state, context, writes, apply, image: () => image, previousHistory, navigation };
}

test('a delayed saved-session read cannot overwrite a Home image/prompt handoff', async () => {
    const file = { name: 'incoming.png' };
    const h = harness({ initialFile: file, initialImageUrl: 'blob:home-preview', initialPrompt: 'incoming prompt' });
    h.apply();
    assert.equal(h.writes.length, 0, 'entry must wait until recovery has finished');

    let finishRead!: () => void;
    const read = new Promise<void>(resolve => { finishRead = resolve; });
    const recovery = read.then(() => {
        h.state.customPrompt = 'restored prompt';
        h.state.rawFinalImageUrl = 'blob:restored-output';
        h.context.sessionLoadStatus = 'ready-restored';
        return h.apply();
    });
    finishRead();
    const cleanup = await recovery;

    assert.equal(h.state.customPrompt, 'incoming prompt');
    assert.equal(h.state.uploadedFile, file);
    assert.equal(h.state.uploadedImageUrl, 'blob:editor-owned-file');
    assert.equal(h.state.rawFinalImageUrl, null);
    assert.equal(h.state.finalImageUrl, null);
    assert.equal(h.state.selectedGenerationSource, null);
    assert.equal((h.state.history as unknown[]).length, 0);
    assert.equal(h.state.historyIndex, -1);
    assert.equal(h.state.sessionHistory, h.previousHistory, 'file replacement preserves generation history');
    h.image()!.onload!();
    assert.equal((h.state.uploadedImageDimensions as { width: number }).width, 30);
    cleanup?.();
    assert.equal(h.image()!.onload, null, 'completed image callbacks must be released');
});

test('a prompt-only handoff overrides the recovered prompt and retains the recovered images/history', () => {
    const h = harness({ initialPrompt: 'new preset' }, 'ready-restored');
    h.apply();
    assert.equal(h.state.customPrompt, 'new preset');
    assert.equal(h.state.rawFinalImageUrl, 'blob:saved-output');
    assert.equal(h.state.uploadedImageUrl, 'blob:saved-input');
    assert.equal(h.state.sessionHistory, h.previousHistory);
    assert.equal(h.image(), undefined);
    h.state.customPrompt = 'user edited prompt';
    h.apply();
    assert.equal(h.state.customPrompt, 'user edited prompt', 'same entry must be consumed only once');
});

test('failed recovery preserves the pending handoff for a successful retry', () => {
    const h = harness({ initialPrompt: 'retry preset' }, 'unavailable');
    h.apply();
    assert.equal(h.writes.length, 0);
    assert.equal(h.navigation.length, 0, 'failed recovery must not discard the pending router state');
    assert.equal((h.context.appliedEntryKeyRef as { current: unknown }).current, null);
    h.context.sessionLoadStatus = 'ready-restored';
    h.apply();
    assert.equal(h.state.customPrompt, 'retry preset');
});

test('consuming a handoff replaces only its router fields while preserving URL and unrelated state', () => {
    const h = harness({ initialPrompt: 'new preset', taskId: 'keep-this' }, 'ready-restored');
    h.apply();
    assert.deepEqual(h.navigation, [{
        to: { pathname: '/main-editor', search: '?fixture=1', hash: '#workspace' },
        options: { replace: true, state: { taskId: 'keep-this' } },
    }]);
});

test('a new empty workspace accepts an incoming file and an explicit empty prompt', () => {
    const file = { name: 'new.png' };
    const h = harness({ initialFile: file, initialPrompt: '' }, 'ready-empty');
    h.apply();
    assert.equal(h.state.uploadedFile, file);
    assert.equal(h.state.customPrompt, '');
    assert.equal(h.state.rawFinalImageUrl, null);
});

test('autosave does not write the recovered snapshot while a navigation handoff is pending', () => {
    const h = harness({ initialPrompt: 'pending preset' }, 'ready-restored');
    let saves = 0;
    let blobReads = 0;
    Object.assign(h.context, {
        hasMeaningfulEditorSession, canPersistEditorSession,
        fetch: async () => { blobReads += 1; return { blob: async () => new Blob(['fixture']) }; },
        db: { saveSession: () => { saves += 1; } },
    });
    compileEffect('const saveCurrentSession', h.context)();
    assert.equal(blobReads, 0, 'pending entry must prevent even preparing the stale snapshot');
    assert.equal(saves, 0);
});

test('direct editor entry without a handoff leaves the recovered workspace intact', () => {
    const h = harness({}, 'ready-restored');
    h.context.hasEntryHandoff = false;
    h.apply();
    assert.equal(h.writes.length, 0);
    assert.equal(h.state.customPrompt, 'saved prompt');
    assert.equal(h.state.sessionHistory, h.previousHistory);
});

test('a delayed entry image cannot change dimensions after a subsequent file selection', async () => {
    const h = harness({ initialFile: { name: 'entry.png' } }, 'ready-restored');
    h.apply();
    const oldImage = h.image()!;
    const oldLoad = oldImage.onload!;
    let handler: ts.ArrowFunction | undefined;
    const visit = (node: ts.Node): void => {
        if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'handleFileSelection'
            && node.initializer && ts.isArrowFunction(node.initializer)) handler = node.initializer;
        ts.forEachChild(node, visit);
    };
    visit(ast);
    assert.ok(handler);
    const compiled = ts.transpileModule(`(${handler.getText(ast)})`, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText;
    const selectFile = vm.runInNewContext(compiled, h.context) as (file: unknown) => Promise<void>;
    await selectFile({ name: 'replacement.png' });
    h.state.uploadedImageDimensions = null;
    oldLoad();
    assert.equal(h.state.uploadedImageDimensions, null);
});

test('effect cleanup and repeated setup cannot let an older recovery overwrite the newest entry', async () => {
    const h = harness({ initialPrompt: 'incoming' });
    type Session = { uploadedImage: string; id: string; autoLoad: boolean };
    let finishOlder!: (session: Session) => void;
    let finishNewer!: (session: Session) => void;
    const pending = [
        new Promise<Session>(resolve => { finishOlder = resolve; }),
        new Promise<Session>(resolve => { finishNewer = resolve; }),
    ];
    const restored: string[] = [];
    Object.assign(h.context, {
        readEditorSessionSafely,
        db: { initDB: async () => undefined, loadSession: () => pending.shift()! },
        restoreStateFromSession: async (session: Session) => { restored.push(session.id); },
    });
    const load = compileEffect('const result = await readEditorSessionSafely', h.context, 'useCallback') as unknown as () => Promise<void>;
    const inFlight: Promise<void>[] = [];
    h.context.loadSavedSession = () => { const promise = load(); inFlight.push(promise); return promise; };
    const setup = compileEffect('void loadSavedSession', h.context);
    const cleanup = setup();
    cleanup?.();
    setup();
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(inFlight.length, 2);
    finishNewer({ uploadedImage: 'blob:new', id: 'newer', autoLoad: true });
    await inFlight[1];
    finishOlder({ uploadedImage: 'blob:old', id: 'older', autoLoad: true });
    await inFlight[0];
    assert.deepEqual(restored, ['newer']);
    assert.equal(h.context.sessionLoadStatus, 'ready-restored');
});

test('clearing the active output clears display and cancels an older asynchronous watermark result', async () => {
    let finishWatermark!: (value: string) => void;
    let displayed: string | null = 'old-output';
    const context: Record<string, unknown> = {
        rawFinalImageUrl: 'old-output', watermarkOptions: { addWatermark: true },
        applyWatermark: () => new Promise<string>(resolve => { finishWatermark = resolve; }),
        setFinalImageUrl: (value: string | null) => { displayed = value; },
    };
    const update = compileEffect('const updateFinalImage', context);
    const cleanup = update();
    cleanup?.();
    context.rawFinalImageUrl = null;
    update();
    assert.equal(displayed, null, 'no raw output means no previous result may remain displayed');
    finishWatermark('stale-watermarked-output');
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(displayed, null, 'an obsolete watermark completion cannot restore the previous result');
});
