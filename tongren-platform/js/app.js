/* 介面層：路由、頁面與事件。所有資料存取一律透過 Api（js/data.js），不直接碰儲存。 */
(function () {
'use strict';
const A = window.Api, $ = s => document.querySelector(s), app = $('#app');
const RL = { general: '一般', adult: '成人（R18）', sensitive: '爭議' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = encodeURIComponent;
let me = null, tt;

const view = h => { app.innerHTML = h; window.scrollTo(0, 0); };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); };
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const hidden = w => w.rating !== 'general'; // 成人與爭議內容預設遮蔽

function nav() {
  const l = (h, t) => `<a href="${h}">${t}</a>`;
  $('#nav').innerHTML = l('#/', '探索') + (me
    ? (me.ageConfirmedAt ? l('#/feed', '追蹤動態') + (me.role === 'creator' ? l('#/new', '發布作品') + l('#/u/' + me.id, '我的個人頁') : me.role === 'member' ? l('#/invite', '輸入邀請碼') : '') + (me.role === 'admin' ? l('#/admin', '管理後台') : '') : '')
      + `<button data-act="out">登出（${esc(me.name)}）</button>`
    : l('#/login', '登入'));
}

async function grid(ws) {
  if (!ws.length) return '<p class="empty">這裡還沒有作品。</p>';
  const us = {}; for (const w of ws) us[w.authorId] ||= await A.getUser(w.authorId);
  return '<div class="grid">' + ws.map(w => {
    const hd = hidden(w);
    return `<a class="card" href="#/work/${w.id}"><div class="th ${hd ? 'blur' : ''}">${hd && !me ? `<div class="lock">登入後檢視<br>${RL[w.rating]}內容</div>` : `<img loading="lazy" alt="" src="${esc(w.imageUrls[0])}" data-s="${esc(w.imageUrls[0])}" onerror="this.onerror=null;this.src=Api.ph(this.dataset.s)">`}${hd ? `<span class="badge">${RL[w.rating]}</span>` : ''}</div><div class="ci"><b>${esc(w.title)}</b><small>${esc(us[w.authorId]?.name || '')}・#${esc(w.circleTag)}</small></div></a>`;
  }).join('') + '</div>';
}

async function home(tag) {
  const [cs, ws] = await Promise.all([A.listCircles(), A.listWorks(tag ? { tag } : {})]);
  view(`<section class="hero"><h1>${tag ? '#' + esc(tag) : '探索同好創作'}</h1><p>${tag ? '這個 Tag 下的作品，依發布時間排序。' : '依作品圈與 Tag 找到不同圈子的創作。'}</p>
  <form class="inline" data-form="search"><input name="t" placeholder="輸入 Tag 名稱（精確比對）" aria-label="Tag 名稱"><button>前往 Tag</button></form></section>
  <div class="chips"><a href="#/">全部</a>${cs.map(c => `<a href="#/circle/${enc(c)}">#${esc(c)}</a>`).join('')}</div>${await grid(ws)}`);
}

async function work(id) {
  const w = await A.getWork(id);
  if (!w || (w.status !== 'active' && !(me && (me.id === w.authorId || me.role === 'admin')))) return view('<p class="empty">作品不存在或已下架。<a href="#/">回到探索</a></p>');
  const u = await A.getUser(w.authorId), own = me?.id === w.authorId, fol = me && !own ? await A.isFollowing(w.authorId) : false, hd = hidden(w);
  const imgs = w.imageUrls.map(s => hd && !me
    ? `<div class="cover veil"><div class="ov"><p>此作品標示為${RL[w.rating]}內容</p><a class="btn" href="#/login">登入後檢視</a></div></div>`
    : `<div class="cover ${hd ? 'veil' : ''}"><img src="${esc(s)}" data-s="${esc(s)}" alt="${esc(w.title)}" onerror="this.onerror=null;this.src=Api.ph(this.dataset.s)">${hd ? `<div class="ov"><p>此作品標示為${RL[w.rating]}內容</p><button data-act="show">顯示內容</button></div>` : ''}</div>`).join('');
  view(`${w.status === 'removed' ? `<div class="warn">此作品已下架，原因：${esc(w.removedReason)}。${me?.role === 'admin' ? `<button data-act="restore" data-id="${w.id}">恢復上架</button>` : '修正分級後可請管理員恢復。'}</div>` : ''}
  <article class="detail"><div class="imgs">${imgs}</div><aside><h1>${esc(w.title)}</h1>
  <p class="by"><a href="#/u/${esc(u.id)}">${esc(u.name)}</a> <span class="tag">${RL[w.rating]}</span></p><p>${esc(w.description)}</p>
  ${w.inspirationSource ? `<p class="mut">靈感來源：${esc(w.inspirationSource)}</p>` : ''}
  <div class="chips"><a href="#/circle/${enc(w.circleTag)}">#${esc(w.circleTag)}</a>${w.tags.map(t => `<a href="#/tag/${enc(t)}">#${esc(t)}</a>`).join('')}</div>
  <div class="row">${own && w.status === 'active' ? `<a class="btn" href="#/edit/${w.id}">編輯</a><button class="danger" data-act="del" data-id="${w.id}">刪除</button>` : ''}
  ${me && !own ? `<button class="${fol ? '' : 'pri'}" data-act="fol" data-id="${esc(u.id)}">${fol ? '取消追蹤' : '追蹤作者'}</button><button data-act="rpt">檢舉</button>` : ''}
  ${!me ? '<a class="btn" href="#/login">登入後追蹤</a>' : ''}</div>
  <form id="rf" class="panel stack" data-form="report" data-id="${w.id}" hidden style="margin-top:14px"><label>檢舉原因<select name="reason"><option>成人內容未標示</option><option>侵權</option><option>騷擾</option><option>其他</option></select></label><label>補充說明（選填）<textarea name="note" rows="3" maxlength="200"></textarea></label><button class="pri">送出檢舉</button></form></aside></article>`);
}

async function editor(id) {
  if (!me) return go('#/login');
  if (me.role !== 'creator') return view('<p class="empty">僅受邀創作者可發布作品。<a href="#/invite">輸入邀請碼</a></p>');
  const cs = await A.listCircles(), w = id ? await A.getWork(id) : null;
  if (id && (!w || w.authorId !== me.id)) return view('<p class="empty">只能編輯自己的作品。</p>');
  const v = w || { title: '', description: '', imageUrls: [], circleTag: '', tags: [], rating: '', inspirationSource: '' };
  view(`<h1>${w ? '編輯作品' : '發布作品'}</h1><form class="panel stack" data-form="work" data-id="${esc(id)}">
  <label>標題<input name="title" required maxlength="60" value="${esc(v.title)}"></label>
  <label>說明<textarea name="description" rows="3">${esc(v.description)}</textarea></label>
  <label>圖片網址（每行一張，1–10 張；須為 https，副檔名 jpg、png、webp 或 gif）<textarea name="urls" rows="4" required>${esc(v.imageUrls.join('\n'))}</textarea></label>
  <label>官方作品圈 Tag（必選）<select name="circleTag" required><option value="">請選擇</option>${cs.map(c => `<option ${c === v.circleTag ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
  <label>其他 Tag（以逗號分隔，最多 4 個，每個 20 字內）<input name="tags" value="${esc(v.tags.join(','))}"></label>
  <label>內容分級（必選；未標示經查實將下架）<select name="rating" required><option value="">請選擇</option>${Object.entries(RL).map(([k, t]) => `<option value="${k}" ${k === v.rating ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label>靈感來源（選填）<input name="inspirationSource" value="${esc(v.inspirationSource)}"></label>
  <button class="pri">${w ? '儲存變更' : '發布作品'}</button></form>`);
}

async function profile(id) {
  const u = await A.getUser(id);
  if (!u) return view('<p class="empty">找不到這位使用者。</p>');
  const ws = await A.listWorks({ authorId: id }), own = me?.id === id, fol = me && !own ? await A.isFollowing(id) : false;
  view(`<section class="panel prof"><div><h1>${esc(u.name)}</h1><p>${esc(u.bio) || '尚無簡介'}</p>
  ${u.links.length ? `<p class="mut">${u.links.map(l => `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('<br>')}</p>` : ''}
  <span class="tag">${{ admin: '平台管理員', creator: '受邀創作者', member: '一般會員' }[u.role]}</span></div>
  ${me && !own ? `<div><button class="${fol ? '' : 'pri'}" data-act="fol" data-id="${esc(id)}">${fol ? '取消追蹤' : '追蹤'}</button></div>` : ''}</section>
  ${own ? `<details class="panel"><summary>編輯個人頁</summary><form class="stack" data-form="profile"><label>顯示名稱<input name="name" required maxlength="30" value="${esc(u.name)}"></label><label>簡介<textarea name="bio" rows="3">${esc(u.bio)}</textarea></label><label>外部連結（每行一個，須為 http 或 https）<textarea name="links" rows="2">${esc(u.links.join('\n'))}</textarea></label><button class="pri">儲存變更</button></form></details>` : ''}
  <h2>作品</h2>${await grid(ws)}`);
}

async function feed() {
  if (!me) return go('#/login');
  const ws = await A.listWorks({ feed: true });
  view(`<h1>追蹤動態</h1>${ws.length ? await grid(ws) : '<p class="empty">還沒有動態。到<a href="#/">探索</a>追蹤作者，他們的新作品會出現在這裡。</p>'}`);
}

function login() {
  view(`<section class="panel narrow"><h1>登入</h1><p class="mut">示範版以模擬的 Google 登入代替，請選擇測試帳號。</p><div class="stack">${A.demoAccounts().map(([i, n]) => `<button data-act="in" data-id="${i}">${esc(n)}</button>`).join('')}</div></section>`);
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
  const [rs, iv, cs, rm] = await Promise.all([A.listReports(), A.listInvites(), A.listCircles(), A.listWorks({ status: 'removed' })]);
  const pend = rs.filter(r => r.status === 'pending');
  let rows = '';
  for (const r of pend) {
    const w = await A.getWork(r.targetId);
    rows += `<div class="panel"><p><a href="#/work/${esc(r.targetId)}"><b>${esc(w?.title || '（作品已刪除）')}</b></a> <span class="tag">${esc(r.reason)}</span></p><p class="mut">${esc(r.note) || '無補充說明'}</p>
    <div class="row"><button data-act="rdismiss" data-id="${r.id}">駁回</button><button data-act="rremove" data-id="${r.id}">下架作品</button><select id="g${r.id}" aria-label="新分級">${Object.entries(RL).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><button data-act="rgrade" data-id="${r.id}">調整分級</button><button class="danger" data-act="rban" data-id="${r.id}">停權作者</button></div></div>`;
  }
  const done = rs.filter(r => r.status === 'handled').length;
  view(`<h1>管理後台</h1><h2>待處理檢舉（${pend.length}）</h2>${rows || '<p class="empty">目前沒有待處理檢舉。</p>'}<p class="mut">已處理 ${done} 件</p>
  <h2>邀請碼</h2><div class="panel"><button class="pri" data-act="mkinv">產生邀請碼</button><ul class="list">${iv.map(i => `<li><code>${esc(i.code)}</code> ${i.revoked ? '已撤銷' : i.usedBy ? '已使用' : '未使用'}${!i.usedBy && !i.revoked ? ` <button data-act="revoke" data-id="${esc(i.code)}">撤銷</button>` : ''}</li>`).join('')}</ul></div>
  <h2>官方作品圈 Tag</h2><div class="panel"><div class="chips">${cs.map(c => `<span>#${esc(c)}</span>`).join('')}</div><form class="inline" data-form="circle"><input name="name" required maxlength="20" placeholder="新作品圈名稱" aria-label="新作品圈名稱"><button class="pri">新增</button></form></div>
  <h2>已下架作品（${rm.length}）</h2>${rm.length ? `<ul class="list panel">${rm.map(w => `<li><a href="#/work/${w.id}">${esc(w.title)}</a>：${esc(w.removedReason)}</li>`).join('')}</ul>` : '<p class="empty">沒有下架作品。</p>'}`);
}

async function route() {
  me = await A.me(); nav();
  const h = location.hash || '#/', m = p => (h.match(p) || [])[1] !== undefined ? decodeURIComponent(h.match(p)[1]) : null;
  try {
    if (h === '#/login') return login();
    if (me && !me.ageConfirmedAt) return gate();
    if (me?.banned) return view('<p class="empty">此帳號已被停權。</p>');
    if (h === '#/' || h === '#') return await home();
    let x;
    if ((x = m(/^#\/(?:circle|tag)\/(.+)$/)) !== null) return await home(x);
    if ((x = m(/^#\/work\/(.+)$/)) !== null) return await work(x);
    if ((x = m(/^#\/u\/(.+)$/)) !== null) return await profile(x);
    if ((x = m(/^#\/edit\/(.+)$/)) !== null) return await editor(x);
    if (h === '#/new') return await editor('');
    if (h === '#/feed') return await feed();
    if (h === '#/invite') return invite();
    if (h === '#/admin') return await admin();
    view('<p class="empty">找不到頁面。<a href="#/">回到探索</a></p>');
  } catch (e) { view(`<p class="empty">發生錯誤：${esc(e.message)}。<a href="#/">回到探索</a></p>`); }
}

const run = f => async (...a) => { try { await f(...a); } catch (e) { toast(e.message); } };
const act = {
  out: async () => { await A.signOut(); go('#/'); },
  in: async b => { await A.signIn(b.dataset.id); go('#/'); },
  show: b => b.closest('.cover').classList.remove('veil'),
  fol: async b => { const on = await A.toggleFollow(b.dataset.id); toast(on ? '已追蹤' : '已取消追蹤'); route(); },
  del: async b => { if (confirm('確定刪除這件作品？此動作無法復原。')) { await A.deleteWork(b.dataset.id); toast('已刪除'); go('#/u/' + me.id); } },
  rpt: () => { const f = $('#rf'); f.hidden = !f.hidden; },
  restore: async b => { await A.restoreWork(b.dataset.id); toast('已恢復上架'); route(); },
  rdismiss: async b => { await A.resolveReport(b.dataset.id, 'dismiss'); toast('已駁回'); route(); },
  rremove: async b => { await A.resolveReport(b.dataset.id, 'remove'); toast('已下架作品'); route(); },
  rgrade: async b => { await A.resolveReport(b.dataset.id, 'regrade', $('#g' + b.dataset.id).value); toast('已調整分級'); route(); },
  rban: async b => { if (confirm('確定停權這位作者？')) { await A.resolveReport(b.dataset.id, 'ban'); toast('已停權'); route(); } },
  mkinv: async () => { const c = await A.createInvite(); toast('已產生邀請碼 ' + c); route(); },
  revoke: async b => { await A.revokeInvite(b.dataset.id); toast('已撤銷'); route(); },
  reset: async () => { await A.reset(); toast('已重設示範資料'); go('#/'); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && act[b.dataset.act]) run(act[b.dataset.act])(b); });

document.addEventListener('submit', run(async e => {
  const f = e.target, k = f.dataset.form; if (!k) return; e.preventDefault();
  const d = Object.fromEntries(new FormData(f));
  if (k === 'gate') { await A.confirmAge(); toast('已完成 18+ 聲明'); go('#/'); }
  else if (k === 'search') { const t = d.t.trim(); if (t) go('#/tag/' + enc(t)); }
  else if (k === 'invite') { await A.redeemInvite(d.code); toast('已成為受邀創作者'); go('#/new'); }
  else if (k === 'work') {
    const w = await A.saveWork({ id: f.dataset.id || undefined, title: d.title, description: d.description, imageUrls: d.urls.split('\n'), circleTag: d.circleTag, tags: d.tags.split(/[,，]/), rating: d.rating, inspirationSource: d.inspirationSource });
    toast(f.dataset.id ? '已儲存變更' : '已發布作品'); go('#/work/' + w.id);
  }
  else if (k === 'report') { await A.report(f.dataset.id, d.reason, d.note); toast('已送出檢舉'); f.hidden = true; f.reset(); }
  else if (k === 'profile') { await A.updateProfile({ name: d.name, bio: d.bio, links: d.links.split('\n') }); toast('已儲存變更'); route(); }
  else if (k === 'circle') { await A.addCircle(d.name); toast('已新增作品圈 Tag'); route(); }
}));

window.addEventListener('hashchange', route);
route();
})();
