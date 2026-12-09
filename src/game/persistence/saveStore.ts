import { DEFAULT_UPGRADE_LEVELS, UpgradeLevels } from '../../data/upgrades';
import type { ShipClassId } from '../../data/ships';

export type DiscoveryCategory =
  | 'Geological'
  | 'Water & Ice'
  | 'Mineral'
  | 'Atmospheric'
  | 'Space Phenomena'
  | 'Historical Mission'
  | 'Habitability';

export interface DiscoveryEntry {
  id: string;
  bodyId: string;
  bodyName: string;
  title: string;
  category: DiscoveryCategory;
  classification: string;
  summary: string;
  xpAwarded: number;
  creditsAwarded: number;
  timestamp: number;
}

export interface SpecimenSample {
  id: string;
  bodyId: string;
  bodyName: string;
  name: string;
  category: DiscoveryCategory;
  composition: string;
  massKg: number;
  valueCredits: number;
  valueXP: number;
  analyzed: boolean;
  analysisReport: string;
  collectedAt: number;
}

export interface CapturedPhoto {
  id: string;
  bodyId: string;
  bodyName: string;
  caption: string;
  dataUrl: string;
  timestamp: number;
}

export interface GameSaveState {
  version: number;
  xp: number;
  credits: number;
  fuel: number;
  hullIntegrity: number;
  survivalMode: boolean;
  ownedShipIds: ShipClassId[];
  activeShipId: ShipClassId;
  visitedSystemIds: string[];
  visitedBodyIds: string[];
  landedBodyIds: string[];
  visitedProbeIds: string[];
  roverDrivenBodyIds: string[];
  heliopauseCrossed: boolean;
  stationDockCount: number;
  spaceCityDockCount: number;
  activeMissionId: string;
  claimedMissionIds: string[];
  discoveries: DiscoveryEntry[];
  samples: SpecimenSample[];
  photos: CapturedPhoto[];
  upgrades: UpgradeLevels;
  lastSavedAt: number;
}

export const INITIAL_GAME_SAVE: GameSaveState = {
  version: 2,
  xp: 0,
  credits: 240,
  fuel: 100,
  hullIntegrity: 100,
  survivalMode: true,
  ownedShipIds: ['explorer-shuttle'],
  activeShipId: 'explorer-shuttle',
  visitedSystemIds: ['sol'],
  visitedBodyIds: ['earth'],
  landedBodyIds: [],
  visitedProbeIds: [],
  roverDrivenBodyIds: [],
  heliopauseCrossed: false,
  stationDockCount: 0,
  spaceCityDockCount: 0,
  activeMissionId: 'lunar-pioneer',
  claimedMissionIds: [],
  discoveries: [],
  samples: [],
  photos: [],
  upgrades: { ...DEFAULT_UPGRADE_LEVELS },
  lastSavedAt: Date.now(),
};

const DB_NAME = 'interstellar_explorer_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const SAVE_KEY = 'primary_profile';
const LS_FALLBACK_KEY = 'interstellar_explorer_save_v1';

function openSaveDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function hydrateSave(raw: Partial<GameSaveState> | null | undefined): GameSaveState {
  if (!raw || typeof raw !== 'object') {
    return { ...INITIAL_GAME_SAVE, upgrades: { ...DEFAULT_UPGRADE_LEVELS } };
  }
  const ownedShipIds: ShipClassId[] =
    Array.isArray(raw.ownedShipIds) && raw.ownedShipIds.length > 0
      ? (Array.from(new Set(['explorer-shuttle', ...raw.ownedShipIds])) as ShipClassId[])
      : ['explorer-shuttle'];
  const activeShipId: ShipClassId =
    raw.activeShipId && ownedShipIds.includes(raw.activeShipId)
      ? raw.activeShipId
      : 'explorer-shuttle';

  return {
    ...INITIAL_GAME_SAVE,
    ...raw,
    ownedShipIds,
    activeShipId,
    visitedSystemIds:
      Array.isArray(raw.visitedSystemIds) && raw.visitedSystemIds.length > 0
        ? Array.from(new Set(['sol', ...raw.visitedSystemIds]))
        : ['sol'],
    spaceCityDockCount: typeof raw.spaceCityDockCount === 'number' ? raw.spaceCityDockCount : 0,
    upgrades: {
      ...DEFAULT_UPGRADE_LEVELS,
      ...(raw.upgrades ?? {}),
    },
    visitedBodyIds: Array.isArray(raw.visitedBodyIds) && raw.visitedBodyIds.length > 0 ? raw.visitedBodyIds : ['earth'],
    landedBodyIds: Array.isArray(raw.landedBodyIds) ? raw.landedBodyIds : [],
    visitedProbeIds: Array.isArray(raw.visitedProbeIds) ? raw.visitedProbeIds : [],
    roverDrivenBodyIds: Array.isArray(raw.roverDrivenBodyIds) ? raw.roverDrivenBodyIds : [],
    claimedMissionIds: Array.isArray(raw.claimedMissionIds) ? raw.claimedMissionIds : [],
    discoveries: Array.isArray(raw.discoveries) ? raw.discoveries : [],
    samples: Array.isArray(raw.samples) ? raw.samples : [],
    photos: Array.isArray(raw.photos) ? raw.photos : [],
  };
}

export async function loadGameSave(): Promise<GameSaveState> {
  try {
    const db = await openSaveDB();
    const record = await new Promise<Partial<GameSaveState> | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(SAVE_KEY);
      req.onsuccess = () => resolve(req.result as Partial<GameSaveState> | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record) return hydrateSave(record);
  } catch {
    // Fall back to localStorage below
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) return hydrateSave(JSON.parse(raw) as Partial<GameSaveState>);
  } catch {
    // Ignore storage read failure
  }

  return hydrateSave(null);
}

export async function persistGameSave(state: GameSaveState): Promise<void> {
  const payload: GameSaveState = { ...state, lastSavedAt: Date.now() };
  try {
    const db = await openSaveDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback to localStorage (strip oversized photos if needed)
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(payload));
    } catch {
      try {
        const compact = { ...payload, photos: payload.photos.slice(0, 6) };
        localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(compact));
      } catch {
        // Ignore quota failure
      }
    }
  }
}

export async function clearGameSave(): Promise<void> {
  try {
    const db = await openSaveDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    // Ignore
  }
}
