const DB_NAME = 'ai-chess-coach';
const DB_VERSION = 1;
let databasePromise;

function openDatabase() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB is not available'));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('exercises')) db.createObjectStore('exercises', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Cannot open IndexedDB'));
    });
  }
  return databasePromise;
}

async function transact(storeName, mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const request = operation(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB operation failed'));
  });
}

export async function saveGame(game) {
  try { await transact('games', 'readwrite', (store) => store.put(game)); }
  catch { saveFallback('games', game.id, game); }
}

export async function getGames() {
  try {
    const rows = await transact('games', 'readonly', (store) => store.getAll());
    return (rows || []).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return Object.values(readFallback('games')).sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export async function saveSettings(settings) {
  try { await transact('settings', 'readwrite', (store) => store.put({ key: 'preferences', value: settings })); }
  catch { saveFallback('settings', 'preferences', settings); }
}

export async function getSettings() {
  try {
    const row = await transact('settings', 'readonly', (store) => store.get('preferences'));
    return row?.value || {};
  } catch { return readFallback('settings').preferences || {}; }
}

export async function saveExercise(exercise) {
  try { await transact('exercises', 'readwrite', (store) => store.put(exercise)); }
  catch { saveFallback('exercises', exercise.id, exercise); }
}

export async function getExercises() {
  try { return (await transact('exercises', 'readonly', (store) => store.getAll())) || []; }
  catch { return Object.values(readFallback('exercises')); }
}

function readFallback(name) {
  try { return JSON.parse(localStorage.getItem(`acc-${name}`) || '{}'); }
  catch { return {}; }
}
function saveFallback(name, key, value) {
  const current = readFallback(name);
  current[key] = value;
  localStorage.setItem(`acc-${name}`, JSON.stringify(current));
}
