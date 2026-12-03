async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('dunnas-demo-files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function putDemoFile(key: string, file: Blob) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').put(file, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
export async function getDemoFile(key: string) {
  const db = await database();
  return new Promise<Blob>((resolve, reject) => {
    const tx = db.transaction('files', 'readonly');
    const r = tx.objectStore('files').get(key);
    r.onsuccess = () => {
      db.close();
      r.result ? resolve(r.result) : reject(new Error('Arquivo não encontrado neste navegador.'));
    };
    r.onerror = () => {
      db.close();
      reject(r.error);
    };
  });
}
