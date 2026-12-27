import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type { OutputResolution } from '../types/generation';
import { createRetryablePromiseCache } from './retryablePromise';
import { DEFAULT_CAPACITY_CONFIG, type BatchCapacityConfig } from '../types/batch';

// --- DATABASE SCHEMA ---
const DB_NAME = 'ProductCanvasAI-DB';
const DB_VERSION = 4; // Incremented for Split Schema

// Stores
const STORE_SESSIONS = 'sessions';
const STORE_HISTORY = 'batch_history';
const STORE_MANIFEST = 'batch_manifest'; // Store A: Lightweight
const STORE_BLOBS = 'image_blobs';       // Store B: Heavyweight

// Keys
const SESSION_KEY = 'current_session';

// --- INTERFACES ---

export interface HistorySettings {
  primaryGoal: 'edit' | 'remove_bg';
  removeMannequin: boolean;
  removeWatermark: boolean;
  customPrompt: string;
  outputAspectRatio: string;
  outputResolution?: OutputResolution;
  removeBgType: 'transparent' | 'solid' | 'image';
  solidBgType: 'white' | 'custom';
  customBgColor: string;
  addShadow: boolean;
  addReflection: boolean;
  modelTier: 'standard' | 'pro';
}

export interface HistoryItemValue {
  id: string;
  imageUrl: Blob;
  settings: HistorySettings;
}

interface SessionDataValue {
  uploadedImage: Blob | null;
  uploadedImageDimensions: { width: number; height: number } | null;
  didAutoCrop: boolean;
  primaryGoal: 'edit' | 'remove_bg';
  removeMannequin: boolean;
  removeWatermark: boolean;
  customPrompt: string;
  outputAspectRatio: string;
  outputResolution?: OutputResolution;
  removeBgType: 'transparent' | 'solid' | 'image';
  solidBgType: 'white' | 'custom';
  customBgColor: string;
  addShadow: boolean;
  addReflection: boolean;
  modelTier: 'standard' | 'pro';
  rawOutputUrl: Blob | null;
  outputImageDimensions: { width: number; height: number } | null;
  didAutoCropOutput: boolean;
  refineAspectRatio: string;
  sessionHistory: HistoryItemValue[];
  history: Blob[];
  historyIndex: number;
  downloadFormat: 'png' | 'jpeg' | 'webp';
  watermarkOptions: {
    addWatermark: boolean;
    type: 'text' | 'image';
    text: string;
    position: string;
    color: string;
    font: string;
    size: number;
    isBold: boolean;
    opacity: number;
    logoFile: File | null;
    logoSize: number;
  };
  autoLoad?: boolean;
  fromBatch?: boolean;
  /** Optional for compatibility with sessions saved before active-history recovery was added. */
  selectedHistoryItemId?: string | null;
}

export type SessionData = Omit<SessionDataValue, 'watermarkOptions'> & {
  watermarkOptions: Omit<SessionDataValue['watermarkOptions'], 'logoUrl'>;
};

// --- BATCH SPLIT SCHEMA ---

// Store A: Lightweight Manifest
export interface BatchTaskManifest {
    id: string;
    name: string;
    status: 'pending' | 'processing' | 'success' | 'error';
    error?: string;
    timestamp: number;
    // Metadata to track blob state
    hasSourceBlob: boolean;
    hasResultBlob: boolean;
}

// Store B: Heavyweight Blobs
export interface BatchTaskBlobs {
    id: string;
    sourceBlob?: Blob;
    resultBlob?: Blob;
}

export interface BatchStateTask {
    id: string;
    file: File | { name: string; type: string };
    name: string;
    status: BatchTaskManifest['status'];
    error?: string;
    imageUrl?: string;
    resultUrl?: string;
}

export interface BatchPersistenceIssue {
    taskId: string;
    asset: 'source' | 'result';
    message: string;
}

export interface BatchPersistencePlan {
    manifestOps: BatchTaskManifest[];
    blobOps: BatchTaskBlobs[];
    idsToDelete: string[];
    issues: BatchPersistenceIssue[];
}

export interface BatchSaveReport {
    savedTaskCount: number;
    issues: BatchPersistenceIssue[];
}

export type BatchBlobFetcher = (url: string) => Promise<Blob>;

