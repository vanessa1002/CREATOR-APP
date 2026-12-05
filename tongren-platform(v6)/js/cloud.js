/* 雲端同步層（Firestore＋Storage）。
 * 作法：資料層（data.js）仍在記憶體裡的 db 物件上運作；這裡負責
 *   1) load：依身分用符合安全規則的查詢把資料載入 db；
 *   2) flush：每次修改後，比對「上次同步」與「現在」，把有變動的文件一次批次寫回 Firestore（或刪除）；
 *   3) upload：把圖片傳到 Firebase Storage，回傳下載網址。
 * SDK 函式由外部傳入（sdk），所以可以在 Node 用假的 Firestore 測試。 */
(function (g) {
'use strict';
const COLS = ['users', 'circles', 'works', 'series', 'chapters', 'comments', 'reactions', 'follows', 'invites', 'reports', 'highlights'];
const clean = o => JSON.parse(JSON.stringify(o)); // 去掉 undefined（Firestore 不接受）
const stable = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v)) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);

// 記憶體 db → 各集合的文件（id → 內容）
function toDocs(db, adminUid) {
  const d = {}; COLS.forEach(c => { d[c] = {}; });
  const worksById = Object.fromEntries(db.works.map(w => [w.id, w])), seriesById = Object.fromEntries(db.series.map(s => [s.id, s]));
  for (const u of Object.values(db.users)) { const x = clean(u); if (u.id === adminUid) x.role = 'member'; d.users[u.id] = x; } // 管理員身分來自 admins/{uid}，不寫進使用者文件
  db.circles.forEach((name, i) => { d.circles[name] = { name, order: i }; });
  for (const w of db.works) d.works[w.id] = clean(w);
  for (const s of db.series) d.series[s.id] = clean({ ...s, removed: !!s.removed });
  for (const c of db.chapters) d.chapters[c.id] = clean({ ...c, authorId: (seriesById[c.seriesId] || {}).authorId });
  for (const c of db.comments) d.comments[c.id] = clean({ ...c, workAuthorId: (worksById[c.workId] || {}).authorId });
  for (const r of db.reactions) d.reactions[`${r.workId}_${r.userId}_${r.type}`] = clean({ ...r, workAuthorId: (worksById[r.workId] || {}).authorId });
  for (const f of db.follows) d.follows[`${f.f}_${f.a}`] = { f: f.f, a: f.a };
  for (const i of db.invites) d.invites[i.code] = clean(i);
  for (const r of db.reports) d.reports[r.id] = clean(r);
  for (const h of db.highlights) d.highlights[h.id] = clean(h);
  return d;
}
// 各集合的文件 → 記憶體 db
function fromDocs(d, adminUid) {
  const vals = c => Object.values(d[c] || {}), strip = (o, ...ks) => { const x = { ...o }; ks.forEach(k => delete x[k]); return x; };
  const db = { users: {}, circles: vals('circles').sort((a, b) => a.order - b.order).map(c => c.name), works: vals('works'), series: vals('series'), chapters: vals('chapters').map(c => strip(c, 'authorId')),
    comments: vals('comments').map(c => strip(c, 'workAuthorId')), reactions: vals('reactions').map(r => strip(r, 'workAuthorId')), follows: vals('follows'), invites: vals('invites'), reports: vals('reports'), highlights: vals('highlights') };
  for (const u of vals('users')) db.users[u.id] = { ...u };
  if (adminUid && db.users[adminUid]) db.users[adminUid].role = 'admin';
  return db;
}
const snapOf = docs => { const s = {}; for (const c of COLS) { s[c] = {}; for (const [id, v] of Object.entries(docs[c])) s[c][id] = stable(v); } return s; };
const friendly = e => {
  const c = e && e.code || '';
  if (c.includes('permission-denied')) return new Error('沒有權限執行這個操作（帳號權限不足，或資料已被他人更動），畫面已重新載入最新資料');
  if (c.includes('unavailable') || c.includes('network')) return new Error('網路連線失敗，請稍後再試');
  if (c.includes('resource-exhausted')) return new Error('已超過 Firebase 的使用額度，請稍後再試');
  return new Error('雲端儲存失敗：' + (c || (e && e.message) || e));
};

