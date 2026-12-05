/* 模擬服務層：介面只透過 Api 存取資料。串接 Firebase 時，只需以 Auth／Firestore 重寫本檔的同名方法。 */
(function (g) {
'use strict';
const KEY = 'tp_mock_db_v1', SK = 'tp_mock_uid', now = () => Date.now(), day = 864e5;
const RATINGS = ['general', 'adult', 'sensitive'];
const URLRE = /^https:\/\/[^\s]+\.(jpe?g|png|webp|gif)(\?[^\s]*)?$/i;
const DATARE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/; // 上傳後壓縮的圖片（模擬階段存於瀏覽器）
const MAXDATA = 1.2e6, MAXTHUMB = 120000; // 縮圖：最長邊 480px
const okThumb = t => t === '' || URLRE.test(t) || (DATARE.test(t) && t.length <= MAXTHUMB);
const cleanThumbs = (arr, n) => { const o = Array.from({ length: n }, (_, i) => ((arr || [])[i] || '').trim()); need(o.every(okThumb), '縮圖格式不正確'); return o; };
const MAXCH = 30, MAXTEXT = 20000, HLC = ['yellow', 'green', 'pink'];
const REACTIONS = [['like', '喜歡'], ['wow', '驚艷'], ['moved', '感動'], ['fun', '有趣'], ['cheer', '加油']];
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
    users: { u_admin: u('u_admin', '管理員小雅', '平台管理員', 'admin'), u1: Object.assign(u('u1', '月影繪師', '畫風景與角色插畫，歡迎交流。', 'creator'), { commission: { status: 'open', note: '接受頭像與半身插畫，不接商業大圖。排單約 2–3 週。', price: '頭像 NT$800 起、半身 NT$1500 起', contact: 'https://example.com/moonshadow-commission' } }), u2: Object.assign(u('u2', '墨羽', '同人漫畫與設定集。', 'creator'), { commission: { status: 'paused', note: '連載趕稿中，暫停接案。', price: '', contact: '' } }), u3: u('u3', '讀者小明', '', 'member') },
    circles: ['原神', '排球少年', '咒術迴戰', '原創'],
    works: [w(1, 'u1', '星夜下的旅人', '原神', ['風景', '插畫'], 'general', '旅途中的夜空。'), w(2, 'u1', '練習室的午後', '排球少年', ['日常'], 'general', '社團練習後的短暫休息。'), w(3, 'u2', '雨後重逢', '咒術迴戰', ['劇情', '同人漫畫'], 'sensitive', '含劇情衝突畫面。'), w(4, 'u2', '深夜限定', '原創', ['插畫'], 'adult', '成人向插畫。'), w(5, 'u2', '原創角色設定集', '原創', ['角色設定'], 'general', '三位原創角色的設定。')],
    follows: [{ f: 'u3', a: 'u1' }],
    invites: [{ code: 'FOUNDER-001', createdAt: now(), expiresAt: null, usedBy: null, revoked: false }, { code: 'FOUNDER-002', createdAt: now(), expiresAt: null, usedBy: null, revoked: false }],
    reports: [],
    series: [
      { id: 's1', authorId: 'u2', type: 'comic', title: '雨季的信箱', description: '一封寄錯的信，讓兩個陌生人在雨季裡慢慢熟悉起來。', cover: '', status: 'ongoing', circleTag: '原創', tags: ['劇情', '日常'], rating: 'general', createdAt: now() - 6 * day, updatedAt: now() - day },
      { id: 's2', authorId: 'u1', type: 'novel', title: '星港日誌', description: '在邊境星港工作的領航員，記錄每一次靠港與離港之間的小故事。', cover: '', status: 'ongoing', circleTag: '原創', tags: ['科幻', '短篇'], rating: 'general', createdAt: now() - 5 * day, updatedAt: now() - 2 * day }
    ],
    chapters: [
      { id: 'ch1', seriesId: 's1', order: 1, title: '寄錯的信', imageUrls: ['https://img.example.com/s1-1-1.png', 'https://img.example.com/s1-1-2.png'], text: '', status: 'published', createdAt: now() - 5 * day, publishedAt: now() - 5 * day },
      { id: 'ch2', seriesId: 's1', order: 2, title: '回信', imageUrls: ['https://img.example.com/s1-2-1.png', 'https://img.example.com/s1-2-2.png', 'https://img.example.com/s1-2-3.png'], text: '', status: 'published', createdAt: now() - 3 * day, publishedAt: now() - 3 * day },
      { id: 'ch3', seriesId: 's1', order: 3, title: '傘', imageUrls: ['https://img.example.com/s1-3-1.png', 'https://img.example.com/s1-3-2.png'], text: '', status: 'published', createdAt: now() - day, publishedAt: now() - day },
      { id: 'ch4', seriesId: 's2', order: 1, title: '靠港', imageUrls: [], text: '星港的夜班鐘敲了三下，領航員林夏把最後一份靠港許可蓋上印章。\n\n窗外，一艘運貨船緩緩滑進泊位，船身的燈在霧氣裡暈成一圈一圈的光。她伸手把通訊器調低，這是她在邊境星港工作的第四年，卻仍然喜歡這一刻——所有喧鬧都停下來，只剩船體與港口輕輕相碰的聲音。\n\n「許可編號七〇二，歡迎回家。」她對著麥克風說。\n\n對面沉默了一會兒，才傳來沙啞的回應：「謝謝。這趟路，比想像中遠得多。」\n\n林夏笑了笑，沒有再多說什麼。港口的人都明白，有些旅人要的不是寒暄，而是一個願意為他們亮著燈的地方。', status: 'published', createdAt: now() - 4 * day, publishedAt: now() - 4 * day },
      { id: 'ch5', seriesId: 's2', order: 2, title: '離港', imageUrls: [], text: '清晨的第一班補給船要在六點前離港，林夏提早半小時到了控制室。\n\n昨晚那位沙啞嗓音的船長站在舷窗旁，手裡捏著一枚舊徽章。「我母親年輕時也在這裡工作，」他說，「我只是想回來看看她留下的燈。」\n\n林夏愣了一下，轉身打開角落的櫃子，裡面是一盞蒙了灰的小型信號燈。她擦乾淨，遞給他。\n\n「它還能亮，」她說，「只是很久沒有人需要它了。」\n\n船長沒有回答，只是把徽章輕輕放在燈座上。那一刻，整座星港的燈光都亮了起來。', status: 'published', createdAt: now() - 2 * day, publishedAt: now() - 2 * day },
      { id: 'ch6', seriesId: 's2', order: null, title: '燈塔（草稿）', imageUrls: [], text: '尚未完成的內容……', status: 'draft', createdAt: now() - 3600000, publishedAt: null }
    ],
    highlights: [],
    comments: [{ id: 'c1', workId: 'w1', userId: 'u2', text: '色彩好舒服，天空的漸層太美了！', createdAt: now() - 3 * 36e5 }, { id: 'c2', workId: 'w1', userId: 'u3', text: '請問是用什麼筆刷畫的呢？', createdAt: now() - 36e5 }],
    reactions: [{ workId: 'w1', userId: 'u2', type: 'like' }, { workId: 'w1', userId: 'u3', type: 'like' }, { workId: 'w1', userId: 'u3', type: 'wow' }, { workId: 'w2', userId: 'u3', type: 'moved' }]
  };
}
// 雲端模式：js/firebase-config.js 有設定 Firebase 時，資料來自 Firestore（不使用示範資料）
const CLOUD = !!(g.FIREBASE_CONFIG && g.FIREBASE_CONFIG.apiKey);
const emptyDb = () => ({ users: {}, circles: [], works: [], series: [], chapters: [], comments: [], reactions: [], follows: [], invites: [], reports: [], highlights: [] });
let cloud = null, cloudError = '', cloudReady = !CLOUD, readyRes = null, lastRefresh = 0;
const ready = CLOUD ? new Promise(r => { readyRes = r; }) : Promise.resolve();
let db = CLOUD ? emptyDb() : (JSON.parse(store.getItem(KEY) || 'null') || seed()), sess = CLOUD ? null : store.getItem(SK);
db.comments ||= []; db.reactions ||= []; db.series ||= []; db.chapters ||= []; db.highlights ||= []; // 相容舊版資料
const saveLocal = () => { try { store.setItem(KEY, JSON.stringify(db)); } catch (e) { throw new Error('瀏覽器儲存空間不足，請減少圖片數量或改用較小的圖片'); } };
// 本機模式：同步寫入瀏覽器；雲端模式：回傳 Promise，把變動批次寫回 Firestore
const save = () => CLOUD ? (cloud ? cloud.flush() : Promise.reject(new Error(cloudError || '尚未連線到雲端，請重新整理頁面'))) : saveLocal();
const cur = () => { const u = db.users[sess]; need(u, '請先登入'); need(!u.banned, '帳號已被停權'); return u; };
const pubCh = sid => db.chapters.filter(c => c.seriesId === sid && c.status === 'published').sort((a, b) => a.order - b.order);
const sInfo = s => { const ch = pubCh(s.id); return { ...s, kind: 'series', chapterCount: ch.length, latest: ch[ch.length - 1] ? lite(ch[ch.length - 1]) : null, thumb: s.cover || (s.type === 'comic' && ch[0] && ch[0].imageUrls[0]) || '', cardThumb: s.coverThumb || s.cover || (s.type === 'comic' && ch[0] && ch[0].imageUrls[0]) || '' }; };
const lite = c => { const { text, imageUrls, ...r } = c; return { ...r, pages: imageUrls.length, chars: text ? [...text].length : 0 }; };
const cleanTags = (d, need_) => { const tags = [...new Set((d.tags || []).map(s => s.trim()).filter(Boolean))].filter(t => t !== d.circleTag); need_(tags.length <= 4, '自訂 Tag 最多 4 個'); need_(tags.every(t => t.length <= 20), '每個 Tag 須在 20 字內'); return tags; };
const adm = () => { const u = cur(); need(u.role === 'admin', '僅平台管理員可執行'); return u; };

