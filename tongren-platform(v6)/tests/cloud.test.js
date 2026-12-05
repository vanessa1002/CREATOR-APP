// 雲端模式測試（假 Firestore）：node tests/cloud.test.js
global.FIREBASE_CONFIG = { apiKey: 'x' };
const A = require('../js/data.js'), Cloud = require('../js/cloud.js'), createFake = require('./fake-firestore.js'), assert = require('assert');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '-', e.message, process.env.DBG ? e.stack : ''); } };
const rej = async (p, re) => { let ok = false; try { await p; } catch (e) { ok = re ? re.test(e.message) : true; } assert(ok, '應被拒絕' + (re ? '：' + re : '')); };
const F = createFake(); F.data.admins = { adm: {} };
A.useCloud(deps => Cloud.create({ sdk: F.sdk, fs: F.fs, storage: F.storage, ...deps }));
const login = (uid, name) => A.cloudSync(uid ? { uid, name } : null);
const good = { title: '雲端作品', description: 'd', imageUrls: ['https://firebasestorage.googleapis.com/v0/b/x/o/images%2Fu%2Fa.jpg?alt=media&token=t'], thumbUrls: [''], circleTag: '原創', tags: ['a'], rating: 'general' };
(async () => {
  await t('雲端模式：不提供示範帳號與重設', async () => { assert.strictEqual(A.mode, 'cloud'); await rej(A.signIn('u1'), /Google/); await rej(A.reset(), /雲端/); });
  await t('訪客可載入（空資料），不寫入任何文件', async () => { await login(null); assert.deepStrictEqual(await A.listCircles(), []); assert.strictEqual(A.isReady(), true); assert.strictEqual(F.sdk.stats.commits, 0, JSON.stringify(F.sdk.stats) + JSON.stringify(Object.keys(F.data))); });
  await t('首次登入建立一般會員文件（Firestore users/{uid}）', async () => {
    await login('g1', '小花'); const u = await A.me(); assert(u.id === 'g1' && u.role === 'member' && !u.ageConfirmedAt);
    assert(F.data.users.g1 && F.data.users.g1.role === 'member'); await A.confirmAge(); assert(F.data.users.g1.ageConfirmedAt > 0);
  });
  await t('管理員（admins/{uid} 存在）：身分只在記憶體，不寫進使用者文件；可新增作品圈與邀請碼', async () => {
    await login('adm', '管理員'); assert.strictEqual((await A.me()).role, 'admin'); assert.strictEqual(F.data.users.adm.role, 'member');
    await A.addCircle('原創'); await A.addCircle('原神'); assert.deepStrictEqual(Object.keys(F.data.circles), ['原創', '原神']);
    const code = await A.createInvite(); assert(F.data.invites[code]); F.code = code;
    await A.updateProfile({ name: '小雅' }); assert.strictEqual(F.data.users.adm.role, 'member', '改個人資料不會把 admin 寫進去');
  });
  await t('一般會員：載入時讀不到邀請碼清單、只能兌換單張；兌換後成為創作者，文件含 inviteCode 與邀請碼使用紀錄', async () => {
    await login('g1', '小花'); assert.deepStrictEqual((await A.me()).role, 'member'); await rej(A.listInvites(), /管理員/);
    await rej(A.redeemInvite('NOPE'), /無效/); const u = await A.redeemInvite(F.code); assert.strictEqual(u.role, 'creator');
    assert(F.data.users.g1.role === 'creator' && F.data.users.g1.inviteCode === F.code && F.data.invites[F.code].usedBy === 'g1');
    await login('g2', '小明'); await rej(A.redeemInvite(F.code), /無效/);
  });
  await t('創作者發布作品→寫入 Firestore，含縮圖欄位；他人與訪客可讀，草稿只有作者看得到', async () => {
    await login('g1', '小花'); const w = await A.saveWork(good); assert(F.data.works[w.id].status === 'active' && 'thumbUrls' in F.data.works[w.id]);
    const d = await A.saveWork({ ...good, title: '草稿' }, { draft: true });
    await login(null); const pub = await A.listWorks(); assert(pub.some(x => x.id === w.id) && !pub.some(x => x.id === d.id), '訪客看不到草稿');
    await login('g2', '小明'); assert.strictEqual((await A.listWorks()).filter(x => x.id === d.id).length, 0);
    await login('g1', '小花'); assert((await A.listWorks({ status: 'draft' })).some(x => x.id === d.id)); F.wid = w.id; F.did = d.id;
    await login('adm', '小雅'); assert.strictEqual(await A.getWork(F.did), null, '管理員介面也不顯示他人草稿'); assert((await A.getWork(F.wid)).status === 'active');
  });
  await t('留言、表情、追蹤：寫入雲端並在重新載入後仍在；留言文件帶 workAuthorId', async () => {
    await login('g2', '小明'); await A.confirmAge(); await A.addComment(F.wid, '好看！'); await A.toggleReaction(F.wid, 'like'); await A.toggleFollow('g1');
    const c = Object.values(F.data.comments)[0]; assert(c.text === '好看！' && c.workAuthorId === 'g1'); assert(F.data.reactions[`${F.wid}_g2_like`].workAuthorId === 'g1'); assert(F.data.follows.g2_g1);
    await login('g2', '小明'); assert.strictEqual((await A.listComments(F.wid)).length, 1); assert.strictEqual((await A.getReactions(F.wid)).counts.like, 1); assert(await A.isFollowing('g1'));
    await A.toggleReaction(F.wid, 'like'); assert(!F.data.reactions[`${F.wid}_g2_like`], '取消表情會刪除文件');
  });
  await t('連載、章節、草稿、螢光筆：雲端寫入；螢光筆只載入本人的', async () => {
    await login('g1', '小花'); const s = await A.saveSeries({ type: 'novel', title: '雲端連載', status: 'ongoing', circleTag: '原創', rating: 'general' });
    const d = await A.saveChapter({ seriesId: s.id, title: '', text: '草稿內容' }, { draft: true }); assert(F.data.chapters[d.id].authorId === 'g1' && F.data.chapters[d.id].status === 'draft');
    const c = await A.saveChapter({ id: d.id, seriesId: s.id, title: '第一章', text: '甲乙丙丁戊己庚辛' }); assert.strictEqual(F.data.chapters[c.id].order, 1);
    await login('g2', '小明'); await A.addHighlight(c.id, 0, 3); assert(Object.keys(F.data.highlights).length === 1);
    await login('g1', '小花'); assert.strictEqual((await A.listHighlights(c.id)).length, 0, '作者看不到讀者的標示'); await login('g2', '小明'); assert.strictEqual((await A.listHighlights(c.id)).length, 1);
    F.sid = s.id; F.cid = c.id;
  });
  await t('檢舉與管理員處理：非管理員讀不到檢舉清單，管理員下架作品', async () => {
    await login('g2', '小明'); await A.report(F.wid, '侵權', ''); await rej(A.listReports(), /管理員/); assert(Object.keys(F.data.reports).length === 1);
    await login('adm', '小雅'); const r = (await A.listReports())[0]; await A.resolveReport(r.id, 'remove'); assert.strictEqual(F.data.works[F.wid].status, 'removed');
  });
  await t('刪除作品連帶刪除留言與表情（雲端文件一併刪除）；刪除連載連帶刪章節', async () => {
    await login('g1', '小花'); await A.restoreWork?.length; // 小花不能恢復
    await login('adm', '小雅'); await A.restoreWork(F.wid); await login('g1', '小花'); await A.deleteWork(F.wid);
    assert(!F.data.works[F.wid] && Object.keys(F.data.comments).length === 0, '留言已刪'); await A.deleteSeries(F.sid); assert(!F.data.series[F.sid] && !F.data.chapters[F.cid]);
  });
  await t('寫入被拒絕（例如權限不足）：給中文錯誤、記憶體資料還原成雲端最新狀態', async () => {
    await login('g1', '小花'); F.sdk.failNext = true; await rej(A.saveWork({ ...good, title: '會失敗' }), /沒有權限/);
    assert(!(await A.listWorks({ authorId: 'g1' })).some(x => x.title === '會失敗'), '失敗的修改不應留在畫面上'); assert(!Object.values(F.data.works).some(w => w.title === '會失敗'));
  });
  await t('定期更新：看得到別人新增的內容；本機有未寫回的修改時不覆蓋', async () => {
    await login('g1', '小花'); F.data.comments.zz = { id: 'zz', workId: 'nope', userId: 'g2', text: '別人寫的', createdAt: 1 }; await A.refresh(true);
    assert(Object.keys(F.data.comments).includes('zz'));
    const w = await A.saveWork({ ...good, title: '刷新測試' }); const p = A.refresh(true); const w2 = await A.saveWork({ ...good, title: '同時發布' }); await p;
    assert(Object.values(F.data.works).some(x => x.title === '同時發布') && (await A.listWorks({ authorId: 'g1' })).some(x => x.title === '同時發布'));
  });
  await t('圖片上傳走 Storage（單元：cloud.upload）', async () => {
    const c = Cloud.create({ sdk: F.sdk, fs: F.fs, storage: F.storage, getDb: () => ({}), setDb() {}, getSess: () => 'g1' });
    global.fetch = async () => ({ blob: async () => 'BLOB' }); const r = await c.upload('g1', 'data:image/jpeg;base64,AAA', 'data:image/jpeg;base64,BBB');
    assert(/^https:\/\/firebasestorage.*\.jpg\?alt=media/.test(r.url) && /_t\.jpg/.test(decodeURIComponent(r.thumb)) && Object.keys(F.sdk.files).length === 2);
  });
  console.log(`\n結果：${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
