// One book per browser profile. Switching books replaces the previous file.
// This is an optional optimization. Private browsing and quota errors must
// never prevent the reader from fetching a range from the Worker.
let database: Promise<IDBDatabase> | undefined;

function openCache() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("cozy-study-pdf", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("ranges");
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject(new Error("cache unavailable"));
  });
}

export async function cachedRange(book: string, start: number, length: number) {
  try {
    const db = await openCache();
    return await new Promise<Uint8Array | undefined>(resolve => {
      const tx = db.transaction("ranges");
      const store = tx.objectStore("ranges");
      const owner = store.get("book");
      const range = store.get(start);
      tx.onabort = () => resolve(undefined);
      tx.oncomplete = () => {
        const bytes = range.result;
        resolve(owner.result === book && bytes instanceof Uint8Array && bytes.length === length
          ? bytes : undefined);
      };
    });
  } catch {
    return undefined;
  }
}

export async function saveRange(book: string, start: number, bytes: Uint8Array) {
  try {
    const db = await openCache();
    const tx = db.transaction("ranges", "readwrite");
    const store = tx.objectStore("ranges");
    const owner = store.get("book");
    owner.onsuccess = () => {
      if (owner.result !== book) {
        store.clear();
        store.put(book, "book");
      }
      store.put(bytes, start);
    };
  } catch {
    // Memory caching still works.
  }
}