// Legacy / Archive Interfaces
export interface BatchTaskValue {
    id: string;
    file: File;
    name: string;
    status: 'pending' | 'processing' | 'success' | 'error';
    resultBlob?: Blob;
    error?: string;
}

export interface ArchivedBatchMeta {
    id: string;
    timestamp: number;
    name: string;
    itemCount: number;
    thumbnailBlob?: Blob;
}

export interface ArchivedBatchData extends ArchivedBatchMeta {
    tasks: BatchTaskValue[];
}

interface ProductCanvasDB extends DBSchema {
    [STORE_SESSIONS]: {
        key: string;
        value: SessionDataValue;
    };
    [STORE_HISTORY]: {
        key: string;
        value: ArchivedBatchData;
    };
    [STORE_MANIFEST]: {
        key: string;
        value: BatchTaskManifest;
    };
    [STORE_BLOBS]: {
        key: string;
        value: BatchTaskBlobs;
    };
    // Kept for migration safety, though we move away from it
    'batch_state': {
        key: string;
        value: any;
    };
}

// Serialise batch read/plan/write snapshots so a slower older image fetch cannot
// finish after a newer save and replace it with stale task manifests.
let batchPersistenceQueue: Promise<void> = Promise.resolve();

const serializeBatchPersistence = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = batchPersistenceQueue.then(operation, operation);
    batchPersistenceQueue = result.then(() => undefined, () => undefined);
    return result;
};

const getDb = createRetryablePromiseCache(() =>
    openDB<ProductCanvasDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, newVersion, transaction) {
        if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
          db.createObjectStore(STORE_SESSIONS);
        }
        if (!db.objectStoreNames.contains(STORE_HISTORY)) {
          db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
        }
        // New Split Stores
        if (!db.objectStoreNames.contains(STORE_MANIFEST)) {
            db.createObjectStore(STORE_MANIFEST, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
            db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
        }

        // Clean up old monolith store if it exists
        if (db.objectStoreNames.contains('batch_state')) {
            db.deleteObjectStore('batch_state');
        }
      },
    }),
);

// --- PUBLIC API ---

export const initDB = async (): Promise<void> => {
  await getDb();
};

export const saveSession = async (sessionData: SessionData): Promise<void> => {
  const db = await getDb();
  const tx = db.transaction(STORE_SESSIONS, 'readwrite');
  const store = tx.objectStore(STORE_SESSIONS);

  const sessionToStore: SessionDataValue = {
    ...sessionData,
    watermarkOptions: {
      ...sessionData.watermarkOptions,
      logoFile: sessionData.watermarkOptions.logoFile,
    },
  };

  await store.put(sessionToStore, SESSION_KEY);
  await tx.done;
};

export const loadSession = async (): Promise<SessionDataValue | null> => {
  const db = await getDb();
  const session = await db.get(STORE_SESSIONS, SESSION_KEY);
  return session || null;
};

export const clearSession = async (): Promise<void> => {
  const db = await getDb();
  const tx = db.transaction(STORE_SESSIONS, 'readwrite');
  await tx.objectStore(STORE_SESSIONS).delete(SESSION_KEY);
  await tx.done;
};

// --- BATCH API (SPLIT IMPLEMENTATION) ---

