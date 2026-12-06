import { SavedMapBookmark, VaultDocument } from '../types';

const DB_NAME = 'govease_citizen_vault_v1';
const DB_VERSION = 1;
const STORE_DOCS = 'vault_documents';
const STORE_BOOKMARKS = 'map_bookmarks';
const LS_DOCS_FALLBACK = 'govease_vault_docs_fallback';
const LS_BOOKMARKS_FALLBACK = 'govease_map_bookmarks_fallback';

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_DOCS)) {
          db.createObjectStore(STORE_DOCS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_BOOKMARKS)) {
          db.createObjectStore(STORE_BOOKMARKS, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadVaultDocuments(
  seedDocs: VaultDocument[]
): Promise<VaultDocument[]> {
  const db = await openVaultDb();
  if (!db) {
    try {
      const raw = window.localStorage.getItem(LS_DOCS_FALLBACK);
      if (raw) {
        const parsed = JSON.parse(raw) as VaultDocument[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return seedDocs;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DOCS, 'readonly');
      const req = tx.objectStore(STORE_DOCS).getAll();
      req.onsuccess = () => {
        const items = req.result as VaultDocument[];
        if (items && items.length > 0) {
          resolve(items);
        } else {
          // Seed initial records once into IndexedDB
          void saveAllVaultDocuments(seedDocs);
          resolve(seedDocs);
        }
      };
      req.onerror = () => resolve(seedDocs);
    } catch {
      resolve(seedDocs);
    }
  });
}

export async function saveAllVaultDocuments(docs: VaultDocument[]): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    try {
      window.localStorage.setItem(LS_DOCS_FALLBACK, JSON.stringify(docs));
    } catch {
      // ignore quota error in fallback
    }
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DOCS, 'readwrite');
      const store = tx.objectStore(STORE_DOCS);
      store.clear();
      docs.forEach((doc) => store.put(doc));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function putVaultDocument(doc: VaultDocument): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    try {
      const raw = window.localStorage.getItem(LS_DOCS_FALLBACK);
      const list = raw ? (JSON.parse(raw) as VaultDocument[]) : [];
      const next = [doc, ...list.filter((d) => d.id !== doc.id)];
      window.localStorage.setItem(LS_DOCS_FALLBACK, JSON.stringify(next));
    } catch {
      // ignore
    }
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DOCS, 'readwrite');
      tx.objectStore(STORE_DOCS).put(doc);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteVaultDocument(id: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    try {
      const raw = window.localStorage.getItem(LS_DOCS_FALLBACK);
      const list = raw ? (JSON.parse(raw) as VaultDocument[]) : [];
      window.localStorage.setItem(
        LS_DOCS_FALLBACK,
        JSON.stringify(list.filter((d) => d.id !== id))
      );
    } catch {
      // ignore
    }
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DOCS, 'readwrite');
      tx.objectStore(STORE_DOCS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadMapBookmarks(): Promise<SavedMapBookmark[]> {
  const db = await openVaultDb();
  if (!db) {
    try {
      const raw = window.localStorage.getItem(LS_BOOKMARKS_FALLBACK);
      return raw ? (JSON.parse(raw) as SavedMapBookmark[]) : [];
    } catch {
      return [];
    }
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BOOKMARKS, 'readonly');
      const req = tx.objectStore(STORE_BOOKMARKS).getAll();
      req.onsuccess = () => resolve((req.result as SavedMapBookmark[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function putMapBookmark(bookmark: SavedMapBookmark): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    try {
      const list = await loadMapBookmarks();
      const next = [bookmark, ...list.filter((b) => b.id !== bookmark.id)];
      window.localStorage.setItem(LS_BOOKMARKS_FALLBACK, JSON.stringify(next));
    } catch {
      // ignore
    }
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BOOKMARKS, 'readwrite');
      tx.objectStore(STORE_BOOKMARKS).put(bookmark);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteMapBookmark(id: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    try {
      const list = await loadMapBookmarks();
      window.localStorage.setItem(
        LS_BOOKMARKS_FALLBACK,
        JSON.stringify(list.filter((b) => b.id !== id))
      );
    } catch {
      // ignore
    }
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BOOKMARKS, 'readwrite');
      tx.objectStore(STORE_BOOKMARKS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface StorageStats {
  usedBytes: number;
  quotaBytes: number;
  engine: 'IndexedDB (High-Capacity)' | 'LocalStorage Fallback';
}

export async function getBrowserStorageStats(
  docs: VaultDocument[]
): Promise<StorageStats> {
  const docBytes = docs.reduce((acc, d) => acc + (d.sizeBytes || 0), 0);
  const hasIdb = typeof window !== 'undefined' && 'indexedDB' in window;
  if (
    typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.estimate === 'function'
  ) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: Math.max(docBytes, est.usage ?? docBytes),
        quotaBytes: est.quota ?? 500 * 1024 * 1024,
        engine: hasIdb ? 'IndexedDB (High-Capacity)' : 'LocalStorage Fallback',
      };
    } catch {
      // fallback
    }
  }
  return {
    usedBytes: docBytes,
    quotaBytes: 250 * 1024 * 1024,
    engine: hasIdb ? 'IndexedDB (High-Capacity)' : 'LocalStorage Fallback',
  };
}
