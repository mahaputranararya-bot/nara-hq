// Save and load (design: basic save/load moved up to Stage 2). The game state is plain JSON, so a save
// is the state plus a small header, stored in IndexedDB. Every storage call is wrapped in try/catch:
// if the browser blocks storage, the game still runs, it just cannot save.

import { migrateBuildings, politicsDepth, resources, type GameState } from '../sim';

export const SAVE_FORMAT = 'daulat-save';
/**
 * 2 = rework 3a buildings (version 1 saves are migrated on load).
 * 3 = rework 4b fair provinces (2,711 provinces with new ids): saves before version 3 cannot load.
 * 4 = rework 5b resource sites (version 3 saves are migrated on load: sites start at their data levels and
 *     production on the loaded day stays the same).
 * 5 = rework 6a politics depth (government types, factions, demands; version 3-4 saves are migrated on
 *     load: each country gets its start type from its old government type).
 * 6 = rework 7a real sea areas (version 3-5 saves are migrated on load: fleets move from the old circle
 *     zones to the nearest real sea area; see navair.migrateSeaAreas in main.ts).
 * 7 = rework 7c air regions (version 3-6 saves are migrated on load: air regions are added, defending wings
 *     guard their base's region and attacking wings fly over a front region; see navair.migrateAirRegions).
 * 8 = rework 9 missiles (version 3-7 saves are migrated on load: estimated stocks, plants and air-defence sites
 *     are added from the loaded day; see missiles.ensureMissiles in main.ts).
 */
export const SAVE_VERSION = 8;
/** Oldest save version this game can still read (province ids changed in version 3). */
export const MIN_SAVE_VERSION = 3;

/** Shown in the menu when the saved game comes from before the new province map. */
export const OLD_SAVE_MESSAGE =
  'Your saved game is from before the new province map (Dec 2026), so it cannot load. Please start a new game.';

/** The save cannot be read by this version of the game (the message is for the player). */
export class SaveLoadError extends Error {}

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: string;
  player: string;
  /** Game day at the time of saving (for the menu's "Continue" label). */
  day: number;
  /** Game speed (1-5) when saved; restored on Continue. Older saves do not have it. */
  speed?: number;
  state: GameState;
  /** Number of provinces in the map the game was saved with (version 3+). */
  provinces?: number;
}

export function makeSave(state: GameState, savedAt = new Date().toISOString(), speed?: number): SaveFile {
  if (!state.player) throw new Error('Only a game with a player can be saved');
  const save: SaveFile = { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt, player: state.player, day: state.day, state, provinces: state.provinces.length };
  if (speed !== undefined) save.speed = speed;
  return save;
}

/** The saved speed as a valid 1-5 value (2, normal, when missing or invalid). */
export function savedSpeed(save: Pick<SaveFile, 'speed'>): 1 | 2 | 3 | 4 | 5 {
  const v = Math.round(Number(save.speed));
  return v >= 1 && v <= 5 ? (v as 1 | 2 | 3 | 4 | 5) : 2;
}

/** Turns a save into text (a deep copy: the running game can carry on while it is stored). */
export function saveToJson(save: SaveFile): string {
  return JSON.stringify(save);
}

/** Reads a save back; throws a readable error when the file is not a Daulat save. */
export function saveFromJson(json: string, provinceCount?: number): SaveFile {
  const data = JSON.parse(json) as Partial<SaveFile>;
  if (!data || data.format !== SAVE_FORMAT) throw new SaveLoadError('Not a Daulat save');
  if (typeof data.version !== 'number' || data.version > SAVE_VERSION) throw new SaveLoadError('This save comes from a newer version of the game');
  if (data.version < MIN_SAVE_VERSION) throw new SaveLoadError(OLD_SAVE_MESSAGE);
  if (provinceCount !== undefined && Array.isArray(data.state?.provinces) && data.state.provinces.length !== provinceCount)
    throw new SaveLoadError(OLD_SAVE_MESSAGE);
  const s = data.state as GameState | undefined;
  if (!s || s.version !== 2 || typeof s.day !== 'number' || !s.countries || !Array.isArray(s.provinces)) throw new Error('The save is damaged');
  if (!s.player || !s.countries[s.player]) throw new Error('The save has no player country');
  if (!Array.isArray(s.orders)) s.orders = [];
  // Rework 3a: five infrastructure kinds, building levels and project levels for older saves.
  migrateBuildings(s);
  // Rework 5b: resource sites for saves from before them.
  resources.ensureSites(s);
  // Rework 6a: government types and factions for saves from before them.
  politicsDepth.ensureDepth(s);
  return data as SaveFile;
}

// ---------------------------------------------------------------- IndexedDB

const DB_NAME = 'daulat';
const STORE = 'saves';
const SLOT = 'main';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB in this browser'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open storage'));
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result as T);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('Storage error'));
        };
      }),
  );
}

/** Stores the game. Returns null on success, or the reason it failed. */
export async function storeGame(state: GameState, speed?: number): Promise<string | null> {
  try {
    const save = makeSave(state, undefined, speed);
    const json = saveToJson(save);
    const info: SaveInfo = { savedAt: save.savedAt, player: save.player, day: save.day, version: save.version };
    await run('readwrite', (s) => {
      s.put(info, SLOT + ':info');
      return s.put(json, SLOT);
    });
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

export interface SaveInfo {
  savedAt: string;
  player: string;
  day: number;
  /** Save version (missing in saves before version 3). */
  version?: number;
}

/** True when the saved game can be loaded by this version (false = made before the new province map). */
export function saveInfoLoadable(info: SaveInfo): boolean {
  return typeof info.version === 'number' && info.version >= MIN_SAVE_VERSION && info.version <= SAVE_VERSION;
}

/** Small header of the saved game (for the menu), or null when there is none. */
export async function saveInfo(): Promise<SaveInfo | null> {
  try {
    return (await run<SaveInfo | undefined>('readonly', (s) => s.get(SLOT + ':info'))) ?? null;
  } catch {
    return null;
  }
}

/**
 * Loads the saved game: the save, or null when there is none or storage is blocked, or `{ error }` with a
 * message for the player when the save cannot be read (old map, newer version, damaged).
 */
export async function loadGame(provinceCount?: number): Promise<SaveFile | { error: string } | null> {
  let json: string | undefined;
  try {
    json = await run<string | undefined>('readonly', (s) => s.get(SLOT));
  } catch (err) {
    console.warn('Could not open the saved game:', err);
    return null;
  }
  if (!json) return null;
  try {
    return saveFromJson(json, provinceCount);
  } catch (err) {
    console.warn('Could not load the saved game:', err);
    return { error: err instanceof SaveLoadError ? err.message : 'The saved game is damaged and cannot be loaded. Please start a new game.' };
  }
}
