import type { StudyNote } from "@/types";

const DB_NAME = "nu-troi-cache-v1";
const DB_VERSION = 1;
const STORE_NAME = "study_notes";

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getAllCachedStudyNotes(): Promise<Map<string, StudyNote>> {
  const result = new Map<string, StudyNote>();
  try {
    const db = await openCacheDb();
    if (!db) return result;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? (req.result as StudyNote[]) : [];
          for (const note of rows) {
            if (note && typeof note.id === "string") {
              result.set(note.id, note);
            }
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    db.close();
  } catch {
    // ignore IndexedDB failures (private mode / quota / SSR)
  }
  return result;
}

export async function putCachedStudyNotes(notes: StudyNote[]): Promise<void> {
  if (!notes.length) return;
  try {
    const db = await openCacheDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        for (const note of notes) {
          if (note && typeof note.id === "string") {
            store.put(note);
          }
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
    db.close();
  } catch {
    // ignore IndexedDB failures
  }
}

export async function putCachedStudyNote(note: StudyNote): Promise<void> {
  return putCachedStudyNotes([note]);
}

export async function deleteCachedStudyNote(id: string): Promise<void> {
  if (!id) return;
  try {
    const db = await openCacheDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
    db.close();
  } catch {
    // ignore IndexedDB failures
  }
}
