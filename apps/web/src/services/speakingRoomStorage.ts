export type RoomRecording = {
  id?: number;
  owner: string;
  createdAt: number;
  audio: Blob;
  runId?: string;
  topicTitle?: string;
  part?: number;
  overall?: number;
  durationSeconds?: number;
  turnsCount?: number;
  avgResponseSeconds?: number;
  examinerStyle?: "exam" | "coach";
  criterionFocus?: "all" | "FC" | "LR" | "GRA";
};

export type RoomRecordingMeta = Omit<RoomRecording, "id" | "owner" | "audio" | "createdAt" | "runId"> & {
  runId: string;
};

const DB_NAME = "aielts-speaking-room";
const DB_VERSION = 1;
const STORE_NAME = "recordings";
const OWNER_INDEX = "owner";

function openRoomRecordingsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const opening = indexedDB.open(DB_NAME, DB_VERSION);
    opening.onupgradeneeded = () => {
      const database = opening.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database
          .createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true })
          .createIndex(OWNER_INDEX, "owner");
      }
    };
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => resolve(opening.result);
  });
}

function recordingsRequest<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openRoomRecordingsDb().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, mode);
        const result = request(transaction.objectStore(STORE_NAME));
        transaction.oncomplete = () => {
          database.close();
          resolve(result.result);
        };
        transaction.onabort = () => {
          database.close();
          reject(transaction.error);
        };
        transaction.onerror = () => {
          database.close();
          reject(transaction.error);
        };
      }),
  );
}

export function saveRoomRecording(owner: string, audio: Blob, meta: RoomRecordingMeta) {
  const recording: RoomRecording = { owner, audio, createdAt: Date.now(), ...meta };
  return recordingsRequest("readwrite", (store) => store.add(recording));
}

export function listRoomRecordingsByOwner(owner: string): Promise<RoomRecording[]> {
  return recordingsRequest<RoomRecording[]>("readonly", (store) => store.index(OWNER_INDEX).getAll(owner));
}

export async function getRoomRecordingByRunId(owner: string, runId: string): Promise<RoomRecording | null> {
  if (typeof indexedDB === "undefined" || !owner || !runId) return null;
  try {
    const saved = await listRoomRecordingsByOwner(owner);
    return saved.find((item) => item.runId === runId) ?? null;
  } catch {
    return null;
  }
}

export function deleteRoomRecordingById(id: number): Promise<void> {
  return recordingsRequest("readwrite", (store) => store.delete(id)).then(() => undefined);
}

/** Xóa các bản ghi cũ chưa có kết quả chấm điểm (thiếu runId) của một tài khoản. */
export async function pruneUngradedRoomRecordingsByOwner(owner: string): Promise<void> {
  if (typeof indexedDB === "undefined" || !owner) return;
  const database = await openRoomRecordingsDb();
  if (!database.objectStoreNames.contains(STORE_NAME)) {
    database.close();
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const cursorRequest = store.index(OWNER_INDEX).openCursor(IDBKeyRange.only(owner));
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      const value = cursor.value as RoomRecording;
      if (!value.runId) {
        cursor.delete();
      }
      cursor.continue();
    };
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
  });
}

/** Xóa toàn bộ bản thu phòng luyện nói trong IndexedDB thuộc một tài khoản (actorId). */
export async function deleteRoomRecordingsByOwner(owner: string): Promise<void> {
  if (typeof indexedDB === "undefined" || !owner) return;
  const database = await openRoomRecordingsDb();
  if (!database.objectStoreNames.contains(STORE_NAME)) {
    database.close();
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const keysRequest = store.index(OWNER_INDEX).getAllKeys(owner);
    keysRequest.onsuccess = () => {
      for (const key of keysRequest.result) {
        store.delete(key);
      }
    };
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
  });
}
