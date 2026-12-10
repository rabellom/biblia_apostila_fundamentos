let database;

function inkDatabase() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('verbo-ink', 1);
    request.onupgradeneeded = () => {
      const pages = request.result.createObjectStore('pages', { keyPath: 'id' });
      pages.createIndex('book', 'book');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => { database = null; throw error; });
  return database;
}

async function transact(mode, operation) {
  const db = await inkDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('pages', mode);
    const result = operation(transaction.objectStore('pages'));
    transaction.oncomplete = () => resolve(result.result);
    transaction.onabort = () => reject(transaction.error || new Error('Anotação não salva.'));
    transaction.onerror = () => reject(transaction.error);
  });
}

export const getInkPage = (id) => transact('readonly', (store) => store.get(id));
export const getInkBook = (book) => transact('readonly', (store) => store.index('book').getAll(book));
export const writeInkPage = (page) => transact('readwrite', (store) => store.put(page));
