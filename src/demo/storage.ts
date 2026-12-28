export interface DemoStorage {
  get: <T>(key: string) => Promise<T | undefined>;
  set: (key: string, value: unknown) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Błąd pamięci przeglądarki.'));
  });
}

/** IndexedDB, bo obraz podkładu nie zmieściłby się w localStorage. */
export function browserStorage(): DemoStorage {
  const open = indexedDB.open('flooratlas-demo', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('data');
  const db = result(open);
  const store = async (mode: IDBTransactionMode) => (await db).transaction('data', mode).objectStore('data');
  return {
    get: async (key) => result((await store('readonly')).get(key)),
    set: async (key, value) => void (await result((await store('readwrite')).put(value, key))),
    delete: async (key) => void (await result((await store('readwrite')).delete(key)))
  };
}

export function memoryStorage(): DemoStorage {
  const data = new Map<string, unknown>();
  return {
    get: async <T>(key: string) => structuredClone(data.get(key)) as T | undefined,
    set: async (key, value) => void data.set(key, structuredClone(value)),
    delete: async (key) => void data.delete(key)
  };
}
