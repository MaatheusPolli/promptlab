// IndexedDB mínimo em memória, apenas com o que o StorageService usa.
const request = (compute) => {
  const req = {};
  queueMicrotask(() => {
    try {
      req.result = compute();
      req.onsuccess?.({ target: req });
    } catch (error) {
      req.error = error;
      req.onerror?.({ target: req });
    }
  });
  return req;
};

const makeStore = (data, keyPath) => ({
  put: value => request(() => { data.set(value[keyPath], value); return value[keyPath]; }),
  add: value => request(() => {
    if (data.has(value[keyPath])) throw new Error('duplicado');
    data.set(value[keyPath], value);
    return value[keyPath];
  }),
  get: key => request(() => data.get(key)),
  getAll: () => request(() => [...data.values()]),
  delete: key => request(() => { data.delete(key); }),
  index: field => ({
    getAll: range => request(() => [...data.values()].filter(v => v[field] === range.only)),
    openCursor: (_range, direction) => {
      const items = [...data.values()].sort((a, b) => a[field] - b[field]);
      if (direction === 'prev') items.reverse();
      const req = {};
      let i = 0;
      const step = () => queueMicrotask(() => {
        req.result = i < items.length ? { value: items[i++], continue: step } : null;
        req.onsuccess?.({ target: req });
      });
      step();
      return req;
    }
  })
});

export function installFakeIndexedDB() {
  const stores = new Map();
  const db = {
    objectStoreNames: { contains: name => stores.has(name) },
    createObjectStore: (name, { keyPath }) => {
      stores.set(name, { data: new Map(), keyPath });
      return { createIndex() {} };
    },
    transaction: names => ({
      objectStoreNames: names,
      objectStore: name => makeStore(stores.get(name).data, stores.get(name).keyPath)
    })
  };
  globalThis.IDBKeyRange = { only: value => ({ only: value }) };
  globalThis.indexedDB = {
    open: () => {
      const req = {};
      queueMicrotask(() => {
        req.result = db;
        req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      });
      return req;
    }
  };
}
