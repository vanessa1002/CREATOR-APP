/* 介面層：路由、頁面與事件。所有資料存取一律透過 Api（js/data.js），不直接碰儲存。 */
(function () {
'use strict';
const A = window.Api, $ = s => document.querySelector(s), app = $('#app');
const RL = { general: '一般', adult: '成人（R18）', sensitive: '爭議' };
const ROLE = { admin: '平台管理員', creator: '受邀創作者', member: '一般會員' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = encodeURIComponent;
let me = null, tt, curWork = null;

/* ---------- 小元件 ---------- */
const P = {
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  feed: '<path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.2"/>',
  plus: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  login: '<path d="M10 17l5-5-5-5M15 12H4M20 4v16"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  shuffle: '<path d="M4 7h4l8 10h4M4 17h4l2-2.5M14 9.5L16 7h4M18 5l2 2-2 2M18 15l2 2-2 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 60; return 245 + h; };
const av = (u, sz = 28) => `<span class="av" style="--s:${sz}px;background:hsl(${hue(u.id)} 52% 46%)" aria-hidden="true">${esc([...(u.name || '?')][0])}</span>`;
const rel = t => { const x = (Date.now() - t) / 1000; if (x < 60) return '剛剛'; if (x < 3600) return Math.floor(x / 60) + ' 分鐘前'; if (x < 86400) return Math.floor(x / 3600) + ' 小時前'; return new Date(t).toLocaleDateString('zh-TW'); };
const view = h => { app.innerHTML = h; window.scrollTo(0, 0); };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); };
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const hidden = w => w.rating === 'adult' || w.rating === 'sensitive'; // 成人與爭議內容預設遮蔽
const cover = w => w.imageUrls[w.cover || 0] || w.imageUrls[0] || '';
const thumb = w => (w.thumbUrls && w.thumbUrls[w.cover || 0]) || cover(w); // 卡片用縮圖，沒有縮圖（外部網址、舊資料）就用原圖

/* ---------- 導覽（桌面側欄＋手機底部分頁列） ---------- */
function nav() {
  const h = location.hash || '#/', it = [{ h: '#/', t: '探索', i: 'compass', re: /^(#\/?|#\/random|#\/(circle|tag|work|series|chapter)\/.*)$/ }];
  if (!me) it.push({ h: '#/login', t: '登入', i: 'login', re: /^#\/login$/ });
  else if (me.ageConfirmedAt) {
    it.push({ h: '#/feed', t: '追蹤動態', i: 'feed', re: /^#\/feed$/ });
    if (me.role === 'creator') it.push({ h: '#/new', t: '發布作品', i: 'plus', re: /^#\/(new|new-series|edit\/.*)$/, cta: 1 });
    if (me.role === 'member') it.push({ h: '#/invite', t: '邀請碼', i: 'key', re: /^#\/invite$/ });
    if (me.role === 'admin') it.push({ h: '#/admin', t: '管理後台', i: 'shield', re: /^#\/admin$/ });
    it.push({ h: '#/u/' + me.id, t: '我的', i: 'user', re: new RegExp('^#/u/' + me.id + '$') });
  }
  $('#nav').innerHTML = it.map(x => `<a class="ni ${x.cta ? 'cta' : ''} ${!x.cta && x.re.test(h) ? 'on' : ''}" href="${x.h}">${ic(x.i)}<span>${x.t}</span></a>`).join('');
  $('#tabbar').innerHTML = it.map(x => `<a class="${x.cta ? 'cta' : ''} ${x.re.test(h) ? 'on' : ''}" href="${x.h}">${ic(x.i)}<span>${x.t}</span></a>`).join('');
  $('#me').innerHTML = me ? `${av(me, 36)}<div class="nm"><b>${esc(me.name)}</b><span class="mut">${ROLE[me.role]}</span></div><button data-act="out">登出</button>` : '';
}

/* ---------- 作品牆 ---------- */
const TYPE = { comic: '漫畫', novel: '小說' }, UNIT = { comic: '話', novel: '章' };
const thImg = (src, seed) => `<img loading="lazy" alt="" src="${esc(src)}" data-s="${esc(seed.slice(0, 80))}" onerror="this.onerror=null;this.src=Api.ph(this.dataset.s)">`;
const tcover = s => `<div class="tcover" style="background:linear-gradient(145deg,hsl(${hue(s.id)} 55% 46%),hsl(${hue(s.id) + 40} 60% 28%))"><span>${TYPE[s.type]}連載</span><b>${esc(s.title)}</b></div>`;
const wCard = (w, u, st) => { const hd = hidden(w);
  return `<a class="card" href="#/${w.status === 'draft' ? 'edit' : 'work'}/${w.id}"><div class="th ${hd ? 'blur' : ''}">${hd && !me ? `<div class="lock">登入後檢視<br>${RL[w.rating]}內容</div>` : thImg(thumb(w), cover(w))}${w.status === 'draft' ? '<span class="badge">草稿</span>' : hd ? `<span class="badge">${RL[w.rating]}</span>` : ''}</div>
    <div class="ci"><b class="ct">${esc(w.title)}</b><span class="ctag">${w.circleTag ? '#' + esc(w.circleTag) : '尚未選擇作品圈'}</span>
    <div class="cf"><span class="au">${av(u, 22)}<span>${esc(u.name)}</span></span><span class="stat" aria-label="表情 ${st.reactions}、留言 ${st.comments}"><span>${ic('heart')}${st.reactions}</span><span>${ic('chat')}${st.comments}</span></span></div></div></a>`; };
const sCard = (s, u) => { const hd = hidden(s), lat = s.latest;
  return `<a class="card scard" href="#/series/${s.id}"><div class="th ${hd ? 'blur' : ''}">${hd && !me ? `<div class="lock">登入後檢視<br>${RL[s.rating]}內容</div>` : s.cardThumb ? thImg(s.cardThumb, s.title) : tcover(s)}<span class="badge ser">連載 · ${TYPE[s.type]}</span>${hd ? `<span class="badge b2">${RL[s.rating]}</span>` : ''}</div>
    <div class="ci"><b class="ct">${esc(s.title)}</b><span class="ctag">#${esc(s.circleTag)}</span><span class="upd">${s.status === 'completed' ? '已完結' : '連載中'} · ${lat ? '更新至 ' + esc(lat.title) : '尚無已發布章節'}</span>
    <div class="cf"><span class="au">${av(u, 22)}<span>${esc(u.name)}</span></span><span class="stat"><span>${s.chapterCount} ${UNIT[s.type]}</span></span></div></div></a>`; };
async function grid(ws) {
  if (!ws.length) return '<p class="empty">這裡還沒有作品。</p>';
  const us = {}; for (const w of ws) us[w.authorId] ||= await A.getUser(w.authorId);
  const st = await A.getStats(ws.filter(w => w.kind !== 'series').map(w => w.id));
  return '<div class="masonry">' + ws.map(w => { const u = us[w.authorId] || { id: '', name: '' }; return w.kind === 'series' ? sCard(w, u) : wCard(w, u, st[w.id]); }).join('') + '</div>';
}

/* ---------- 頁面 ---------- */
async function home(tag) {
  const [cs, ws] = await Promise.all([A.listCircles(), A.listWall(tag ? { tag } : {})]);
  view(`<div class="explore"><form class="search" data-form="search" role="search">${ic('search')}<input name="t" placeholder="輸入 Tag 名稱（精確比對）" aria-label="Tag 名稱" value="${esc(tag && !cs.includes(tag) ? tag : '')}"><button class="pri">搜尋</button></form>
  <div class="chiprow"><a class="chip ${!tag ? 'on' : ''}" href="#/">全部</a>${cs.map(c => `<a class="chip ${c === tag ? 'on' : ''}" href="#/circle/${enc(c)}">#${esc(c)}</a>`).join('')}<a class="chip" href="#/random">${ic('shuffle')}跨圈隨機探索</a></div></div>
  ${tag ? `<h1 class="pt">#${esc(tag)} <small>${ws.length} 件作品／連載</small></h1>` : ''}${await grid(ws)}`);
}

async function random() {
  const ws = await A.listRandom(12);
  view(`<div class="rhead2"><h1 class="pt">跨圈隨機探索 <small>隨機 ${ws.length} 件公開的一般分級作品</small></h1><button class="pri" data-act="reroll">${ic('shuffle')} 再抽一次</button></div>${await grid(ws)}`);
}

async function work(id) {
  const w = await A.getWork(id);
  if (!w || (w.status !== 'active' && !(me && (me.id === w.authorId || me.role === 'admin')))) return view('<p class="empty">作品不存在或已下架。<a href="#/">回到探索</a></p>');
  const u = await A.getUser(w.authorId), own = me?.id === w.authorId, fol = me && !own ? await A.isFollowing(w.authorId) : false, hd = hidden(w);
  const live = w.status === 'active', rx = live ? await A.getReactions(w.id) : null; curWork = w.id;
  const imgs = w.imageUrls.map(s => hd && !me
    ? `<div class="cover veil"><div class="ov"><p>此作品標示為${RL[w.rating]}內容</p><a class="btn" href="#/login">登入後檢視</a></div></div>`
    : `<div class="cover ${hd ? 'veil' : ''}"><img src="${esc(s)}" data-s="${esc(s.slice(0, 80))}" alt="${esc(w.title)}" onerror="this.onerror=null;this.src=Api.ph(this.dataset.s)">${hd ? `<div class="ov"><p>此作品標示為${RL[w.rating]}內容</p><button data-act="show">顯示內容</button></div>` : ''}</div>`).join('');
  view(`${w.status === 'draft' ? `<div class="warn">這是草稿，尚未公開。<a class="btn" href="#/edit/${w.id}">繼續編輯</a></div>` : ''}${w.status === 'removed' ? `<div class="warn">此作品已下架，原因：${esc(w.removedReason)}。${me?.role === 'admin' ? `<button data-act="restore" data-id="${w.id}">恢復上架</button>` : '修正分級後可請管理員恢復。'}</div>` : ''}
  <article class="detail"><div class="imgs">${imgs}</div><aside class="info"><h1>${esc(w.title)}</h1>
  <a class="authorbar" href="#/u/${esc(u.id)}">${av(u, 44)}<div><b>${esc(u.name)}</b><span class="mut">${ROLE[u.role]}</span></div></a>
  <div class="row">${hd ? `<span class="tag">${RL[w.rating]}</span>` : ''}</div>
  <p>${esc(w.description)}</p>${w.inspirationSource ? `<p class="mut">靈感來源：${esc(w.inspirationSource)}</p>` : ''}
  <div class="chips"><a href="#/circle/${enc(w.circleTag)}">#${esc(w.circleTag)}</a>${w.tags.map(t => `<a href="#/tag/${enc(t)}">#${esc(t)}</a>`).join('')}</div>
  <div class="row">${own && w.status !== 'removed' ? `<a class="btn" href="#/edit/${w.id}">編輯</a><button class="danger" data-act="del" data-id="${w.id}">刪除</button>` : ''}
  ${me && !own ? `<button class="${fol ? '' : 'pri'}" data-act="fol" data-id="${esc(u.id)}">${fol ? '取消追蹤' : '追蹤作者'}</button><button data-act="rpt">檢舉</button>` : ''}
  ${!me ? '<a class="btn" href="#/login">登入後追蹤</a>' : ''}</div>
  <form id="rf" class="panel stack" data-form="report" data-id="${w.id}" hidden style="margin-top:14px"><label>檢舉原因<select name="reason"><option>成人內容未標示</option><option>侵權</option><option>騷擾</option><option>其他</option></select></label><label>補充說明（選填）<textarea name="note" rows="3" maxlength="200"></textarea></label><button class="pri">送出檢舉</button></form>
  ${live ? `<div class="rxbar" role="group" aria-label="表情">${A.reactionTypes.map(([k, t]) => `<button class="rx ${rx.mine.includes(k) ? 'on' : ''}" aria-pressed="${rx.mine.includes(k)}" data-act="react" data-id="${w.id}" data-t="${k}">${t} <b>${rx.counts[k]}</b></button>`).join('')}</div>` : ''}</aside></article>${live ? await commentsSection(w) : ''}`);
}

/* ---------- 留言與表情 ---------- */
async function commentsSection(w) {
  const cm = await A.listComments(w.id), cu = {}; for (const c of cm) cu[c.userId] ||= await A.getUser(c.userId);
  const reasons = '<option>成人內容未標示</option><option>侵權</option><option>騷擾</option><option>其他</option>';
  return `<section class="comments" id="comments"><h2>留言（${cm.length}）</h2>
  ${me ? `<form class="cform" data-form="comment" data-id="${w.id}"><textarea name="text" rows="3" maxlength="200" placeholder="寫下你的想法（200 字內）" aria-label="留言內容" required></textarea><div class="row"><span class="mut cc">0 / 200</span><button class="pri">送出留言</button></div></form>` : '<p class="mut"><a href="#/login" style="color:var(--pri);text-decoration:underline">登入</a>後即可留言與按表情。</p>'}
  ${cm.length ? `<ul class="cmts">${cm.map(c => { const u = cu[c.userId] || { id: '', name: '已刪除的使用者' }; return `<li class="cmt">${av(u, 36)}<div class="cb"><div class="ch"><a href="#/u/${esc(u.id)}"><b>${esc(u.name)}</b></a><span class="mut">${rel(c.createdAt)}</span></div><p>${esc(c.text)}</p>
  <div class="row ca">${me && (me.id === c.userId || me.role === 'admin') ? `<button class="link" data-act="cdel" data-id="${c.id}">刪除</button>` : ''}${me && me.id !== c.userId ? `<button class="link" data-act="crpt" data-id="${c.id}">檢舉</button>` : ''}</div>
  ${me && me.id !== c.userId ? `<form class="panel stack" data-form="creport" data-id="${c.id}" hidden><label>檢舉原因<select name="reason">${reasons}</select></label><label>補充說明（選填）<textarea name="note" rows="2" maxlength="200"></textarea></label><button class="pri">送出檢舉</button></form>` : ''}</div></li>`; }).join('')}</ul>` : '<p class="empty">還沒有留言，來說第一句吧。</p>'}</section>`;
}
async function refreshComments(id) { const w = await A.getWork(id), el = $('#comments'); if (w && el && curWork === id) el.outerHTML = await commentsSection(w); }
async function refreshReactions(id) {
  const rx = await A.getReactions(id);
  document.querySelectorAll('.rx').forEach(b => { const on = rx.mine.includes(b.dataset.t); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('b').textContent = rx.counts[b.dataset.t]; });
}

let ed = { imgs: [], th: {}, cover: 0, busy: 0, tok: {}, max: 10, cv: true };
function tiles() {
  const box = $('#tiles'); if (!box) return;
  box.innerHTML = ed.imgs.map((s, i) => `<div class="tile ${i === ed.cover ? 'is-cover' : ''}"><img src="${esc(ed.th[s] || s)}" data-s="${esc(s.slice(0, 80))}" alt="圖片 ${i + 1}" onerror="this.onerror=null;this.src=Api.ph(this.dataset.s)">${ed.cv && i === ed.cover ? '<span class="badge">封面</span>' : ''}<div class="tb"><button type="button" data-act="tmv" data-i="${i}" data-d="-1" aria-label="往前移" ${i === 0 ? 'disabled' : ''}>←</button><button type="button" data-act="tmv" data-i="${i}" data-d="1" aria-label="往後移" ${i === ed.imgs.length - 1 ? 'disabled' : ''}>→</button>${ed.cv ? `<button type="button" data-act="tcv" data-i="${i}" ${i === ed.cover ? 'disabled' : ''}>設為封面</button>` : ''}<button type="button" class="danger" data-act="tdel" data-i="${i}" aria-label="刪除這張圖片">刪除</button></div></div>`).join('');
  $('#tcount').textContent = `${ed.imgs.length} / ${ed.max} 張`;
}
async function addFiles(files) {
  const list = [...files].filter(f => /^image\//.test(f.type));
  if (!list.length) return toast('請選擇圖片檔（jpg、png、webp、gif）');
  const room = ed.max - ed.imgs.length; if (room <= 0) return toast(`最多 ${ed.max} 張圖片`);
  if (list.length > room) toast(`最多 ${ed.max} 張，只加入前 ${room} 張`);
  const tok = ed.tok, st = $('#tstatus'); ed.busy++; st.textContent = '處理圖片中…';
  try { for (const f of list.slice(0, room)) { try { const u = await A.uploadImage(f); if (ed.tok !== tok) return; ed.imgs.push(u.url); ed.th[u.url] = u.thumb; tiles(); } catch (e) { toast(f.name + '：' + e.message); } } }
  finally { if (ed.tok === tok) { ed.busy--; st.textContent = ''; } }
}

async function editor(id) {
  if (!me) return go('#/login');
  if (me.role !== 'creator') return view('<p class="empty">僅受邀創作者可發布作品。<a href="#/invite">輸入邀請碼</a></p>');
  const cs = await A.listCircles(), w = id ? await A.getWork(id) : null;
  if (id && (!w || w.authorId !== me.id || w.status === 'removed')) return view('<p class="empty">找不到可編輯的作品。</p>');
  const v = w || { title: '', description: '', imageUrls: [], circleTag: '', tags: [], rating: '', inspirationSource: '', cover: 0 };
  ed = { imgs: v.imageUrls.slice(), th: Object.fromEntries(v.imageUrls.map((u, i) => [u, (v.thumbUrls || [])[i] || ''])), cover: v.cover || 0, busy: 0, tok: {}, max: 10, cv: true };
  const isDraft = !w || w.status === 'draft';
  view(`<h1 class="page">${w ? (isDraft ? '編輯草稿' : '編輯作品') : '發布作品'}</h1>${w ? '' : '<div class="seg"><a class="on" href="#/new">單張作品</a><a href="#/new-series">分章連載</a></div>'}<form class="panel stack editor" data-form="work" data-id="${esc(id)}">
  <div><label for="fi">作品圖片（1–10 張）</label>
  <div class="drop" id="drop"><input id="fi" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden><button type="button" class="pri" data-act="pick">選擇圖片</button><p class="mut">或把圖片拖曳到這裡。大圖會自動壓縮，GIF 會轉為靜態圖片。</p></div>
  <p class="mut"><span id="tcount"></span> <span id="tstatus" role="status"></span></p><div id="tiles" class="tiles"></div></div>
  <label>標題<input name="title" required maxlength="60" value="${esc(w && v.title === '未命名草稿' ? '' : v.title)}"></label>
  <label>說明<textarea name="description" rows="3">${esc(v.description)}</textarea></label>
  <label>官方作品圈 Tag（發布必選）<select name="circleTag" required><option value="">請選擇</option>${cs.map(c => `<option ${c === v.circleTag ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
  <label>其他 Tag（以逗號分隔，最多 4 個，每個 20 字內）<input name="tags" value="${esc(v.tags.join(','))}"></label>
  <label>內容分級（發布必選；未標示經查實將下架）<select name="rating" required><option value="">請選擇</option>${Object.entries(RL).map(([k, t]) => `<option value="${k}" ${k === v.rating ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label>靈感來源（選填）<input name="inspirationSource" value="${esc(v.inspirationSource)}"></label>
  <div class="row">${isDraft ? '<button type="submit" name="intent" value="draft" formnovalidate>儲存草稿</button>' : ''}<button type="submit" name="intent" value="publish" class="pri">${w && !isDraft ? '儲存變更' : '發布作品'}</button></div></form>`);
  tiles();
}

/* ---------- 分章連載 ---------- */
const sc = { cover: '', thumb: '', busy: 0 };
const dstr = t => new Date(t).toLocaleDateString('zh-TW');
const rsGet = () => { try { return { fs: 18, lh: 1.9, pw: 720, ...JSON.parse(localStorage.getItem('tp_reader') || '{}') }; } catch { return { fs: 18, lh: 1.9, pw: 720 }; } };
const rsSet = o => { try { localStorage.setItem('tp_reader', JSON.stringify(o)); } catch { /* 無法儲存時仍可使用本次設定 */ } };

async function seriesPage(id) {
  const s = await A.getSeries(id);
  if (!s) return view('<p class="empty">連載不存在或尚未有公開章節。<a href="#/">回到探索</a></p>');
  const [u, chs] = await Promise.all([A.getUser(s.authorId), A.listChapters(id)]);
  const own = me?.id === s.authorId, fol = me && !own ? await A.isFollowing(u.id) : false, hd = hidden(s), un = UNIT[s.type];
  const pubs = chs.filter(c => c.status === 'published');
  const th = hd && !me ? `<div class="lock">登入後檢視<br>${RL[s.rating]}內容</div>` : s.thumb ? `<img src="${esc(s.thumb)}" data-s="${esc(s.title)}" alt="${esc(s.title)}" onerror="this.onerror=null;this.src=Api.ph(this.dataset.s)">` : tcover(s);
  view(`${s.removed ? `<div class="warn">此連載已下架，原因：${esc(s.removedReason)}。${me?.role === 'admin' ? `<button data-act="restoreS" data-id="${s.id}">恢復上架</button>` : ''}</div>` : ''}
  <section class="shead"><div class="sc th ${hd ? 'blur' : ''}">${th}</div><div class="grow"><div class="row"><span class="tag">連載 · ${TYPE[s.type]}</span><span class="tag">${s.status === 'completed' ? '已完結' : '連載中'}</span>${hd ? `<span class="tag">${RL[s.rating]}</span>` : ''}</div>
  <h1>${esc(s.title)}</h1><a class="authorbar" href="#/u/${esc(u.id)}">${av(u, 40)}<div><b>${esc(u.name)}</b><span class="mut">${ROLE[u.role]}</span></div></a>
  <p>${esc(s.description) || '尚無簡介'}</p><div class="chips"><a href="#/circle/${enc(s.circleTag)}">#${esc(s.circleTag)}</a>${s.tags.map(t => `<a href="#/tag/${enc(t)}">#${esc(t)}</a>`).join('')}</div>
  <div class="row">${pubs.length ? `<a class="btn pri" href="#/chapter/${pubs[0].id}">從頭閱讀</a>` : ''}${pubs.length > 1 ? `<a class="btn" href="#/chapter/${pubs[pubs.length - 1].id}">讀最新${un}</a>` : ''}
  ${own && !s.removed ? `<a class="btn" href="#/series/${s.id}/new">新增${un}</a><a class="btn" href="#/series/${s.id}/edit">編輯連載</a><button class="danger" data-act="sdel" data-id="${s.id}">刪除連載</button>` : ''}
  ${me && !own ? `<button class="${fol ? '' : 'pri'}" data-act="fol" data-id="${esc(u.id)}">${fol ? '取消追蹤' : '追蹤作者'}</button><button data-act="rpt">檢舉</button>` : ''}${!me ? '<a class="btn" href="#/login">登入後追蹤</a>' : ''}</div>
  <form id="rf" class="panel stack" data-form="report" data-type="series" data-id="${s.id}" hidden style="margin-top:14px"><label>檢舉原因<select name="reason"><option>成人內容未標示</option><option>侵權</option><option>騷擾</option><option>其他</option></select></label><label>補充說明（選填）<textarea name="note" rows="3" maxlength="200"></textarea></label><button class="pri">送出檢舉</button></form></div></section>
  <h2>章節目錄（${pubs.length}）</h2>${chs.length ? `<ol class="chlist">${chs.map(c => `<li class="${c.status === 'draft' ? 'isdraft' : ''}"><a class="chlink" href="#/${c.status === 'draft' ? `chapter/${c.id}/edit` : `chapter/${c.id}`}"><span class="chn">${c.status === 'draft' ? '草稿' : `第 ${c.order} ${un}`}</span><b>${esc(c.title)}</b><span class="mut">${c.status === 'draft' ? '僅自己可見' : dstr(c.publishedAt)} · ${s.type === 'comic' ? c.pages + ' 頁' : c.chars + ' 字'}</span></a>${own ? `<span class="row"><a class="btn sm" href="#/chapter/${c.id}/edit">編輯</a></span>` : ''}</li>`).join('')}</ol>` : '<p class="empty">還沒有章節。</p>'}`);
}

async function seriesEditor(id) {
  if (!me) return go('#/login');
  if (me.role !== 'creator') return view('<p class="empty">僅受邀創作者可發起連載。<a href="#/invite">輸入邀請碼</a></p>');
  const cs = await A.listCircles(), s = id ? await A.getSeries(id) : null;
  if (id && (!s || s.authorId !== me.id || s.removed)) return view('<p class="empty">找不到可編輯的連載。</p>');
  const v = s || { type: 'comic', title: '', description: '', cover: '', status: 'ongoing', circleTag: '', tags: [], rating: '' };
  sc.cover = v.cover; sc.thumb = v.coverThumb || ''; sc.busy = 0;
  view(`<h1 class="page">${s ? '編輯連載' : '發起連載'}</h1>${s ? '' : '<div class="seg"><a href="#/new">單張作品</a><a class="on" href="#/new-series">分章連載</a></div>'}
  <form class="panel stack editor" data-form="series" data-id="${esc(id)}">
  <fieldset class="typesel" ${s ? 'disabled' : ''}><legend>連載類型${s ? '（建立後不可更改）' : ''}</legend><label><input type="radio" name="type" value="comic" ${v.type === 'comic' ? 'checked' : ''}> 漫畫（每章為多張圖片，垂直捲動閱讀）</label><label><input type="radio" name="type" value="novel" ${v.type === 'novel' ? 'checked' : ''}> 小說（每章為純文字）</label></fieldset>
  <label>連載標題<input name="title" required maxlength="60" value="${esc(v.title)}"></label>
  <label>簡介<textarea name="description" rows="3">${esc(v.description)}</textarea></label>
  <div><label>封面圖片（選填；漫畫未設定時以第一章第一頁代替）</label><div class="row" style="margin-top:6px"><input id="sfi" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden><button type="button" data-act="spick">選擇封面</button><button type="button" data-act="sclr" id="sclr" ${v.cover ? '' : 'hidden'}>移除封面</button><span class="mut" id="sst" role="status"></span></div><div id="spv" class="spv">${v.cover ? `<img src="${esc(v.cover)}" alt="封面預覽">` : ''}</div></div>
  <label>連載狀態<select name="status"><option value="ongoing" ${v.status === 'ongoing' ? 'selected' : ''}>連載中</option><option value="completed" ${v.status === 'completed' ? 'selected' : ''}>已完結</option></select></label>
  <label>官方作品圈 Tag<select name="circleTag" required><option value="">請選擇</option>${cs.map(c => `<option ${c === v.circleTag ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
  <label>其他 Tag（以逗號分隔，最多 4 個，每個 20 字內）<input name="tags" value="${esc(v.tags.join(','))}"></label>
  <label>內容分級（未標示經查實將下架）<select name="rating" required><option value="">請選擇</option>${Object.entries(RL).map(([k, t]) => `<option value="${k}" ${k === v.rating ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <div class="row"><button class="pri">${s ? '儲存變更' : '建立連載'}</button></div>${s ? '' : '<p class="mut">建立後即可新增章節；連載會在第一個章節發布後出現在作品牆。</p>'}</form>`);
}
function spreview() { const p = $('#spv'); if (!p) return; p.innerHTML = sc.cover ? `<img src="${esc(sc.cover)}" alt="封面預覽">` : ''; $('#sclr').hidden = !sc.cover; }

async function chapterEditor(id, sid) {
  if (!me) return go('#/login');
  const c = id ? await A.getChapter(id) : null, s = c ? c.series : await A.getSeries(sid);
  if (!s || s.authorId !== me.id || s.removed || (id && !c)) return view('<p class="empty">找不到可編輯的章節。</p>');
  const comic = s.type === 'comic', un = UNIT[s.type], isDraft = !c || c.status === 'draft';
  ed = { imgs: c ? c.imageUrls.slice() : [], th: {}, cover: 0, busy: 0, tok: {}, max: A.limits.maxChapterImages, cv: false };
  const text = c ? c.text : '';
  view(`<p><a class="link" href="#/series/${s.id}">← ${esc(s.title)}</a></p><h1 class="page">${c ? (isDraft ? `編輯${un}草稿` : `編輯${un}`) : `新增${un}`}</h1>
  <form class="panel stack editor" data-form="chapter" data-id="${esc(id)}" data-sid="${s.id}">
  <label>${un}標題<input name="title" required maxlength="60" value="${esc(c && c.title === '未命名章節' ? '' : c?.title || '')}"></label>
  ${comic ? `<div><label for="fi">漫畫圖片（依序由上而下閱讀，最多 ${ed.max} 張）</label><div class="drop" id="drop"><input id="fi" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden><button type="button" class="pri" data-act="pick">選擇圖片</button><p class="mut">或把圖片拖曳到這裡。大圖會自動壓縮。示範版圖片存於瀏覽器，數量過多可能超出儲存空間。</p></div><p class="mut"><span id="tcount"></span> <span id="tstatus" role="status"></span></p><div id="tiles" class="tiles"></div></div>`
  : `<label>小說內容（${A.limits.maxChapterChars.toLocaleString()} 字內，換行會保留）<textarea name="text" rows="18" class="novel-ta" data-max="${A.limits.maxChapterChars}" required>${esc(text)}</textarea></label><p class="mut"><span id="tc">${[...text].length}</span> / ${A.limits.maxChapterChars.toLocaleString()} 字</p>`}
  <div class="row">${isDraft ? '<button type="submit" name="intent" value="draft" formnovalidate>儲存草稿</button>' : ''}<button type="submit" name="intent" value="publish" class="pri">${c && !isDraft ? '儲存變更' : `發布${un}`}</button>${c ? `<button type="button" class="danger" data-act="chdel" data-id="${c.id}" data-sid="${s.id}">刪除${un}</button>` : ''}</div></form>`);
  if (comic) tiles();
}

/* 閱讀頁 */
let rd = null, lastSel = null;
const renderText = (text, hls) => { let pos = 0, out = ''; for (const h of [...hls].sort((a, b) => a.start - b.start)) { const st = Math.max(h.start, pos); if (h.end <= st) continue; out += esc(text.slice(pos, st)) + `<mark class="hl ${h.color}" data-id="${h.id}">${esc(text.slice(st, h.end))}</mark>`; pos = h.end; } return out + esc(text.slice(pos)); };
function hlList() {
  const el = $('#hllist'); if (!el) return;
  el.innerHTML = `<summary>我的重點（${rd.hls.length}）</summary>${rd.hls.length ? `<ul class="hlul">${rd.hls.map(h => `<li><span class="dot ${h.color}"></span><button class="link hlgo" data-act="hlgo" data-id="${h.id}">${esc(rd.text.slice(h.start, h.end).replace(/\s+/g, ' ').slice(0, 60))}${h.end - h.start > 60 ? '…' : ''}</button><button class="link" data-act="hlrm" data-id="${h.id}" aria-label="移除這則標示">移除</button></li>`).join('')}</ul>` : '<p class="mut">選取文字（電腦拖曳、手機長按）後，選擇顏色即可標示重點。標示只有你自己看得到。</p>'}`;
}
function hlPaint() { const t = $('#rtext'); if (t) t.innerHTML = renderText(rd.text, rd.hls); hlList(); }
function selOffsets() {
  const sel = getSelection(), root = $('#rtext'); if (!root || !sel.rangeCount || sel.isCollapsed) return null;
  const r = sel.getRangeAt(0); if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return null;
  const at = (n, o) => { const g = document.createRange(); g.selectNodeContents(root); g.setEnd(n, o); return g.toString().length; };
  const a = at(r.startContainer, r.startOffset), b = at(r.endContainer, r.endOffset); return b > a ? { start: a, end: b } : null;
}
function hlBar(mode, id) {
  const b = $('#hlbar'); if (!b) return;
  if (!mode) { b.hidden = true; return; }
  b.hidden = false; b.dataset.m = mode === 'rm' ? 'rm' : '';
  b.innerHTML = mode === 'add' ? `<span>標示重點</span>${A.highlightColors.map(c => `<button class="hc ${c}" data-act="hladd" data-c="${c}" aria-label="${{ yellow: '黃色', green: '綠色', pink: '粉色' }[c]}螢光筆"></button>`).join('')}` : `<span>已標示</span><button data-act="hlrm" data-id="${id}">移除標示</button>`;
}
async function chapterPage(id) {
  const c = await A.getChapter(id);
  if (!c || c.status !== 'published') return view('<p class="empty">章節不存在或尚未發布。<a href="#/">回到探索</a></p>');
  const s = c.series, [u, nv] = await Promise.all([A.getUser(s.authorId), A.chapterNav(id)]), hd = hidden(s), un = UNIT[s.type], rs = rsGet(), comic = s.type === 'comic';
  const hls = !comic && me ? await A.listHighlights(id) : []; rd = comic ? null : { id, text: c.text, hls }; lastSel = null;
  const locked = hd && !me;
  const body = locked ? `<div class="panel"><p>此連載標示為${RL[s.rating]}內容，請登入後閱讀。</p><a class="btn pri" href="#/login">登入</a></div>`
    : `<div class="rwrap ${hd ? 'rveil' : ''}">${comic ? `<div class="comic">${c.imageUrls.map((x, i) => `<img src="${esc(x)}" data-s="${esc(x.slice(0, 80))}" alt="第 ${i + 1} 頁" loading="lazy" onerror="this.onerror=null;this.src=Api.ph(this.dataset.s)">`).join('')}</div>`
      : `<div class="reader" id="reader" style="--fs:${rs.fs}px;--lh:${rs.lh};--pw:${rs.pw}px"><div class="rin" id="rtext">${renderText(c.text, hls)}</div></div>`}${hd ? `<div class="ov2"><p>此連載標示為${RL[s.rating]}內容</p><button data-act="rshow">顯示內容</button></div>` : ''}</div>`;
  const navs = `<nav class="chnav"><a class="btn ${nv.prev ? '' : 'off'}" ${nv.prev ? `href="#/chapter/${nv.prev.id}"` : 'aria-disabled="true"'}>← 上一${un}</a><a class="btn" href="#/series/${s.id}">目錄</a><a class="btn ${nv.next ? 'pri' : 'off'}" ${nv.next ? `href="#/chapter/${nv.next.id}"` : 'aria-disabled="true"'}>下一${un} →</a></nav>`;
  view(`<div class="rhead"><a class="link" href="#/series/${s.id}">← ${esc(s.title)}</a><h1>第 ${c.order} ${un}　${esc(c.title)}</h1><span class="mut">${esc(u.name)} · ${dstr(c.publishedAt)}</span></div>
  ${comic ? '' : `<div class="rtools" role="group" aria-label="閱讀設定"><span class="rt">字級<button data-act="fsz" data-d="-2" aria-label="縮小字體">A−</button><b id="fsv">${rs.fs}</b><button data-act="fsz" data-d="2" aria-label="放大字體">A＋</button></span>
  <label class="rt">行距<input type="range" min="1.4" max="2.6" step="0.1" value="${rs.lh}" data-rs="lh" aria-label="行距"></label>
  <label class="rt">頁寬<select data-rs="pw" aria-label="頁寬">${[[560, '窄'], [720, '中'], [900, '寬']].map(([v, t]) => `<option value="${v}" ${v == rs.pw ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <span class="rt mut">${me ? '選取文字即可用螢光筆標示重點' : '登入後可用螢光筆標示重點'}</span></div>`}
  ${body}${navs}${!comic && me && !locked ? '<details class="panel hllist" id="hllist"></details><div id="hlbar" class="hlbar" hidden></div>' : ''}`);
  if (rd && me) hlList();
}

const commissionPanel = u => { const c = u.commission; if (!c) return '';
  const link = /^https?:\/\//i.test(c.contact) ? `<a href="${esc(c.contact)}" target="_blank" rel="noopener noreferrer">${esc(c.contact)}</a>` : esc(c.contact);
  return `<section class="panel comm ${c.status}"><div class="row"><span class="tag ${c.status === 'open' ? 'ok' : ''}">${c.status === 'open' ? '開放委託' : '暫停委託'}</span><b>委託資訊</b></div>${c.note ? `<p>${esc(c.note)}</p>` : ''}${c.price ? `<p class="mut">價目：${esc(c.price)}</p>` : ''}${c.contact ? `<p class="mut">聯絡方式：${link}</p>` : ''}<p class="mut" style="font-size:12px">平台不處理付款與聯絡，請自行與作者確認並注意交易安全。</p></section>`; };
async function profile(id) {
  const u = await A.getUser(id);
  if (!u) return view('<p class="empty">找不到這位使用者。</p>');
  const ws = await A.listWorks({ authorId: id }), own = me?.id === id, fol = me && !own ? await A.isFollowing(id) : false;
  const drafts = own ? await A.listWorks({ authorId: id, status: 'draft' }) : [], sr = await A.listSeries({ authorId: id });
  view(`<section class="panel prof">${av(u, 84)}<div class="grow"><h1>${esc(u.name)}</h1><p>${esc(u.bio) || '尚無簡介'}</p>
  ${u.links.length ? `<p class="mut">${u.links.map(l => `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('<br>')}</p>` : ''}<span class="tag">${ROLE[u.role]}</span></div>
  ${me && !own ? `<button class="${fol ? '' : 'pri'}" data-act="fol" data-id="${esc(id)}">${fol ? '取消追蹤' : '追蹤'}</button>` : ''}${own ? '<button data-act="out">登出</button>' : ''}</section>
  ${commissionPanel(u)}
  ${own ? `<details class="panel"><summary>編輯個人頁</summary><form class="stack" style="max-width:560px" data-form="profile"><label>顯示名稱<input name="name" required maxlength="30" value="${esc(u.name)}"></label><label>簡介<textarea name="bio" rows="3">${esc(u.bio)}</textarea></label><label>外部連結（每行一個，須為 http 或 https）<textarea name="links" rows="2">${esc(u.links.join('\n'))}</textarea></label>${u.role === 'creator' ? `<fieldset class="typesel"><legend>委託資訊（只公布資訊，平台不處理付款與聯絡）</legend><label>委託狀態<select name="cstatus"><option value="">不公布</option><option value="open" ${u.commission?.status === 'open' ? 'selected' : ''}>開放委託</option><option value="paused" ${u.commission?.status === 'paused' ? 'selected' : ''}>暫停委託</option></select></label><label>說明（300 字內）<textarea name="cnote" rows="3" maxlength="300">${esc(u.commission?.note)}</textarea></label><label>價目（100 字內）<input name="cprice" maxlength="100" value="${esc(u.commission?.price)}"></label><label>外部聯絡方式（網址或文字，200 字內）<input name="ccontact" maxlength="200" value="${esc(u.commission?.contact)}"></label></fieldset>` : ''}<button class="pri">儲存變更</button></form></details>` : ''}
  ${own && me.role === 'creator' ? '<div class="row" style="margin-bottom:6px"><a class="btn pri" href="#/new">發布作品</a><a class="btn" href="#/new-series">發起連載</a></div>' : ''}${sr.length ? `<h2>連載（${sr.length}）</h2>${await grid(sr)}` : ''}<h2>作品</h2>${await grid(ws)}${drafts.length ? `<h2>草稿（${drafts.length}）</h2>${await grid(drafts)}` : ''}`);
}

async function feed() {
  if (!me) return go('#/login');
  const ws = await A.listFeed();
  view(`<h1 class="page">追蹤動態</h1>${ws.length ? await grid(ws) : '<p class="empty">還沒有動態。到<a href="#/">探索</a>追蹤作者，他們的新作品會出現在這裡。</p>'}`);
}

function login() {
  const fb = !!window.FIREBASE_CONFIG?.apiKey, demo = !fb;
  const demos = `<div class="stack">${A.demoAccounts().map(([i, n]) => `<button data-act="in" data-id="${i}">${esc(n)}</button>`).join('')}</div>`;
  view(`<section class="panel narrow"><h1>登入</h1>${fb ? `<p class="mut">使用 Google 帳號登入，第一次登入會建立一般會員，接著完成 18+ 聲明。</p>${location.protocol === 'file:' ? '<div class="warn">Google 登入無法在「直接開啟檔案」的網址使用，請透過 GitHub Pages 或本機伺服器（例如 python3 -m http.server）開啟。</div>' : ''}<button class="pri gbtn" data-act="glogin">使用 Google 登入</button>` : '<p class="mut">示範版以模擬的 Google 登入代替，請選擇測試帳號。</p>'}${demo ? demos : ''}</section>`);
}

function gate() {
  view(`<section class="panel narrow"><h1>歡迎加入</h1><p>本站僅供 18 歲以上使用者。請閱讀社群規範並確認年齡後繼續。</p>
  <ul><li>發布作品時必須正確標示內容分級，未標示經查實將下架。</li><li>成人與爭議內容預設遮蔽。</li><li>尊重創作者，禁止侵權與騷擾。</li></ul>
  <form class="stack" data-form="gate"><label><input type="checkbox" name="ok" required> 我已年滿 18 歲，並同意社群規範</label><button class="pri">確認並繼續</button></form></section>`);
}

function invite() {
  if (!me) return go('#/login');
  if (me.role !== 'member') return view('<p class="empty">你已具備發文資格或不需要邀請碼。</p>');
  view(`<section class="panel narrow"><h1>輸入邀請碼</h1><p class="mut">收到管理員發放的邀請碼後，即可成為受邀創作者並發布作品。</p><form class="stack" data-form="invite"><label>邀請碼<input name="code" required placeholder="例如 FOUNDER-001"></label><button class="pri">兌換邀請碼</button></form></section>`);
}

async function admin() {
  if (me?.role !== 'admin') return view('<p class="empty">僅平台管理員可進入管理後台。</p>');
  const [rs, iv, cs, rm, rms] = await Promise.all([A.listReports(), A.listInvites(), A.listCircles(), A.listWorks({ status: 'removed' }), A.listSeries({ removed: true })]);
  const pend = rs.filter(r => r.status === 'pending');
  let rows = '';
  for (const r of pend) {
    if (r.targetType === 'comment') {
      const c = await A.getComment(r.targetId), cu = c ? await A.getUser(c.userId) : null;
      rows += `<div class="panel"><p><span class="tag">留言</span> <span class="tag">${esc(r.reason)}</span> ${c ? `<a href="#/work/${esc(c.workId)}">前往作品</a>` : ''}</p><p>${c ? `${esc(cu?.name || '')}：${esc(c.text)}` : '（留言已刪除）'}</p><p class="mut">${esc(r.note) || '無補充說明'}</p>
      <div class="row"><button data-act="rdismiss" data-id="${r.id}">駁回</button><button data-act="rremove" data-id="${r.id}">刪除留言</button><button class="danger" data-act="rban" data-id="${r.id}">停權留言者</button></div></div>`;
      continue;
    }
    if (r.targetType === 'series') {
      const sr = await A.getSeries(r.targetId);
      rows += `<div class="panel"><p><span class="tag">連載</span> <a href="#/series/${esc(r.targetId)}"><b>${esc(sr?.title || '（連載已刪除）')}</b></a> <span class="tag">${esc(r.reason)}</span></p><p class="mut">${esc(r.note) || '無補充說明'}</p>
      <div class="row"><button data-act="rdismiss" data-id="${r.id}">駁回</button><button data-act="rremove" data-id="${r.id}">下架連載</button><select id="g${r.id}" aria-label="新分級">${Object.entries(RL).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><button data-act="rgrade" data-id="${r.id}">調整分級</button><button class="danger" data-act="rban" data-id="${r.id}">停權作者</button></div></div>`;
      continue;
    }
    const w = await A.getWork(r.targetId);
    rows += `<div class="panel"><p><a href="#/work/${esc(r.targetId)}"><b>${esc(w?.title || '（作品已刪除）')}</b></a> <span class="tag">${esc(r.reason)}</span></p><p class="mut">${esc(r.note) || '無補充說明'}</p>
    <div class="row"><button data-act="rdismiss" data-id="${r.id}">駁回</button><button data-act="rremove" data-id="${r.id}">下架作品</button><select id="g${r.id}" aria-label="新分級">${Object.entries(RL).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><button data-act="rgrade" data-id="${r.id}">調整分級</button><button class="danger" data-act="rban" data-id="${r.id}">停權作者</button></div></div>`;
  }
  const done = rs.filter(r => r.status === 'handled').length;
  view(`<h1 class="page">管理後台</h1><h2>待處理檢舉（${pend.length}）</h2>${rows || '<p class="empty">目前沒有待處理檢舉。</p>'}<p class="mut">已處理 ${done} 件</p>
  <h2>邀請碼</h2><div class="panel"><button class="pri" data-act="mkinv">產生邀請碼</button><ul class="list">${iv.map(i => `<li><code>${esc(i.code)}</code> ${i.revoked ? '已撤銷' : i.usedBy ? '已使用' : '未使用'}${!i.usedBy && !i.revoked ? ` <button data-act="revoke" data-id="${esc(i.code)}">撤銷</button>` : ''}</li>`).join('')}</ul></div>
  <h2>官方作品圈 Tag</h2><div class="panel"><div class="chips">${cs.map(c => `<a>#${esc(c)}</a>`).join('')}</div><form class="inline" data-form="circle"><input name="name" required maxlength="20" placeholder="新作品圈名稱" aria-label="新作品圈名稱"><button class="pri">新增</button></form></div>
  <h2>已下架作品（${rm.length}）</h2>${rm.length ? `<ul class="list panel">${rm.map(w => `<li><a href="#/work/${w.id}">${esc(w.title)}</a>：${esc(w.removedReason)}</li>`).join('')}</ul>` : '<p class="empty">沒有下架作品。</p>'}
  <h2>已下架連載（${rms.length}）</h2>${rms.length ? `<ul class="list panel">${rms.map(x => `<li><a href="#/series/${x.id}">${esc(x.title)}</a>：${esc(x.removedReason)} <button data-act="restoreS" data-id="${x.id}">恢復上架</button></li>`).join('')}</ul>` : '<p class="empty">沒有下架連載。</p>'}`);
}

/* ---------- 路由 ---------- */
async function route() {
  if (A.mode === 'cloud') {
    document.querySelectorAll('[data-act=reset]').forEach(b => { b.hidden = true; });
    if (!A.isReady()) view('<p class="empty">載入中…</p>');
    await A.ready;
    if (A.cloudError()) { me = null; nav(); return view(`<section class="panel narrow"><h1>無法連線到雲端</h1><p>${esc(A.cloudError())}</p><button class="pri" data-act="reload">重新整理</button></section>`); }
    try { await A.refresh(); } catch (e) { /* 更新失敗時沿用目前資料 */ }
  }
  me = await A.me(); nav();
  const h = location.hash || '#/', m = p => { const r = h.match(p); return r ? decodeURIComponent(r[1]) : null; };
  try {
    if (h === '#/login') return login();
    if (me && !me.ageConfirmedAt) return gate();
    if (me?.banned) return view('<p class="empty">此帳號已被停權。</p>');
    if (h === '#/' || h === '#') return await home();
    let x;
    if ((x = m(/^#\/(?:circle|tag)\/(.+)$/)) !== null) return await home(x);
    if ((x = m(/^#\/work\/(.+)$/)) !== null) return await work(x);
    if ((x = m(/^#\/series\/([^/]+)\/edit$/)) !== null) return await seriesEditor(x);
    if ((x = m(/^#\/series\/([^/]+)\/new$/)) !== null) return await chapterEditor('', x);
    if ((x = m(/^#\/series\/([^/]+)$/)) !== null) return await seriesPage(x);
    if ((x = m(/^#\/chapter\/([^/]+)\/edit$/)) !== null) return await chapterEditor(x);
    if ((x = m(/^#\/chapter\/([^/]+)$/)) !== null) return await chapterPage(x);
    if (h === '#/new-series') return await seriesEditor('');
    if ((x = m(/^#\/u\/(.+)$/)) !== null) return await profile(x);
    if ((x = m(/^#\/edit\/(.+)$/)) !== null) return await editor(x);
    if (h === '#/new') return await editor('');
    if (h === '#/random') return await random();
    if (h === '#/feed') return await feed();
    if (h === '#/invite') return invite();
    if (h === '#/admin') return await admin();
    view('<p class="empty">找不到頁面。<a href="#/">回到探索</a></p>');
  } catch (e) { view(`<p class="empty">發生錯誤：${esc(e.message)}。<a href="#/">回到探索</a></p>`); }
}

/* ---------- 事件 ---------- */
const run = f => async (...a) => { try { await f(...a); } catch (e) { toast(e.message); } };
const act = {
  out: async () => { await A.signOut(); try { await window.Auth?.signOut(); } catch { /* 已登出 */ } go('#/'); },
  glogin: async b => { b.disabled = true; try { if (!window.Auth) throw new Error('登入服務還在載入，請稍後再試'); await window.Auth.signIn(); go('#/'); } finally { b.disabled = false; } },
  in: async b => { await A.signIn(b.dataset.id); go('#/'); },
  show: b => b.closest('.cover').classList.remove('veil'),
  fol: async b => { const on = await A.toggleFollow(b.dataset.id); toast(on ? '已追蹤' : '已取消追蹤'); route(); },
  del: async b => { if (confirm('確定刪除這件作品？此動作無法復原。')) { await A.deleteWork(b.dataset.id); toast('已刪除'); go('#/u/' + me.id); } },
  rpt: () => { const f = $('#rf'); f.hidden = !f.hidden; },
  restore: async b => { await A.restoreWork(b.dataset.id); toast('已恢復上架'); route(); },
  rdismiss: async b => { await A.resolveReport(b.dataset.id, 'dismiss'); toast('已駁回'); route(); },
  rremove: async b => { await A.resolveReport(b.dataset.id, 'remove'); toast('已下架作品'); route(); },
  rgrade: async b => { await A.resolveReport(b.dataset.id, 'regrade', $('#g' + b.dataset.id).value); toast('已調整分級'); route(); },
  rban: async b => { if (confirm('確定停權這位使用者？')) { await A.resolveReport(b.dataset.id, 'ban'); toast('已停權'); route(); } },
  mkinv: async () => { const c = await A.createInvite(); toast('已產生邀請碼 ' + c); route(); },
  revoke: async b => { await A.revokeInvite(b.dataset.id); toast('已撤銷'); route(); },
  reset: async () => { await A.reset(); toast('已重設示範資料'); go('#/'); },
  react: async b => { if (!me) return toast('登入後才能按表情'); await A.toggleReaction(b.dataset.id, b.dataset.t); await refreshReactions(b.dataset.id); },
  cdel: async b => { if (!confirm('確定刪除這則留言？')) return; await A.deleteComment(b.dataset.id); toast('已刪除留言'); await refreshComments(curWork); },
  crpt: b => { const f = b.closest('.cb').querySelector('form[data-form=creport]'); if (f) f.hidden = !f.hidden; },
  reroll: () => route(),
  reload: () => location.reload(),
  pick: () => $('#fi').click(),
  spick: () => $('#sfi').click(),
  sclr: () => { sc.cover = ''; sc.thumb = ''; spreview(); },
  sdel: async b => { if (confirm('確定刪除整個連載與所有章節？此動作無法復原。')) { await A.deleteSeries(b.dataset.id); toast('已刪除連載'); go('#/u/' + me.id); } },
  restoreS: async b => { await A.restoreSeries(b.dataset.id); toast('已恢復上架'); route(); },
  chdel: async b => { if (confirm('確定刪除這個章節？此動作無法復原。')) { await A.deleteChapter(b.dataset.id); toast('已刪除章節'); go('#/series/' + b.dataset.sid); } },
  rshow: b => b.closest('.rwrap').classList.remove('rveil'),
  fsz: b => { const r = rsGet(); r.fs = Math.min(30, Math.max(14, r.fs + +b.dataset.d)); rsSet(r); $('#reader').style.setProperty('--fs', r.fs + 'px'); $('#fsv').textContent = r.fs; },
  hladd: async b => {
    const o = selOffsets() || lastSel; if (!o) return toast('請先選取要標示的文字');
    await A.addHighlight(rd.id, o.start, o.end, b.dataset.c); rd.hls = await A.listHighlights(rd.id); getSelection().removeAllRanges(); lastSel = null; hlBar(null); hlPaint();
  },
  hlrm: async b => { await A.removeHighlight(b.dataset.id); rd.hls = await A.listHighlights(rd.id); hlBar(null); hlPaint(); },
  hlgo: b => { const m = document.querySelector(`mark[data-id="${b.dataset.id}"]`); if (m) m.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
  tmv: b => { const i = +b.dataset.i, j = i + +b.dataset.d; [ed.imgs[i], ed.imgs[j]] = [ed.imgs[j], ed.imgs[i]]; if (ed.cover === i) ed.cover = j; else if (ed.cover === j) ed.cover = i; tiles(); },
  tcv: b => { ed.cover = +b.dataset.i; tiles(); },
  tdel: b => { const i = +b.dataset.i; ed.imgs.splice(i, 1); if (ed.cover === i) ed.cover = 0; else if (ed.cover > i) ed.cover--; tiles(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && act[b.dataset.act]) run(act[b.dataset.act])(b); });

document.addEventListener('submit', run(async e => {
  const f = e.target, k = f.dataset.form; if (!k) return; e.preventDefault();
  const d = Object.fromEntries(new FormData(f));
  if (k === 'gate') { await A.confirmAge(); toast('已完成 18+ 聲明'); go('#/'); }
  else if (k === 'search') { const t = d.t.trim(); if (t) go('#/tag/' + enc(t)); }
  else if (k === 'invite') { await A.redeemInvite(d.code); toast('已成為受邀創作者'); go('#/new'); }
  else if (k === 'work') {
    if (ed.busy) throw new Error('圖片還在處理中，請稍候');
    const draft = e.submitter?.value === 'draft';
    const w = await A.saveWork({ id: f.dataset.id || undefined, title: d.title, description: d.description, imageUrls: ed.imgs, thumbUrls: ed.imgs.map(u => ed.th[u] || ''), cover: ed.cover, circleTag: d.circleTag, tags: d.tags.split(/[,，]/), rating: d.rating, inspirationSource: d.inspirationSource }, { draft });
    if (draft) { toast('已儲存草稿'); go('#/edit/' + w.id); } else { toast(f.dataset.id ? '已儲存變更' : '已發布作品'); go('#/work/' + w.id); }
  }
  else if (k === 'comment') { await A.addComment(f.dataset.id, d.text); toast('已送出留言'); await refreshComments(f.dataset.id); }
  else if (k === 'creport') { await A.report(f.dataset.id, d.reason, d.note, 'comment'); toast('已送出檢舉'); f.hidden = true; f.reset(); }
  else if (k === 'report') { await A.report(f.dataset.id, d.reason, d.note, f.dataset.type || 'work'); toast('已送出檢舉'); f.hidden = true; f.reset(); }
  else if (k === 'series') {
    if (sc.busy) throw new Error('封面還在處理中，請稍候');
    const s = await A.saveSeries({ id: f.dataset.id || undefined, type: d.type, title: d.title, description: d.description, cover: sc.cover, coverThumb: sc.thumb, status: d.status, circleTag: d.circleTag, tags: d.tags.split(/[,，]/), rating: d.rating });
    toast(f.dataset.id ? '已儲存變更' : '已建立連載，接著新增第一個章節'); go(f.dataset.id ? '#/series/' + s.id : '#/series/' + s.id + '/new');
  }
  else if (k === 'chapter') {
    if (ed.busy) throw new Error('圖片還在處理中，請稍候');
    const draft = e.submitter?.value === 'draft';
    const c = await A.saveChapter({ id: f.dataset.id || undefined, seriesId: f.dataset.sid, title: d.title, imageUrls: ed.imgs, text: d.text }, { draft });
    if (draft) { toast('已儲存草稿'); go('#/chapter/' + c.id + '/edit'); } else { toast(f.dataset.id && !f.querySelector('[value=draft]') ? '已儲存變更' : '已發布'); go('#/chapter/' + c.id); }
  }
  else if (k === 'profile') { await A.updateProfile({ name: d.name, bio: d.bio, links: d.links.split('\n'), ...(d.cstatus !== undefined ? { commission: { status: d.cstatus, note: d.cnote, price: d.cprice, contact: d.ccontact } } : {}) }); toast('已儲存變更'); route(); }
  else if (k === 'circle') { await A.addCircle(d.name); toast('已新增作品圈 Tag'); route(); }
}));

document.addEventListener('input', e => { const t = e.target;
  if (t.matches?.('textarea[data-max]')) { $('#tc').textContent = [...t.value].length; }
  if (t.matches?.('[data-rs]')) { const r = rsGet(); r[t.dataset.rs] = +t.value; rsSet(r); $('#reader')?.style.setProperty('--' + t.dataset.rs, t.dataset.rs === 'pw' ? r.pw + 'px' : r.lh); } if (t.matches?.('.cform textarea')) t.closest('.cform').querySelector('.cc').textContent = [...t.value].length + ' / 200'; });
document.addEventListener('change', e => {
  if (e.target.matches?.('[data-rs]')) return void e.target.dispatchEvent(new Event('input', { bubbles: true }));
  if (e.target.id === 'sfi') { const f = e.target.files[0]; e.target.value = ''; if (!f) return; sc.busy++; $('#sst').textContent = '處理中…'; A.uploadImage(f).then(u => { sc.cover = u.url; sc.thumb = u.thumb; spreview(); }).catch(er => toast(er.message)).finally(() => { sc.busy--; const x = $('#sst'); if (x) x.textContent = ''; }); return; } if (e.target.id === 'fi') { addFiles(e.target.files); e.target.value = ''; } });
['dragover', 'dragleave', 'drop'].forEach(t => window.addEventListener(t, e => {
  const d = e.target.closest?.('#drop'); if (!d) { if (t !== 'dragleave') e.preventDefault(); return; }
  e.preventDefault(); d.classList.toggle('over', t === 'dragover');
  if (t === 'drop') addFiles(e.dataTransfer.files);
}));
document.addEventListener('selectionchange', () => { if (!$('#hlbar')) return; const o = selOffsets(); if (o) { lastSel = o; hlBar('add'); } });
document.addEventListener('mousedown', e => { if (e.target.closest?.('#hlbar')) e.preventDefault(); });
document.addEventListener('click', e => {
  if (!$('#hlbar')) return;
  const mk = e.target.closest?.('mark.hl');
  if (mk && getSelection().isCollapsed) { hlBar('rm', mk.dataset.id); return; }
  if (!e.target.closest('#hlbar') && getSelection().isCollapsed) { hlBar(null); lastSel = null; }
});
window.addEventListener('hashchange', route);
window.addEventListener('auth-changed', route); // Firebase 登入狀態確定或改變時重新繪製
route();
})();
