// Save and load (design: basic save/load moved up to Stage 2). The game state is plain JSON, so a save
// is the state plus a small header, stored in IndexedDB. Every storage call is wrapped in try/catch:
// if the browser blocks storage, the game still runs, it just cannot save.

import { migrateBuildings, type GameState } from '../sim';

export const SAVE_FORMAT = 'daulat-save';
/** 2 = rework 3a buildings (version 1 saves are migrated on load). */
export const SAVE_VERSION = 2;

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
}

export function makeSave(state: GameState, savedAt = new Date().toISOString(), speed?: number): SaveFile {
  if (!state.player) throw new Error('Only a game with a player can be saved');
  const save: SaveFile = { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt, player: state.player, day: state.day, state };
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
export function saveFromJson(json: string): SaveFile {
  const data = JSON.parse(json) as Partial<SaveFile>;
  if (!data || data.format !== SAVE_FORMAT) throw new Error('Not a Daulat save');
  if (typeof data.version !== 'number' || data.version > SAVE_VERSION) throw new Error('This save comes from a newer version of the game');
  const s = data.state as GameState | undefined;
  if (!s || s.version !== 2 || typeof s.day !== 'number' || !s.countries || !Array.isArray(s.provinces)) throw new Error('The save is damaged');
  if (!s.player || !s.countries[s.player]) throw new Error('The save has no player country');
  if (!Array.isArray(s.orders)) s.orders = [];
  // Rework 3a: five infrastructure kinds, building levels and project levels for older saves.
  migrateBuildings(s);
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
    const info: SaveInfo = { savedAt: save.savedAt, player: save.player, day: save.day };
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
}

/** Small header of the saved game (for the menu), or null when there is none. */
export async function saveInfo(): Promise<SaveInfo | null> {
  try {
    return (await run<SaveInfo | undefined>('readonly', (s) => s.get(SLOT + ':info'))) ?? null;
  } catch {
    return null;
  }
}

/** Loads the saved game, or null when there is none (or storage is blocked or the save is damaged). */
export async function loadGame(): Promise<SaveFile | null> {
  try {
    const json = await run<string | undefined>('readonly', (s) => s.get(SLOT));
    return json ? saveFromJson(json) : null;
  } catch (err) {
    console.warn('Could not load the saved game:', err);
    return null;
  }
}
