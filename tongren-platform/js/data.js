/* 模擬服務層：介面只透過 Api 存取資料。串接 Firebase 時，只需以 Auth／Firestore 重寫本檔的同名方法。 */
(function (g) {
'use strict';
const KEY = 'tp_mock_db_v1', SK = 'tp_mock_uid', now = () => Date.now(), day = 864e5;
const RATINGS = ['general', 'adult', 'sensitive'];
const URLRE = /^https:\/\/[^\s]+\.(jpe?g|png|webp|gif)(\?[^\s]*)?$/i;
const mem = {};
const store = typeof localStorage !== 'undefined' ? localStorage
  : { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const rid = p => p + Math.random().toString(36).slice(2, 8);
const need = (c, m) => { if (!c) throw new Error(m); };

// 圖片載入失敗時的替代圖（依網址產生固定色彩）
function ph(s) {
  let h = 0; for (const c of String(s || '')) h = (h * 131 + c.charCodeAt(0) * 17) % 360;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="' + [640, 760, 880, 1000][h % 4] + '"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(' + h + ',60%,60%)"/><stop offset="1" stop-color="hsl(' + ((h + 60) % 360) + ',65%,72%)"/></linearGradient></defs><rect width="600" height="' + [640, 760, 880, 1000][h % 4] + '" fill="url(#g)"/></svg>');
}

function seed() {
  const u = (id, name, bio, role) => ({ id, name, bio, role, links: [], ageConfirmedAt: now(), banned: false, createdAt: now() });
  const w = (i, a, title, c, tags, rating, d) => ({ id: 'w' + i, authorId: a, title, description: d, imageUrls: ['https://img.example.com/w' + i + '-1.png', 'https://img.example.com/w' + i + '-2.png'], circleTag: c, tags, rating, inspirationSource: '', status: 'active', createdAt: now() - i * day });
  return {
    users: { u_admin: u('u_admin', '管理員小雅', '平台管理員', 'admin'), u1: u('u1', '月影繪師', '畫風景與角色插畫，歡迎交流。', 'creator'), u2: u('u2', '墨羽', '同人漫畫與設定集。', 'creator'), u3: u('u3', '讀者小明', '', 'member') },
    circles: ['原神', '排球少年', '咒術迴戰', '原創'],
    works: [w(1, 'u1', '星夜下的旅人', '原神', ['風景', '插畫'], 'general', '旅途中的夜空。'), w(2, 'u1', '練習室的午後', '排球少年', ['日常'], 'general', '社團練習後的短暫休息。'), w(3, 'u2', '雨後重逢', '咒術迴戰', ['劇情', '同人漫畫'], 'sensitive', '含劇情衝突畫面。'), w(4, 'u2', '深夜限定', '原創', ['插畫'], 'adult', '成人向插畫。'), w(5, 'u2', '原創角色設定集', '原創', ['角色設定'], 'general', '三位原創角色的設定。')],
    follows: [{ f: 'u3', a: 'u1' }],
    invites: [{ code: 'FOUNDER-001', createdAt: now(), expiresAt: null, usedBy: null, revoked: false }, { code: 'FOUNDER-002', createdAt: now(), expiresAt: null, usedBy: null, revoked: false }],
    reports: []
  };
}
let db = JSON.parse(store.getItem(KEY) || 'null') || seed(), sess = store.getItem(SK);
const save = () => store.setItem(KEY, JSON.stringify(db));
const cur = () => { const u = db.users[sess]; need(u, '請先登入'); need(!u.banned, '帳號已被停權'); return u; };
const adm = () => { const u = cur(); need(u.role === 'admin', '僅平台管理員可執行'); return u; };

const Api = {
  ph,
  demoAccounts: () => [['u_admin', '管理員小雅（平台管理員）'], ['u1', '月影繪師（受邀創作者）'], ['u3', '讀者小明（一般會員）'], ['u_new', '新使用者（首次登入）']],
  async signIn(id) {
    if (id === 'u_new' && !db.users.u_new) db.users.u_new = { id: 'u_new', name: '新使用者', bio: '', role: 'member', links: [], ageConfirmedAt: null, banned: false, createdAt: now() };
    need(db.users[id], '帳號不存在'); sess = id; store.setItem(SK, id); save(); return db.users[id];
  },
  async signOut() { sess = null; store.removeItem(SK); },
  async me() { return sess ? db.users[sess] || null : null; },
  async getUser(id) { return db.users[id] || null; },
  async confirmAge() { const u = db.users[sess]; need(u, '請先登入'); u.ageConfirmedAt = now(); save(); },
  async updateProfile(d) {
    const u = cur(); const name = (d.name || '').trim(); need(name, '請輸入顯示名稱');
    Object.assign(u, { name, bio: (d.bio || '').trim(), links: (d.links || []).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s)) }); save(); return u;
  },
  async redeemInvite(code) {
    const u = cur(); need(u.role === 'member', '你已具備發文資格');
    const iv = db.invites.find(x => x.code === String(code).trim());
    need(iv && !iv.usedBy && !iv.revoked && (!iv.expiresAt || iv.expiresAt > now()), '邀請碼無效、已使用或已過期');
    iv.usedBy = u.id; iv.usedAt = now(); u.role = 'creator'; save(); return u;
  },
  async createInvite() { adm(); const code = 'INV-' + Math.random().toString(36).slice(2, 8).toUpperCase(); db.invites.push({ code, createdAt: now(), expiresAt: now() + 30 * day, usedBy: null, revoked: false }); save(); return code; },
  async listInvites() { adm(); return db.invites.slice().reverse(); },
  async revokeInvite(code) { adm(); const i = db.invites.find(x => x.code === code); need(i && !i.usedBy, '無法撤銷'); i.revoked = true; save(); },
  async listCircles() { return db.circles.slice(); },
  async addCircle(name) { adm(); name = (name || '').trim(); need(name, '請輸入名稱'); need(!db.circles.includes(name), '作品圈已存在'); db.circles.push(name); save(); },
  async listWorks(f = {}) {
    let r = db.works.filter(w => w.status === (f.status || 'active'));
    if (f.tag) r = r.filter(w => w.circleTag === f.tag || w.tags.includes(f.tag));
    if (f.authorId) r = r.filter(w => w.authorId === f.authorId);
    if (f.feed) { const ids = db.follows.filter(x => x.f === cur().id).map(x => x.a); r = r.filter(w => ids.includes(w.authorId)); }
    return r.sort((a, b) => b.createdAt - a.createdAt);
  },
  async getWork(id) { return db.works.find(w => w.id === id) || null; },
  async saveWork(d) {
    const u = cur(); need(u.role === 'creator', '僅受邀創作者可發布作品');
    const old = d.id ? db.works.find(w => w.id === d.id) : null;
    if (d.id) { need(old && old.authorId === u.id, '只能編輯自己的作品'); need(old.status === 'active', '已下架作品無法編輯'); }
    const title = (d.title || '').trim(); need(title, '請輸入標題');
    const urls = (d.imageUrls || []).map(s => s.trim()).filter(Boolean);
    need(urls.length >= 1 && urls.length <= 10, '請提供 1–10 張圖片網址');
    urls.forEach(s => need((old && old.imageUrls.includes(s)) || URLRE.test(s), '圖片網址須為 https，且副檔名為 jpg、png、webp 或 gif'));
    need(db.circles.includes(d.circleTag), '請選擇官方作品圈 Tag');
    need(RATINGS.includes(d.rating), '請選擇內容分級');
    const tags = [...new Set((d.tags || []).map(s => s.trim()).filter(Boolean))].filter(t => t !== d.circleTag);
    need(tags.length <= 4, '自訂 Tag 最多 4 個'); need(tags.every(t => t.length <= 20), '每個 Tag 須在 20 字內');
    const w = old || { id: rid('w_'), authorId: u.id, createdAt: now(), status: 'active' };
    Object.assign(w, { title, description: (d.description || '').trim(), imageUrls: urls, circleTag: d.circleTag, tags, rating: d.rating, inspirationSource: (d.inspirationSource || '').trim() });
    if (!old) db.works.push(w); save(); return w;
  },
  async deleteWork(id) { const u = cur(), i = db.works.findIndex(w => w.id === id); need(i >= 0 && (db.works[i].authorId === u.id || u.role === 'admin'), '無法刪除'); db.works.splice(i, 1); save(); },
  async restoreWork(id) { adm(); const w = db.works.find(x => x.id === id); need(w, '作品不存在'); w.status = 'active'; delete w.removedReason; save(); },
  async isFollowing(a) { return !!sess && db.follows.some(x => x.f === sess && x.a === a); },
  async toggleFollow(a) {
    const u = cur(); need(a !== u.id, '不能追蹤自己'); need(db.users[a], '作者不存在');
    const i = db.follows.findIndex(x => x.f === u.id && x.a === a);
    if (i >= 0) db.follows.splice(i, 1); else db.follows.push({ f: u.id, a }); save(); return i < 0;
  },
  async report(targetId, reason, note) {
    const u = cur(); need(db.works.some(w => w.id === targetId), '作品不存在');
    db.reports.push({ id: rid('r_'), targetType: 'work', targetId, reporterId: u.id, reason, note: (note || '').trim(), status: 'pending', createdAt: now() }); save();
  },
  async listReports() { adm(); return db.reports.slice().reverse(); },
  async resolveReport(rid_, action, extra) {
    const a = adm(), r = db.reports.find(x => x.id === rid_); need(r && r.status === 'pending', '檢舉不存在或已處理');
    const w = db.works.find(x => x.id === r.targetId);
    if (action === 'remove') { need(w, '作品不存在'); w.status = 'removed'; w.removedReason = r.reason; }
    else if (action === 'regrade') { need(w && RATINGS.includes(extra), '分級無效'); w.rating = extra; }
    else if (action === 'ban') { need(w, '作品不存在'); db.users[w.authorId].banned = true; }
    else need(action === 'dismiss', '未知的處理方式');
    Object.assign(r, { status: 'handled', handledBy: a.id, handledAt: now(), resolution: action }); save();
  },
  async reset() { db = seed(); sess = null; store.removeItem(SK); save(); }
};
if (typeof module !== 'undefined') module.exports = Api; else g.Api = Api;
})(typeof window !== 'undefined' ? window : globalThis);