const Api = {
  mode: CLOUD ? 'cloud' : 'local', ready, isReady: () => cloudReady, cloudError: () => cloudError,
  // 由 auth.js 呼叫：把 Firestore／Storage 的 SDK 交給 Cloud.create，並提供讀寫 db 與登入者的方法
  useCloud(make) { cloud = make({ getDb: () => db, setDb: v => { db = v; }, getSess: () => sess }); },
  cloudFailed(msg) { cloudError = msg; cloudReady = true; if (readyRes) readyRes(); },
  // Firebase 登入狀態確定或改變時呼叫：載入該身分看得到的資料；第一次登入自動建立一般會員
  async cloudSync(user) {
    need(cloud, '尚未連線到雲端');
    sess = user ? user.uid : null; // 先定身分，載入時才知道要讀哪些資料
    await cloud.reload(); lastRefresh = now();
    if (user) {
      if (!db.users[user.uid]) { db.users[user.uid] = { id: user.uid, name: (user.name || '').trim().slice(0, 30) || '新使用者', bio: '', role: 'member', links: [], ageConfirmedAt: null, banned: false, createdAt: now(), ext: true };
        if (cloud.isAdmin(user.uid)) db.users[user.uid].role = 'admin'; // 管理員身分來自 admins/{uid}
        await save();
      }
    } else sess = null;
    cloudError = ''; cloudReady = true; if (readyRes) readyRes();
  },
  async refresh(force) { if (!CLOUD || !cloud) return; if (!force && now() - lastRefresh < 20000) return; lastRefresh = now(); await cloud.reload(true); },
  ph,
  reactionTypes: REACTIONS,
  limits: { maxChapterImages: MAXCH, maxChapterChars: MAXTEXT },
  highlightColors: HLC,
  demoAccounts: () => [['u_admin', '管理員小雅（平台管理員）'], ['u1', '月影繪師（受邀創作者）'], ['u3', '讀者小明（一般會員）'], ['u_new', '新使用者（首次登入）']],
  async signIn(id) {
    need(!CLOUD, '雲端模式請使用 Google 登入');
    if (id === 'u_new' && !db.users.u_new) db.users.u_new = { id: 'u_new', name: '新使用者', bio: '', role: 'member', links: [], ageConfirmedAt: null, banned: false, createdAt: now() };
    need(db.users[id], '帳號不存在'); sess = id; store.setItem(SK, id); await save(); return db.users[id];
  },
  // Google 登入（Firebase Authentication）成功後呼叫：以 Firebase uid 當作使用者 id，第一次登入自動建立一般會員
  async signInExternal(p) {
    need(p && p.uid, '登入資料不完整');
    if (!db.users[p.uid]) db.users[p.uid] = { id: p.uid, name: (p.name || '').trim().slice(0, 30) || '新使用者', bio: '', role: 'member', links: [], ageConfirmedAt: null, banned: false, createdAt: now(), ext: true };
    sess = p.uid; if (!CLOUD) store.setItem(SK, p.uid); await save(); return db.users[p.uid];
  },
  async signOut() { sess = null; store.removeItem(SK); },
  async me() { return sess ? db.users[sess] || null : null; },
  async getUser(id) { return db.users[id] || null; },
  async confirmAge() { const u = db.users[sess]; need(u, '請先登入'); u.ageConfirmedAt = now(); await save(); },
  async updateProfile(d) {
    const u = cur(); const name = (d.name || '').trim(); need(name, '請輸入顯示名稱');
    const patch = { name, bio: (d.bio || '').trim(), links: (d.links || []).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s)) };
    if (d.commission) { // 委託資訊（FR-14）：只公布資訊，系統不處理付款與聯絡
      need(u.role === 'creator', '僅受邀創作者可公布委託資訊');
      const c = d.commission, st = c.status || '', note = (c.note || '').trim(), price = (c.price || '').trim(), contact = (c.contact || '').trim();
      need(['', 'open', 'paused'].includes(st), '委託狀態無效'); need([...note].length <= 300, '委託說明請在 300 字內'); need([...price].length <= 100, '價目請在 100 字內'); need([...contact].length <= 200, '聯絡方式請在 200 字內');
      patch.commission = st ? { status: st, note, price, contact } : null;
    }
    Object.assign(u, patch); await save(); return u;
  },
  async redeemInvite(code) {
    const u = cur(); need(u.role === 'member', '你已具備發文資格');
    if (CLOUD && cloud) await cloud.fetchInvite(String(code).trim(), db);
    const iv = db.invites.find(x => x.code === String(code).trim());
    need(iv && !iv.usedBy && !iv.revoked && (!iv.expiresAt || iv.expiresAt > now()), '邀請碼無效、已使用或已過期');
    iv.usedBy = u.id; iv.usedAt = now(); u.role = 'creator'; if (CLOUD) u.inviteCode = iv.code; await save(); return u;
  },
  async createInvite() { adm(); const code = 'INV-' + Math.random().toString(36).slice(2, 8).toUpperCase(); db.invites.push({ code, createdAt: now(), expiresAt: now() + 30 * day, usedBy: null, revoked: false }); await save(); return code; },
  async listInvites() { adm(); return db.invites.slice().reverse(); },
  async revokeInvite(code) { adm(); const i = db.invites.find(x => x.code === code); need(i && !i.usedBy, '無法撤銷'); i.revoked = true; await save(); },
  async listCircles() { return db.circles.slice(); },
  async addCircle(name) { adm(); name = (name || '').trim(); need(name, '請輸入名稱'); need(!db.circles.includes(name), '作品圈已存在'); db.circles.push(name); await save(); },
  async listWorks(f = {}) {
    let r = db.works.filter(w => w.status === (f.status || 'active'));
    if (f.status === 'draft') { const me_ = cur(); r = r.filter(w => w.authorId === me_.id); }
    if (f.tag) r = r.filter(w => w.circleTag === f.tag || w.tags.includes(f.tag));
    if (f.authorId) r = r.filter(w => w.authorId === f.authorId);
    if (f.feed) { const ids = db.follows.filter(x => x.f === cur().id).map(x => x.a); r = r.filter(w => ids.includes(w.authorId)); }
    return r.sort((a, b) => b.createdAt - a.createdAt);
  },
  async getWork(id) { const w = db.works.find(x => x.id === id) || null; return w && w.status === 'draft' && w.authorId !== sess ? null : w; },
  // 圖片上傳：模擬階段在瀏覽器壓縮後轉成 data URL。串接 Firebase 時改為上傳到儲存空間並回傳網址。
  async uploadImage(file) {
    need(file && /^image\/(jpeg|png|webp|gif)$/.test(file.type), '僅支援 jpg、png、webp、gif');
    need(file.size <= 15 * 1024 * 1024, '單張圖片不可超過 15 MB');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('無法讀取這張圖片')); i.src = url; });
      const make = (max, q0, limit, floor) => { // 依最長邊縮放並壓成 jpeg；超過上限就逐步降低品質
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        let q = q0, out = c.toDataURL('image/jpeg', q);
        while (out.length > limit && q > floor) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        return out;
      };
      // 一次產生兩份：大圖（詳情頁、閱讀）與縮圖（作品牆卡片）。串接 Firebase Storage 後，兩份各上傳一次並回傳下載網址即可。
      const full = make(1280, 0.82, 420000, 0.42), thumb = make(480, 0.72, 60000, 0.42);
      if (CLOUD) { need(cloud, cloudError || '尚未連線到雲端'); return await cloud.upload(cur().id, full, thumb); }
      return { url: full, thumb };
    } finally { URL.revokeObjectURL(url); }
  },
  async saveWork(d, opt = {}) {
    const draft = !!opt.draft, u = cur(); need(u.role === 'creator', '僅受邀創作者可發布作品');
    const old = d.id ? db.works.find(w => w.id === d.id) : null;
    if (d.id) { need(old && old.authorId === u.id, '只能編輯自己的作品'); need(old.status !== 'removed', '已下架作品無法編輯'); }
    need(!(draft && old && old.status === 'active'), '已發布的作品不能改回草稿');
    let title = (d.title || '').trim(); if (!title) { need(draft, '請輸入標題'); title = '未命名草稿'; }
    const urls = (d.imageUrls || []).map(s => s.trim()).filter(Boolean);
    need(urls.length <= 10 && (draft || urls.length >= 1), '請提供 1–10 張圖片');
    urls.forEach(s => need((old && old.imageUrls.includes(s)) || URLRE.test(s) || (DATARE.test(s) && s.length <= MAXDATA), '圖片網址須為 https（副檔名 jpg、png、webp 或 gif），或使用上傳的圖片'));
    if (draft ? d.circleTag : true) need(db.circles.includes(d.circleTag), '請選擇官方作品圈 Tag');
    if (draft ? d.rating : true) need(RATINGS.includes(d.rating), '請選擇內容分級');
    const tags = [...new Set((d.tags || []).map(s => s.trim()).filter(Boolean))].filter(t => t !== d.circleTag);
    need(tags.length <= 4, '自訂 Tag 最多 4 個'); need(tags.every(t => t.length <= 20), '每個 Tag 須在 20 字內');
    const cover = urls.length ? Math.min(Math.max(parseInt(d.cover, 10) || 0, 0), urls.length - 1) : 0, thumbUrls = cleanThumbs(d.thumbUrls, urls.length);
    const w = old || { id: rid('w_'), authorId: u.id, createdAt: now() }, snap = old ? { ...old } : null;
    Object.assign(w, { title, description: (d.description || '').trim(), imageUrls: urls, thumbUrls, cover, circleTag: d.circleTag || '', tags, rating: d.rating || '', inspirationSource: (d.inspirationSource || '').trim() });
    if (!draft && (!old || old.status === 'draft')) w.createdAt = now();
    w.status = draft ? 'draft' : 'active';
    if (!old) db.works.push(w);
    try { await save(); } catch (e) { if (old) Object.assign(old, snap); else db.works.pop(); throw e; }
    return w;
  },
  async deleteWork(id) { const u = cur(), i = db.works.findIndex(w => w.id === id); need(i >= 0 && (db.works[i].authorId === u.id || u.role === 'admin'), '無法刪除'); db.works.splice(i, 1); db.comments = db.comments.filter(c => c.workId !== id); db.reactions = db.reactions.filter(r => r.workId !== id); await save(); },
  async restoreWork(id) { adm(); const w = db.works.find(x => x.id === id); need(w, '作品不存在'); w.status = 'active'; delete w.removedReason; await save(); },
  async isFollowing(a) { return !!sess && db.follows.some(x => x.f === sess && x.a === a); },
  async toggleFollow(a) {
    const u = cur(); need(a !== u.id, '不能追蹤自己'); need(db.users[a], '作者不存在');
    const i = db.follows.findIndex(x => x.f === u.id && x.a === a);
    if (i >= 0) db.follows.splice(i, 1); else db.follows.push({ f: u.id, a }); await save(); return i < 0;
  },
  // 留言與表情（FR-21、FR-22）
  async listComments(workId) { return db.comments.filter(c => c.workId === workId).sort((a, b) => b.createdAt - a.createdAt); },
  async addComment(workId, text) {
    const u = cur(); need(u.ageConfirmedAt, '請先完成 18+ 聲明');
    const w = db.works.find(x => x.id === workId); need(w && w.status === 'active', '作品不存在或已下架');
    text = String(text || '').trim(); need(text, '請輸入留言內容'); need([...text].length <= 200, '留言不可超過 200 字');
    const c = { id: rid('c_'), workId, userId: u.id, text, createdAt: now() }; db.comments.push(c);
    try { await save(); } catch (e) { db.comments.pop(); throw e; }
    return c;
  },
  async deleteComment(id) { const u = cur(), i = db.comments.findIndex(c => c.id === id); need(i >= 0 && (db.comments[i].userId === u.id || u.role === 'admin'), '無法刪除這則留言'); db.comments.splice(i, 1); await save(); },
  async getComment(id) { adm(); return db.comments.find(c => c.id === id) || null; },
  async getReactions(workId) {
    const rs = db.reactions.filter(r => r.workId === workId), counts = {}; REACTIONS.forEach(([k]) => { counts[k] = rs.filter(r => r.type === k).length; });
    return { counts, mine: sess ? rs.filter(r => r.userId === sess).map(r => r.type) : [] };
  },
  async toggleReaction(workId, type) {
    const u = cur(); need(u.ageConfirmedAt, '請先完成 18+ 聲明'); need(REACTIONS.some(([k]) => k === type), '不支援的表情');
    const w = db.works.find(x => x.id === workId); need(w && w.status === 'active', '作品不存在或已下架');
    const i = db.reactions.findIndex(r => r.workId === workId && r.userId === u.id && r.type === type);
    if (i >= 0) db.reactions.splice(i, 1); else db.reactions.push({ workId, userId: u.id, type });
    await save(); return i < 0;
  },
  async getStats(ids) { const o = {}; ids.forEach(id => { o[id] = { reactions: db.reactions.filter(r => r.workId === id).length, comments: db.comments.filter(c => c.workId === id).length }; }); return o; },
  // ===== 分章連載（FR-11～13、FR-20）=====
  async listWall(f = {}) {
    let ws = db.works.filter(w => w.status === 'active'), ss = db.series.filter(s => !s.removed && pubCh(s.id).length);
    if (f.tag) { ws = ws.filter(w => w.circleTag === f.tag || w.tags.includes(f.tag)); ss = ss.filter(s => s.circleTag === f.tag || s.tags.includes(f.tag)); }
    return [...ws.map(w => ({ ...w, kind: 'work', at: w.createdAt })), ...ss.map(s => ({ ...sInfo(s), at: s.updatedAt }))].sort((a, b) => b.at - a.at);
  },
  async listRandom(n = 12) { // FR-18：只含公開且一般分級的作品與連載
    const ws = db.works.filter(w => w.status === 'active' && w.rating === 'general').map(w => ({ ...w, kind: 'work' }));
    const ss = db.series.filter(s => !s.removed && s.rating === 'general' && pubCh(s.id).length).map(sInfo), all = [...ws, ...ss];
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    return all.slice(0, n);
  },
  async listFeed() {
    const u = cur(), ids = db.follows.filter(x => x.f === u.id).map(x => x.a);
    const ws = db.works.filter(w => w.status === 'active' && ids.includes(w.authorId)).map(w => ({ ...w, kind: 'work', at: w.createdAt }));
    const ss = db.series.filter(s => !s.removed && ids.includes(s.authorId) && pubCh(s.id).length).map(s => { const i = sInfo(s); return { ...i, at: i.latest.publishedAt, chapter: i.latest }; });
    return [...ws, ...ss].sort((a, b) => b.at - a.at);
  },
  async listSeries(f = {}) {
    const m = sess ? db.users[sess] : null;
    if (f.removed) { adm(); return db.series.filter(s => s.removed).map(sInfo); }
    return db.series.filter(s => s.authorId === f.authorId && ((m && m.id === s.authorId) || (!s.removed && pubCh(s.id).length))).map(sInfo).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async getSeries(id) {
    const s = db.series.find(x => x.id === id); if (!s) return null;
    const m = sess ? db.users[sess] : null, own = m && (m.id === s.authorId || m.role === 'admin');
    if (!own && (s.removed || !pubCh(id).length)) return null;
    return sInfo(s);
  },
  async saveSeries(d) {
    const u = cur(); need(u.role === 'creator', '僅受邀創作者可建立連載');
    const old = d.id ? db.series.find(s => s.id === d.id) : null;
    if (d.id) { need(old && old.authorId === u.id, '只能編輯自己的連載'); need(!old.removed, '已下架的連載無法編輯'); }
    const type = old ? old.type : d.type; need(type === 'comic' || type === 'novel', '請選擇連載類型（漫畫或小說）');
    const title = (d.title || '').trim(); need(title, '請輸入連載標題');
    need(d.status === 'ongoing' || d.status === 'completed', '請選擇連載狀態');
    need(db.circles.includes(d.circleTag), '請選擇官方作品圈 Tag'); need(RATINGS.includes(d.rating), '請選擇內容分級');
    const cover = d.cover || ''; if (cover) need((old && old.cover === cover) || URLRE.test(cover) || (DATARE.test(cover) && cover.length <= MAXDATA), '封面圖片格式不正確');
    const coverThumb = cover ? cleanThumbs([d.coverThumb], 1)[0] : '';
    const tags = cleanTags(d, need), s = old || { id: rid('s_'), authorId: u.id, type, createdAt: now(), updatedAt: now() }, snap = old ? { ...old } : null;
    Object.assign(s, { title, description: (d.description || '').trim(), cover, coverThumb, status: d.status, circleTag: d.circleTag, tags, rating: d.rating });
    if (!old) db.series.push(s);
    try { await save(); } catch (e) { if (old) Object.assign(old, snap); else db.series.pop(); throw e; }
    return sInfo(s);
  },
  async deleteSeries(id) {
    const u = cur(), i = db.series.findIndex(s => s.id === id); need(i >= 0 && (db.series[i].authorId === u.id || u.role === 'admin'), '無法刪除這個連載');
    const cids = db.chapters.filter(c => c.seriesId === id).map(c => c.id);
    db.series.splice(i, 1); db.chapters = db.chapters.filter(c => c.seriesId !== id); db.highlights = db.highlights.filter(h => !cids.includes(h.chapterId)); await save();
  },
  async restoreSeries(id) { adm(); const s = db.series.find(x => x.id === id); need(s, '連載不存在'); s.removed = false; delete s.removedReason; await save(); },
  async listChapters(seriesId) {
    const s = db.series.find(x => x.id === seriesId); if (!s) return [];
    const own = sess && sess === s.authorId;
    const drafts = own ? db.chapters.filter(c => c.seriesId === seriesId && c.status === 'draft').sort((a, b) => a.createdAt - b.createdAt) : [];
    return [...pubCh(seriesId), ...drafts].map(lite);
  },
  async getChapter(id) {
    const c = db.chapters.find(x => x.id === id), s = c && db.series.find(x => x.id === c.seriesId); if (!s) return null;
    const m = sess ? db.users[sess] : null, isA = m && m.id === s.authorId, isAdm = m && m.role === 'admin';
    if (c.status === 'draft' && !isA) return null;
    if (s.removed && !(isA || isAdm)) return null;
    return { ...c, series: sInfo(s) };
  },
  async chapterNav(id) {
    const c = db.chapters.find(x => x.id === id); if (!c || c.status !== 'published') return { prev: null, next: null };
    const ch = pubCh(c.seriesId), i = ch.findIndex(x => x.id === id), pick = x => x ? { id: x.id, title: x.title } : null;
    return { prev: pick(ch[i - 1]), next: pick(ch[i + 1]) };
  },
  async saveChapter(d, opt = {}) {
    const u = cur(), draft = !!opt.draft; need(u.role === 'creator', '僅受邀創作者可發布章節');
    const old = d.id ? db.chapters.find(c => c.id === d.id) : null, sid = old ? old.seriesId : d.seriesId, s = db.series.find(x => x.id === sid);
    need(s && s.authorId === u.id, '只能在自己的連載中新增或編輯章節'); need(!s.removed, '連載已下架');
    need(!(draft && old && old.status === 'published'), '已發布的章節不能改回草稿');
    let title = (d.title || '').trim(); if (!title) { need(draft, '請輸入章節標題'); title = '未命名章節'; }
    let imageUrls = [], text = '';
    if (s.type === 'comic') {
      imageUrls = (d.imageUrls || []).map(x => x.trim()).filter(Boolean);
      need(imageUrls.length <= MAXCH, '每章最多 ' + MAXCH + ' 張圖片'); need(draft || imageUrls.length >= 1, '請至少加入 1 張圖片');
      imageUrls.forEach(x => need((old && old.imageUrls.includes(x)) || URLRE.test(x) || (DATARE.test(x) && x.length <= MAXDATA), '圖片格式不正確'));
    } else {
      text = String(d.text || '').replace(/\r\n/g, '\n').trim();
      need([...text].length <= MAXTEXT, '單章不可超過 ' + MAXTEXT + ' 字'); need(draft || text, '請輸入章節內容');
    }
    const c = old || { id: rid('ch_'), seriesId: sid, order: null, createdAt: now(), publishedAt: null, status: 'draft' }, snap = old ? { ...old } : null, hl = db.highlights;
    if (old && old.text !== text) db.highlights = db.highlights.filter(h => h.chapterId !== c.id); // 內文變動後，舊的標示位置不再準確
    Object.assign(c, { title, imageUrls, text });
    if (!draft && c.status !== 'published') { c.order = Math.max(0, ...pubCh(sid).map(x => x.order)) + 1; c.status = 'published'; c.publishedAt = now(); s.updatedAt = now(); }
    if (!old) db.chapters.push(c);
    try { await save(); } catch (e) { if (old) Object.assign(old, snap); else db.chapters.pop(); db.highlights = hl; throw e; }
    return lite(c);
  },
  async deleteChapter(id) {
    const u = cur(), i = db.chapters.findIndex(c => c.id === id), s = i >= 0 && db.series.find(x => x.id === db.chapters[i].seriesId);
    need(s && (s.authorId === u.id || u.role === 'admin'), '無法刪除這個章節');
    db.chapters.splice(i, 1); db.highlights = db.highlights.filter(h => h.chapterId !== id); await save();
  },
  // 螢光筆：只有讀者本人看得到
  async listHighlights(chapterId) { return sess ? db.highlights.filter(h => h.chapterId === chapterId && h.userId === sess).sort((a, b) => a.createdAt - b.createdAt) : []; },
  async addHighlight(chapterId, start, end, color = 'yellow') {
    const u = cur(), c = db.chapters.find(x => x.id === chapterId && x.status === 'published'), s = c && db.series.find(x => x.id === c.seriesId);
    need(s && !s.removed && s.type === 'novel', '只有小說章節可以標示重點'); need(HLC.includes(color), '顏色無效');
    start = parseInt(start, 10); end = parseInt(end, 10);
    need(start >= 0 && end > start && end <= c.text.length, '標示範圍無效'); need(end - start <= 2000, '一次最多標示 2000 字');
    need(db.highlights.filter(h => h.userId === u.id && h.chapterId === chapterId).length < 200, '這一章的標示已達 200 筆上限');
    const h = { id: rid('h_'), userId: u.id, chapterId, start, end, color, createdAt: now() }; db.highlights.push(h); await save(); return h;
  },
  async removeHighlight(id) { const u = cur(), i = db.highlights.findIndex(h => h.id === id); need(i >= 0 && db.highlights[i].userId === u.id, '找不到這筆標示'); db.highlights.splice(i, 1); await save(); },
  async clearHighlights(chapterId, start, end) { const u = cur(), n = db.highlights.length; db.highlights = db.highlights.filter(h => !(h.userId === u.id && h.chapterId === chapterId && h.start < end && h.end > start)); await save(); return n - db.highlights.length; },
  async report(targetId, reason, note, targetType = 'work') {
    const u = cur(); need(['work', 'comment', 'series'].includes(targetType), '檢舉對象無效');
    need(targetType === 'work' ? db.works.some(w => w.id === targetId) : targetType === 'series' ? db.series.some(x => x.id === targetId && !x.removed) : db.comments.some(c => c.id === targetId), '檢舉對象不存在');
    db.reports.push({ id: rid('r_'), targetType, targetId, reporterId: u.id, reason, note: (note || '').trim(), status: 'pending', createdAt: now() }); await save();
  },
  async listReports() { adm(); return db.reports.slice().reverse(); },
  async resolveReport(rid_, action, extra) {
    const a = adm(), r = db.reports.find(x => x.id === rid_); need(r && r.status === 'pending', '檢舉不存在或已處理');
    if (r.targetType === 'comment') {
      const c = db.comments.find(x => x.id === r.targetId);
      if (action === 'remove') { need(c, '留言不存在'); db.comments.splice(db.comments.indexOf(c), 1); }
      else if (action === 'ban') { need(c, '留言不存在'); db.users[c.userId].banned = true; }
      else need(action === 'dismiss', '此處理方式不適用於留言');
    } else if (r.targetType === 'series') {
      const sr = db.series.find(x => x.id === r.targetId);
      if (action === 'remove') { need(sr, '連載不存在'); sr.removed = true; sr.removedReason = r.reason; }
      else if (action === 'regrade') { need(sr && RATINGS.includes(extra), '分級無效'); sr.rating = extra; }
      else if (action === 'ban') { need(sr, '連載不存在'); db.users[sr.authorId].banned = true; }
      else need(action === 'dismiss', '未知的處理方式');
    } else {
      const w = db.works.find(x => x.id === r.targetId);
      if (action === 'remove') { need(w, '作品不存在'); w.status = 'removed'; w.removedReason = r.reason; }
      else if (action === 'regrade') { need(w && RATINGS.includes(extra), '分級無效'); w.rating = extra; }
      else if (action === 'ban') { need(w, '作品不存在'); db.users[w.authorId].banned = true; }
      else need(action === 'dismiss', '未知的處理方式');
    }
    Object.assign(r, { status: 'handled', handledBy: a.id, handledAt: now(), resolution: action }); await save();
  },
  async reset() { need(!CLOUD, '雲端模式不提供重設示範資料'); db = seed(); sess = null; store.removeItem(SK); await save(); }
};
if (typeof module !== 'undefined') module.exports = Api; else g.Api = Api;
})(typeof window !== 'undefined' ? window : globalThis);
