import type { CustomIrSlot } from '../types/cubebaby';

const DB_NAME = 'orion-cube-studio-ir';
const DB_VERSION = 1;
const STORE_NAME = 'custom_irs';

interface PersistedIrRecord {
  slot: number;
  name: string;
  fileName: string;
  sampleRateOriginal: number;
  taps: number[];
  spectrumDb: number[];
  isCustomWav: boolean;
  minPhase?: boolean;
  energyKeptPct?: number;
  lengthMsOriginal?: number;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openIrDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha ao abrir banco local de IRs'));
  });
}

function toRecord(slotObj: CustomIrSlot): PersistedIrRecord {
  return {
    slot: slotObj.slot,
    name: slotObj.name,
    fileName: slotObj.fileName,
    sampleRateOriginal: slotObj.sampleRateOriginal,
    taps: Array.from(slotObj.taps),
    spectrumDb: Array.from(slotObj.spectrumDb),
    isCustomWav: true,
    minPhase: slotObj.minPhase,
    energyKeptPct: slotObj.energyKeptPct,
    lengthMsOriginal: slotObj.lengthMsOriginal,
  };
}

function fromRecord(rec: PersistedIrRecord): CustomIrSlot | null {
  if (
    !rec ||
    !Number.isInteger(rec.slot) ||
    rec.slot < 1 ||
    rec.slot > 8 ||
    !Array.isArray(rec.taps) ||
    rec.taps.length === 0
  ) {
    return null;
  }
  return {
    slot: rec.slot,
    name: String(rec.name || `IR ${rec.slot}`),
    fileName: String(rec.fileName || 'custom.wav'),
    sampleRateOriginal: Number(rec.sampleRateOriginal) || 48000,
    taps: Float32Array.from(rec.taps),
    spectrumDb: Array.isArray(rec.spectrumDb) ? rec.spectrumDb.slice(0, 32) : [],
    isCustomWav: true,
    minPhase: rec.minPhase,
    energyKeptPct: rec.energyKeptPct,
    lengthMsOriginal: rec.lengthMsOriginal,
  };
}

export async function loadCustomIrSlots(): Promise<CustomIrSlot[]> {
  if (!hasIndexedDb()) return [];
  let db: IDBDatabase | null = null;
  try {
    db = await openIrDb();
    return await new Promise<CustomIrSlot[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        const slots = list
          .map((item) => fromRecord(item as PersistedIrRecord))
          .filter((item): item is CustomIrSlot => item !== null);
        resolve(slots);
      };
      req.onerror = () => reject(req.error ?? new Error('Falha ao ler IRs salvos'));
    });
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

export async function saveCustomIrSlot(slotObj: CustomIrSlot): Promise<boolean> {
  if (!hasIndexedDb() || !slotObj.isCustomWav) return false;
  let db: IDBDatabase | null = null;
  try {
    db = await openIrDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(toRecord(slotObj));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error ?? new Error('Falha ao salvar IR local'));
    });
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export async function deleteCustomIrSlot(slot: number): Promise<boolean> {
  if (!hasIndexedDb() || !Number.isInteger(slot) || slot < 1 || slot > 8) return false;
  let db: IDBDatabase | null = null;
  try {
    db = await openIrDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error ?? new Error('Falha ao remover IR local'));
    });
  } catch {
    return false;
  } finally {
    db?.close();
  }
}
