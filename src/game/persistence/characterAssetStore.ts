export interface DetectedAnimationClips {
  idle: string | null;
  walk: string | null;
  run: string | null;
  jump: string | null;
  allNames: string[];
}

export interface StoredCharacterAsset {
  id: 'active-eva-character';
  fileName: string;
  byteSize: number;
  buffer: ArrayBuffer;
  yawOffsetDeg: number;
  scaleMultiplier: number;
  detectedClips: DetectedAnimationClips;
  savedAt: number;
}

export interface CustomCharacterSummary {
  fileName: string;
  byteSize: number;
  yawOffsetDeg: number;
  scaleMultiplier: number;
  detectedClips: DetectedAnimationClips;
  savedAt: number;
}

export const MAX_GLB_FILE_BYTES = 45 * 1024 * 1024; // 45 MB browser memory guard

const ASSETS_DB_NAME = 'interstellar_assets_db';
const ASSETS_DB_VERSION = 1;
const CHARACTER_STORE = 'eva_characters';
const ACTIVE_KEY = 'active-eva-character';

function openAssetsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(ASSETS_DB_NAME, ASSETS_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CHARACTER_STORE)) {
        db.createObjectStore(CHARACTER_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open custom asset store.'));
  });
}

export function summarizeCharacterAsset(
  asset: StoredCharacterAsset | null,
): CustomCharacterSummary | null {
  if (!asset) return null;
  return {
    fileName: asset.fileName,
    byteSize: asset.byteSize,
    yawOffsetDeg: asset.yawOffsetDeg,
    scaleMultiplier: asset.scaleMultiplier,
    detectedClips: asset.detectedClips,
    savedAt: asset.savedAt,
  };
}

export async function loadCustomCharacterAsset(): Promise<StoredCharacterAsset | null> {
  try {
    const db = await openAssetsDB();
    const record = await new Promise<StoredCharacterAsset | undefined>((resolve, reject) => {
      const tx = db.transaction(CHARACTER_STORE, 'readonly');
      const req = tx.objectStore(CHARACTER_STORE).get(ACTIVE_KEY);
      req.onsuccess = () => resolve(req.result as StoredCharacterAsset | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!record || !(record.buffer instanceof ArrayBuffer) || record.buffer.byteLength === 0) {
      return null;
    }
    return {
      ...record,
      yawOffsetDeg: typeof record.yawOffsetDeg === 'number' ? record.yawOffsetDeg : 0,
      scaleMultiplier:
        typeof record.scaleMultiplier === 'number' && Number.isFinite(record.scaleMultiplier)
          ? Math.min(1.5, Math.max(0.7, record.scaleMultiplier))
          : 1.0,
      detectedClips: record.detectedClips ?? {
        idle: null,
        walk: null,
        run: null,
        jump: null,
        allNames: [],
      },
    };
  } catch {
    return null;
  }
}

export async function saveCustomCharacterAsset(asset: StoredCharacterAsset): Promise<void> {
  const db = await openAssetsDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHARACTER_STORE, 'readwrite');
      tx.objectStore(CHARACTER_STORE).put(asset, ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save GLB model to IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

export async function updateCustomCharacterTransform(
  yawOffsetDeg: number,
  scaleMultiplier: number,
): Promise<StoredCharacterAsset | null> {
  const existing = await loadCustomCharacterAsset();
  if (!existing) return null;
  const updated: StoredCharacterAsset = {
    ...existing,
    yawOffsetDeg: ((yawOffsetDeg % 360) + 360) % 360,
    scaleMultiplier: Math.min(1.5, Math.max(0.7, Number(scaleMultiplier.toFixed(2)))),
    savedAt: Date.now(),
  };
  await saveCustomCharacterAsset(updated);
  return updated;
}

export async function clearCustomCharacterAsset(): Promise<void> {
  try {
    const db = await openAssetsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHARACTER_STORE, 'readwrite');
      tx.objectStore(CHARACTER_STORE).delete(ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}