function create({ sdk, fs, storage, getDb, setDb, getSess }) {
  let snap = snapOf(toDocs({ users: {}, circles: [], works: [], series: [], chapters: [], comments: [], reactions: [], follows: [], invites: [], reports: [], highlights: [] }, null)), adminUid = null, queue = Promise.resolve();
  const W = sdk.where;
  const run = (col, ...cs) => sdk.getDocs(cs.length ? sdk.query(sdk.collection(fs, col), ...cs) : sdk.collection(fs, col));

  const diff = () => { // 目前記憶體與上次同步之間有哪些文件變動
    const cur = toDocs(getDb(), adminUid), ops = [];
    for (const c of COLS) {
      for (const [id, v] of Object.entries(cur[c])) if (snap[c][id] !== stable(v)) ops.push(['set', c, id, v]);
      for (const id of Object.keys(snap[c])) if (!(id in cur[c])) ops.push(['del', c, id]);
    }
    return { cur, ops };
  };
  // soft=true（定期更新）：若載入期間本機又有未寫回的修改，放棄這次載入，避免蓋掉剛做的修改
  async function load(uid, soft) {
    const prevAdmin = adminUid; adminUid = null;
    if (uid) { try { const a = await sdk.getDoc(sdk.doc(fs, 'admins', uid)); if (a.exists()) adminUid = uid; } catch (e) { /* 不是管理員 */ } }
    const jobs = { users: [run('users')], circles: [run('circles')], comments: [run('comments')], reactions: [run('reactions')] };
    if (adminUid) Object.assign(jobs, { works: [run('works')], series: [run('series')], chapters: [run('chapters')], invites: [run('invites')], reports: [run('reports')] });
    else Object.assign(jobs, { works: [run('works', W('status', '==', 'active'))], series: [run('series', W('removed', '==', false))], chapters: [run('chapters', W('status', '==', 'published'))] });
    if (uid) {
      if (!adminUid) { jobs.works.push(run('works', W('authorId', '==', uid))); jobs.series.push(run('series', W('authorId', '==', uid))); jobs.chapters.push(run('chapters', W('authorId', '==', uid))); }
      jobs.follows = [run('follows', W('f', '==', uid))]; jobs.highlights = [run('highlights', W('userId', '==', uid))];
    }
    const docs = {}; COLS.forEach(c => { docs[c] = {}; });
    await Promise.all(Object.entries(jobs).map(async ([col, ps]) => { for (const sn of await Promise.all(ps)) sn.forEach(x => { docs[col][x.id] = x.data(); }); }));
    if (soft && (() => { const keep = adminUid; adminUid = prevAdmin; const dirty = diff().ops.length > 0; adminUid = keep; return dirty; })()) { adminUid = prevAdmin; return null; }
    const db = fromDocs(docs, adminUid); setDb(db); snap = snapOf(toDocs(db, adminUid)); return db;
  }
  const reload = soft => (queue = queue.catch(() => {}).then(() => load(getSess(), soft)));
  function flush() {
    return (queue = queue.catch(() => {}).then(async () => {
      const { cur, ops } = diff();
      if (!ops.length) return;
      for (let i = 0; i < ops.length; i += 450) {
        const b = sdk.writeBatch(fs);
        for (const [k, c, id, v] of ops.slice(i, i + 450)) k === 'set' ? b.set(sdk.doc(fs, c, id), v) : b.delete(sdk.doc(fs, c, id));
        await b.commit();
      }
      snap = snapOf(cur);
    }).catch(async e => { try { await load(getSess()); } catch (e2) { /* 重新載入也失敗時，保留原錯誤 */ } throw friendly(e); }));
  }
  // 兌換邀請碼前，先把這一張邀請碼讀進來（一般會員無法列出全部邀請碼）
  async function fetchInvite(code, db) {
    const s = await sdk.getDoc(sdk.doc(fs, 'invites', code));
    if (s.exists() && !db.invites.some(i => i.code === code)) { const v = s.data(); db.invites.push(v); snap.invites[code] = stable(clean(v)); }
  }
  async function upload(uid, fullUrl, thumbUrl) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const put = async (dataUrl, name) => { const blob = await (await fetch(dataUrl)).blob(); const r = sdk.ref(storage, `images/${uid}/${name}`); await sdk.uploadBytes(r, blob, { contentType: 'image/jpeg' }); return sdk.getDownloadURL(r); };
    try { const [url, thumb] = await Promise.all([put(fullUrl, id + '.jpg'), put(thumbUrl, id + '_t.jpg')]); return { url, thumb }; }
    catch (e) {
      const c = (e && e.code) || '';
      if (c.includes('unauthorized') || c.includes('unauthenticated')) throw new Error('圖片上傳被拒絕：請確認已登入、已啟用 Firebase Storage 並貼上 Storage 規則');
      if (c.includes('bucket-not-found') || c.includes('project-not-found')) throw new Error('找不到 Firebase Storage，請先在主控台啟用 Storage（需 Blaze 方案）');
      throw new Error('圖片上傳失敗：' + (c || (e && e.message) || e));
    }
  }
  return { load, reload, flush, fetchInvite, upload, isAdmin: uid => !!uid && adminUid === uid, toDocs, fromDocs };
}
const Cloud = { create, toDocs, fromDocs };
if (typeof module !== 'undefined') module.exports = Cloud; else g.Cloud = Cloud;
})(typeof window !== 'undefined' ? window : globalThis);