// Fetch failures are reported per task by the persistence planner below.
const fetchBlob = async (url: string): Promise<Blob> => {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Image request failed with status ${response.status}.`);
    }
    return response.blob();
};

const isBlob = (value: unknown): value is Blob =>
    typeof Blob !== 'undefined' && value instanceof Blob;

const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

/**
 * Plans a local batch save from the exact records available in IndexedDB.
 * Individual image read/size failures are recorded without preventing other
 * tasks from being saved. The caller commits all returned writes atomically.
 */
export const prepareBatchStateSave = async (
    tasks: BatchStateTask[],
    currentManifests: BatchTaskManifest[],
    currentBlobs: BatchTaskBlobs[],
    capacityConfig: BatchCapacityConfig = DEFAULT_CAPACITY_CONFIG,
    fetchBlobFromUrl: BatchBlobFetcher = fetchBlob
): Promise<BatchPersistencePlan> => {
    if (tasks.length > capacityConfig.maxQueueItems) {
        throw new RangeError(
            `Batch has ${tasks.length} items, exceeding the configured ${capacityConfig.maxQueueItems}-item capacity.`
        );
    }

    const manifestMap = new Map(currentManifests.map(manifest => [manifest.id, manifest]));
    const blobMap = new Map(currentBlobs.map(blobs => [blobs.id, blobs]));
    const taskIds = new Set(tasks.map(task => task.id));
    let storedBytes = currentBlobs
        .filter(blobs => taskIds.has(blobs.id))
        .reduce((total, blobs) => total + (blobs.sourceBlob?.size || 0) + (blobs.resultBlob?.size || 0), 0);

    const manifestOps: BatchTaskManifest[] = [];
    const blobOps: BatchTaskBlobs[] = [];
    const issues: BatchPersistenceIssue[] = [];

    for (const task of tasks) {
        const previousManifest = manifestMap.get(task.id);
        const previousBlobs = blobMap.get(task.id);
        const nextBlobs: BatchTaskBlobs = { id: task.id, ...previousBlobs };
        let blobsChanged = false;
        let sourceBlob = previousBlobs?.sourceBlob;

        if (!sourceBlob) {
            let candidate: Blob | undefined;
            const taskFile = isBlob(task.file) ? task.file : undefined;

            if (taskFile) {
                candidate = taskFile;
            } else if (task.imageUrl) {
                try {
                    candidate = await fetchBlobFromUrl(task.imageUrl);
                } catch (error) {
                    issues.push({
                        taskId: task.id,
                        asset: 'source',
                        message: `Could not read the source image for local recovery: ${errorMessage(error)}`
                    });
                }
            } else {
                issues.push({
                    taskId: task.id,
                    asset: 'source',
                    message: 'The source image is not available for local recovery.'
                });
            }

            if (candidate) {
                if (candidate.size > capacityConfig.maxItemSizeBytes) {
                    issues.push({ taskId: task.id, asset: 'source', message: 'The source image exceeds the local storage size limit.' });
                } else if (storedBytes + candidate.size > capacityConfig.maxTotalBatchSizeBytes) {
                    issues.push({ taskId: task.id, asset: 'source', message: 'The batch local storage size limit was reached.' });
                } else {
                    sourceBlob = candidate;
                    nextBlobs.sourceBlob = candidate;
                    storedBytes += candidate.size;
                    blobsChanged = true;
                }
            }
        }

        const previousResultIsCurrent = task.status === 'success'
            && previousManifest?.status === 'success'
            && previousManifest.hasResultBlob
            && !!previousBlobs?.resultBlob;
        let resultBlob = previousResultIsCurrent ? previousBlobs?.resultBlob : undefined;

        if (task.status === 'success' && !resultBlob) {
            if (!task.resultUrl) {
                issues.push({
                    taskId: task.id,
                    asset: 'result',
                    message: 'The completed item has no available result image for local recovery.'
                });
            } else {
                try {
                    const candidate = await fetchBlobFromUrl(task.resultUrl);
                    if (candidate.size > capacityConfig.maxItemSizeBytes) {
                        issues.push({ taskId: task.id, asset: 'result', message: 'The result image exceeds the local storage size limit.' });
                    } else if (storedBytes + candidate.size > capacityConfig.maxTotalBatchSizeBytes) {
                        issues.push({ taskId: task.id, asset: 'result', message: 'The batch local storage size limit was reached.' });
                    } else {
                        resultBlob = candidate;
                        nextBlobs.resultBlob = candidate;
                        storedBytes += candidate.size;
                        blobsChanged = true;
                    }
                } catch (error) {
                    issues.push({
                        taskId: task.id,
                        asset: 'result',
                        message: `Could not read the result image for local recovery: ${errorMessage(error)}`
                    });
                }
            }
        }

        if (blobsChanged) blobOps.push(nextBlobs);

        manifestOps.push({
            id: task.id,
            name: task.name,
            status: task.status,
            error: task.error,
            timestamp: previousManifest?.timestamp || Date.now(),
            hasSourceBlob: !!sourceBlob,
            hasResultBlob: task.status === 'success' && !!resultBlob
        });
    }

    return {
        manifestOps,
        blobOps,
        idsToDelete: currentManifests.filter(manifest => !taskIds.has(manifest.id)).map(manifest => manifest.id),
        issues
    };
};

/**
 * Saves the current batch state using the Split Data pattern.
 * Respects configurable capacity boundaries and guards against storage exceptions.
*
 * @param tasks - Array of task objects containing URLs (from UI state)
 * @param capacityConfig - Optional capacity boundaries
 */
export const saveBatchState = async (
    tasks: BatchStateTask[],
    capacityConfig: BatchCapacityConfig = DEFAULT_CAPACITY_CONFIG
): Promise<BatchSaveReport> => {
    return serializeBatchPersistence(async () => {
        if (tasks.length > capacityConfig.maxQueueItems) {
            throw new RangeError(
                `Batch has ${tasks.length} items, exceeding the configured ${capacityConfig.maxQueueItems}-item capacity.`
            );
        }

        const db = await getDb();

        const [currentManifests, currentBlobs] = await Promise.all([
            db.getAll(STORE_MANIFEST),
            db.getAll(STORE_BLOBS)
        ]);
        const plan = await prepareBatchStateSave(tasks, currentManifests, currentBlobs, capacityConfig);
        const tx = db.transaction([STORE_MANIFEST, STORE_BLOBS], 'readwrite');
        const manifestStore = tx.objectStore(STORE_MANIFEST);
        const blobStore = tx.objectStore(STORE_BLOBS);
        const writes: Promise<unknown>[] = [
            ...plan.manifestOps.map(manifest => manifestStore.put(manifest)),
            ...plan.blobOps.map(blobs => blobStore.put(blobs)),
            ...plan.idsToDelete.flatMap(id => [manifestStore.delete(id), blobStore.delete(id)])
        ];

        // IndexedDB commits these related manifest/blob changes as one transaction.
        // Surface transaction failures to the caller; the transaction itself rolls back.
        await Promise.all([...writes, tx.done]);

        return { savedTaskCount: plan.manifestOps.length, issues: plan.issues };
    });
};

export const hydrateBatchStateRecords = (
    manifests: BatchTaskManifest[],
    blobs: BatchTaskBlobs[],
    createObjectUrl: (blob: Blob) => string = blob => URL.createObjectURL(blob)
): BatchStateTask[] => {
    const blobMap = new Map(blobs.map(entry => [entry.id, entry]));

    return manifests.map(manifest => {
        const storedBlobs = blobMap.get(manifest.id);
        const sourceBlob = storedBlobs?.sourceBlob;
        const resultBlob = manifest.status === 'success' && manifest.hasResultBlob
            ? storedBlobs?.resultBlob
            : undefined;
        const recoveredStatus = manifest.status === 'processing' ? 'pending' : manifest.status;
        const recoveryErrors = [manifest.error];

        if (!sourceBlob) recoveryErrors.push('Source image is missing from local recovery storage.');
        if (manifest.status === 'success' && manifest.hasResultBlob && !resultBlob) {
            recoveryErrors.push('Result image is missing from local recovery storage.');
        }

        const status = !sourceBlob && recoveredStatus === 'pending'
            ? 'error'
            : !resultBlob && recoveredStatus === 'success'
                ? 'error'
                : recoveredStatus;
        const error = [...new Set(recoveryErrors.filter((message): message is string => !!message))].join(' ');

        return {
            id: manifest.id,
            file: sourceBlob
                ? new File([sourceBlob], manifest.name, { type: sourceBlob.type })
                : { name: manifest.name, type: 'application/octet-stream' },
            name: manifest.name,
            status,
            error: error || undefined,
            imageUrl: sourceBlob ? createObjectUrl(sourceBlob) : undefined,
            resultUrl: resultBlob ? createObjectUrl(resultBlob) : undefined
        };
    });
};

export const loadBatchState = async (): Promise<BatchStateTask[] | null> => {
    const db = await getDb();
    const manifests = await db.getAll(STORE_MANIFEST);
    if (manifests.length === 0) return null;

    // Keep every manifest visible, including damaged or over-capacity records.
    const blobs = await db.getAll(STORE_BLOBS);
    return hydrateBatchStateRecords(manifests, blobs);
};

export const clearBatchState = async (): Promise<void> => {
    return serializeBatchPersistence(async () => {
        const db = await getDb();
        const tx = db.transaction([STORE_MANIFEST, STORE_BLOBS], 'readwrite');
        await tx.objectStore(STORE_MANIFEST).clear();
        await tx.objectStore(STORE_BLOBS).clear();
        await tx.done;
    });
};

/**
 * Retrieves the heavyweight blobs for a specific list of task IDs.
 * This is used by the Virtual Hydrator to only load data for the current view page.
 */
export const getBatchBlobs = async (ids: string[]): Promise<Map<string, BatchTaskBlobs>> => {
    const db = await getDb();
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const store = tx.objectStore(STORE_BLOBS);

    const blobsMap = new Map<string, BatchTaskBlobs>();

    await Promise.all(ids.map(async (id) => {
        const blobEntry = await store.get(id);
        if (blobEntry) {
            blobsMap.set(id, blobEntry);
        }
    }));

    return blobsMap;
};

/**
 * Retrieves just the source blob for a single task.
 * Useful for processing logic that needs the file data but doesn't have it in memory/hydrated.
 */
export const getTaskSourceBlob = async (id: string): Promise<Blob | undefined> => {
    const db = await getDb();
    const blobEntry = await db.get(STORE_BLOBS, id);
    return blobEntry?.sourceBlob;
};

// --- BATCH HISTORY API ---

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const archiveBatch = async (tasks: any[]): Promise<void> => {
    if (!tasks || tasks.length === 0) return;

    const db = await getDb();

    const tasksToStore = await Promise.all(tasks.map(async (t: any) => {
        let resultBlob: Blob | undefined = undefined;
        if (t.resultUrl) {
            resultBlob = await fetchBlob(t.resultUrl);
        }
        const sourceBlob = await fetchBlob(t.imageUrl);

        return {
            id: t.id,
            file: sourceBlob ? new File([sourceBlob], t.name, { type: sourceBlob.type }) : t.file,
            name: t.name,
            status: t.status,
            resultBlob,
            error: t.error
        };
    }));

    const id = `batch_${Date.now()}`;
    const timestamp = Date.now();

    let thumbnailBlob: Blob | undefined;
    const firstSuccess = tasksToStore.find(t => t.resultBlob);
    const firstTask = tasksToStore[0];
    if (firstSuccess) {
        thumbnailBlob = firstSuccess.resultBlob;
    } else if (firstTask && firstTask.file) {
        thumbnailBlob = firstTask.file;
    }

    const archivedData: ArchivedBatchData = {
        id,
        timestamp,
        name: `Batch ${new Date(timestamp).toLocaleDateString()} ${new Date(timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`,
        itemCount: tasks.length,
        thumbnailBlob,
        tasks: tasksToStore as BatchTaskValue[]
    };

    await db.put(STORE_HISTORY, archivedData);
};

export const getBatchHistory = async (): Promise<ArchivedBatchMeta[]> => {
    const db = await getDb();
    const tx = txStore(db, STORE_HISTORY, 'readonly');
    const store = tx.objectStore(STORE_HISTORY);

    const history: ArchivedBatchMeta[] = [];
    let cursor = await store.openCursor(null, 'prev');

    while (cursor) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { tasks, ...meta } = cursor.value;
        history.push(meta);
        cursor = await cursor.continue();
    }

    return history;
};

const txStore = (db: IDBPDatabase<ProductCanvasDB>, storeName: any, mode: 'readonly' | 'readwrite') => {
    return db.transaction(storeName, mode);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const loadArchivedBatch = async (id: string): Promise<any[] | null> => {
    const db = await getDb();
    const data = await db.get(STORE_HISTORY, id);

    if (!data) return null;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return data.tasks.map((t: any) => ({
        id: t.id,
        file: t.file,
        name: t.name,
        imageUrl: URL.createObjectURL(t.file),
        status: t.status,
        resultUrl: t.resultBlob ? URL.createObjectURL(t.resultBlob) : undefined,
        error: t.error
    }));
};

export const deleteArchivedBatch = async (id: string): Promise<void> => {
    const db = await getDb();
    const tx = db.transaction(STORE_HISTORY, 'readwrite');
    await tx.objectStore(STORE_HISTORY).delete(id);
    await tx.done;
};
