import type { Devotion } from "@/lib/types";

export type DownloadedDevotion = Pick<Devotion, "id" | "title" | "date" | "audioUrl" | "audioName"> & { bytes: Blob };
type StoredDownload = Omit<DownloadedDevotion, "bytes"> & { bytes: Blob | ArrayBuffer; contentType?: string };
const dbName = "shanah-devotion-downloads";
const storeName = "recordings";

async function operation<T>(mode: IDBTransactionMode, getRequest: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  if (typeof indexedDB === "undefined") throw new Error("Offline storage is unavailable on this device.");
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(storeName, mode);
      const request = getRequest(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
}

function restoreDownload(entry: StoredDownload): DownloadedDevotion {
  return {
    ...entry,
    bytes: entry.bytes instanceof Blob ? entry.bytes : new Blob([entry.bytes], { type: entry.contentType }),
  };
}

export const listDevotionDownloads = async () =>
  (await operation("readonly", (store) => store.getAll() as IDBRequest<StoredDownload[]>)).map(restoreDownload);
export async function getDevotionDownload(id: string) {
  const entry = await operation("readonly", (store) => store.get(id) as IDBRequest<StoredDownload | undefined>);
  return entry ? restoreDownload(entry) : undefined;
}
export const removeDevotionDownload = (id: string) => operation("readwrite", (store) => store.delete(id));

export async function downloadDevotionAudio(devotion: Devotion) {
  if (!devotion.audioUrl) throw new Error("This devotion has no recording.");
  const response = await fetch(devotion.audioUrl);
  if (!response.ok) throw new Error("The recording could not be downloaded.");
  const contentType = response.headers.get("content-type") ?? "";
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength || contentType.includes("text/html")) throw new Error("This recording could not be saved.");
  const { id, title, date, audioUrl, audioName } = devotion;
  await operation("readwrite", (store) => store.put({ id, title, date, audioUrl, audioName, bytes, contentType }));
  if ("serviceWorker" in navigator) {
    await navigator.serviceWorker.register("/devotions/offline/sw.js", { scope: "/devotions/offline/" }).catch(() => undefined);
  }
}
