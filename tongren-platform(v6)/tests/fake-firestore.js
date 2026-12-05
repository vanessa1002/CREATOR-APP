// 測試用的假 Firestore／Storage（記憶體內）。只支援專案用到的功能：collection、doc、getDoc、getDocs、query＋where('==')、writeBatch、Storage 上傳。
function createFake() {
  const data = {}; // { col: { id: obj } }
  const col = c => (data[c] ||= {});
  const clone = o => JSON.parse(JSON.stringify(o));
  const snapDoc = (id, v) => ({ id, exists: () => v !== undefined, data: () => clone(v) });
  const sdk = {
    collection: (fs, name) => ({ type: 'col', name }),
    doc: (fs, name, id) => ({ type: 'doc', name, id }),
    where: (f, op, v) => ({ f, op, v }),
    query: (c, ...w) => ({ type: 'q', name: c.name, w }),
    async getDoc(r) { return snapDoc(r.id, col(r.name)[r.id]); },
    async getDocs(q) {
      const name = q.name, ws = q.w || []; sdk.stats.reads++;
      const arr = Object.entries(col(name)).filter(([, v]) => ws.every(w => v[w.f] === w.v)).map(([id, v]) => snapDoc(id, v));
      return { forEach: f => arr.forEach(f), size: arr.length };
    },
    writeBatch() {
      const ops = []; return {
        set: (r, v) => { if (v && JSON.stringify(v).includes('undefined')) throw new Error('undefined'); ops.push(() => { col(r.name)[r.id] = clone(v); }); },
        delete: r => ops.push(() => { delete col(r.name)[r.id]; }),
        async commit() { if (sdk.failNext) { const e = new Error('denied'); e.code = 'permission-denied'; sdk.failNext = false; throw e; } ops.forEach(f => f()); sdk.stats.commits++; }
      };
    },
    ref: (st, path) => ({ path }),
    async uploadBytes(r, blob) { sdk.files[r.path] = blob; },
    async getDownloadURL(r) { return 'https://firebasestorage.googleapis.com/v0/b/x/o/' + encodeURIComponent(r.path) + '?alt=media&token=t'; },
    stats: { reads: 0, commits: 0 }, files: {}, failNext: false
  };
  return { sdk, data, fs: {}, storage: {} };
}
if (typeof module !== 'undefined') module.exports = createFake;
