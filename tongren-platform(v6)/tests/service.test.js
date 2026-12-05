// 服務層功能測試：node tests/service.test.js
const A = require('../js/data.js'), assert = require('assert');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '-', e.message, process.env.DBG ? e.stack : ''); } };
const rej = async (p, re) => { let ok = false; try { await p; } catch (e) { ok = re ? re.test(e.message) : true; } assert(ok, '應被拒絕' + (re ? '：' + re : '')); };
const good = { title: '測試', description: 'd', imageUrls: ['https://i.example.com/a.png'], circleTag: '原創', tags: ['a'], rating: 'general' };
(async () => {
  await A.reset();
  await t('AC-01 首次登入需 18+ 聲明並記錄時間', async () => { const u = await A.signIn('u_new'); assert(!u.ageConfirmedAt); await A.confirmAge(); assert((await A.me()).ageConfirmedAt); await A.signOut(); assert.strictEqual(await A.me(), null); });
  await t('AC-03 一般會員不能發布作品', async () => { await A.signIn('u3'); await rej(A.saveWork(good), /受邀創作者/); });
  await t('AC-02 邀請碼：可兌換、不可重複、撤銷與錯誤無效', async () => {
    await A.signIn('u3'); await rej(A.redeemInvite('BAD'), /無效/);
    await A.redeemInvite('FOUNDER-001'); assert.strictEqual((await A.me()).role, 'creator');
    await A.signIn('u_new'); await rej(A.redeemInvite('FOUNDER-001'), /無效/);
    await A.signIn('u_admin'); await A.revokeInvite('FOUNDER-002'); await A.signIn('u_new'); await rej(A.redeemInvite('FOUNDER-002'), /無效/);
  });
  await t('AC-04/13/15/16 發布驗證', async () => {
    await A.signIn('u3');
    await rej(A.saveWork({ ...good, rating: '' }), /分級/);
    await rej(A.saveWork({ ...good, imageUrls: ['http://x.com/a.png'] }), /https/);
    await rej(A.saveWork({ ...good, imageUrls: ['https://x.com/a.pdf'] }), /https/);
    await rej(A.saveWork({ ...good, imageUrls: [] }), /1–10/);
    await rej(A.saveWork({ ...good, imageUrls: Array(11).fill('https://x.com/a.png') }), /1–10/);
    await rej(A.saveWork({ ...good, circleTag: '' }), /作品圈/);
    await rej(A.saveWork({ ...good, tags: ['1', '2', '3', '4', '5'] }), /4/);
    const w = await A.saveWork(good); assert(w.id);
    const e = await A.saveWork({ ...good, id: w.id, title: '改' }); assert.strictEqual(e.title, '改');
    await A.deleteWork(w.id); assert.strictEqual(await A.getWork(w.id), null);
  });
  await t('AC-06 作品圈與 Tag 篩選', async () => {
    const a = await A.listWorks({ tag: '原創' }); assert(a.length >= 2 && a.every(w => w.circleTag === '原創' || w.tags.includes('原創')));
    const b = await A.listWorks({ tag: '風景' }); assert(b.length === 1 && b[0].id === 'w1');
  });
  await t('AC-07 追蹤與動態', async () => {
    await A.signIn('u_new'); await A.redeemInvite('INV-X').catch(() => {});
    await A.signIn('u3'); const f1 = await A.listWorks({ feed: true }); assert(f1.every(w => w.authorId === 'u1') && f1.length === 2);
    await A.toggleFollow('u2'); assert((await A.listWorks({ feed: true })).some(w => w.authorId === 'u2'));
    await A.toggleFollow('u2'); assert(!(await A.listWorks({ feed: true })).some(w => w.authorId === 'u2'));
  });
  await t('AC-09/14 檢舉→後台處理→下架與恢復', async () => {
    await A.signIn('u3'); await A.report('w4', '成人內容未標示', 'x'); await rej(A.listReports(), /管理員/);
    await A.signIn('u_admin'); const r = (await A.listReports()).find(x => x.targetId === 'w4' && x.status === 'pending'); assert(r);
    await A.resolveReport(r.id, 'remove');
    assert(!(await A.listWorks()).some(w => w.id === 'w4')); const w = await A.getWork('w4'); assert.strictEqual(w.status, 'removed'); assert(w.removedReason);
    const h = (await A.listReports()).find(x => x.id === r.id); assert(h.status === 'handled' && h.handledBy && h.handledAt);
    await A.restoreWork('w4'); assert((await A.listWorks()).some(x => x.id === 'w4'));
  });
  await t('調整分級與停權', async () => {
    await A.signIn('u3'); await A.report('w5', '其他', ''); await A.signIn('u_admin');
    let r = (await A.listReports()).find(x => x.status === 'pending'); await A.resolveReport(r.id, 'regrade', 'adult'); assert.strictEqual((await A.getWork('w5')).rating, 'adult');
    await A.signIn('u3'); await A.report('w3', '騷擾', ''); await A.signIn('u_admin'); r = (await A.listReports()).find(x => x.status === 'pending'); await A.resolveReport(r.id, 'ban');
    await A.signIn('u2'); await rej(A.saveWork(good), /停權/);
  });
  await t('管理員功能權限：新增作品圈、產生邀請碼', async () => {
    await A.signIn('u3'); await rej(A.addCircle('X'), /管理員/); await rej(A.createInvite(), /管理員/);
    await A.signIn('u_admin'); await A.addCircle('新圈'); assert((await A.listCircles()).includes('新圈')); assert(/^INV-/.test(await A.createInvite()));
  });
  await t('個人頁更新只保留 http(s) 連結', async () => { await A.signIn('u1'); const u = await A.updateProfile({ name: 'N', bio: 'b', links: ['javascript:alert(1)', 'https://a.com'] }); assert.deepStrictEqual(u.links, ['https://a.com']); });
  await t('草稿：寬鬆驗證、不公開、不能改回草稿、發布需完整欄位', async () => {
    await A.signIn('u1');
    const d = await A.saveWork({ title: '', imageUrls: [] }, { draft: true }); assert.strictEqual(d.status, 'draft'); assert.strictEqual(d.title, '未命名草稿');
    assert(!(await A.listWorks()).some(w => w.id === d.id));
    assert((await A.listWorks({ authorId: 'u1', status: 'draft' })).some(w => w.id === d.id));
    await A.signIn('u3'); assert.strictEqual(await A.getWork(d.id), null); assert.strictEqual((await A.listWorks({ status: 'draft', authorId: 'u1' })).length, 0);
    await A.signIn('u1'); await rej(A.saveWork({ id: d.id, title: 'x', imageUrls: [] }), /1–10/);
    const px = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const pub = await A.saveWork({ ...good, id: d.id, imageUrls: [px, 'https://i.example.com/b.png'], cover: 1 });
    assert(pub.status === 'active' && pub.cover === 1 && (await A.listWorks()).some(w => w.id === d.id));
    await rej(A.saveWork({ id: d.id, title: 'x', imageUrls: [px] }, { draft: true }), /草稿/);
  });
  await t('上傳圖片格式與大小限制、封面索引修正', async () => {
    await A.signIn('u1');
    await rej(A.saveWork({ ...good, imageUrls: ['data:text/html;base64,AAAA'] }), /https/);
    await rej(A.saveWork({ ...good, imageUrls: ['data:image/jpeg;base64,' + 'A'.repeat(1.3e6)] }), /https/);
    const w = await A.saveWork({ ...good, imageUrls: ['data:image/png;base64,iVBORw0KGgo='], cover: 9 }); assert.strictEqual(w.cover, 0);
  });
  await t('草稿可刪除', async () => { await A.signIn('u1'); const d = await A.saveWork({ title: 't' }, { draft: true }); await A.deleteWork(d.id); assert.strictEqual(await A.getWork(d.id), null); });
  await t('AC-08 留言：字數上限、登入限制、空白被拒、可刪自己的', async () => {
    await A.signOut(); await rej(A.addComment('w1', 'hi'), /登入/);
    await A.signIn('u3'); await rej(A.addComment('w1', '   '), /留言內容/); await rej(A.addComment('w1', 'a'.repeat(201)), /200/);
    const c = await A.addComment('w1', 'a'.repeat(200)); assert.strictEqual([...c.text].length, 200);
    await rej(A.addComment('nope', 'x'), /不存在/);
    await A.signIn('u1'); await rej(A.deleteComment(c.id), /無法/);
    await A.signIn('u3'); await A.deleteComment(c.id); assert(!(await A.listComments('w1')).some(x => x.id === c.id));
    const list = await A.listComments('w1'); assert(list.every((x, i) => i === 0 || list[i - 1].createdAt >= x.createdAt), '最新在前');
  });
  await t('AC-08 表情：每種一次、可取消、只接受 5 種', async () => {
    await A.signIn('u_admin'); const before = (await A.getReactions('w2')).counts.fun;
    assert.strictEqual(await A.toggleReaction('w2', 'fun'), true); let r = await A.getReactions('w2'); assert(r.counts.fun === before + 1 && r.mine.includes('fun'));
    await A.toggleReaction('w2', 'cheer'); r = await A.getReactions('w2'); assert(r.mine.includes('fun') && r.mine.includes('cheer'));
    assert.strictEqual(await A.toggleReaction('w2', 'fun'), false); r = await A.getReactions('w2'); assert(r.counts.fun === before && !r.mine.includes('fun'));
    await rej(A.toggleReaction('w2', 'bad'), /表情/); assert.strictEqual(A.reactionTypes.length, 5);
    await A.signOut(); await rej(A.toggleReaction('w2', 'like'), /登入/); assert.deepStrictEqual((await A.getReactions('w2')).mine, []);
  });
  await t('卡片計數與刪除作品時連帶清除留言表情', async () => {
    await A.signIn('u1'); const w = await A.saveWork(good); await A.signIn('u3'); await A.addComment(w.id, 'x'); await A.toggleReaction(w.id, 'like');
    assert.deepStrictEqual((await A.getStats([w.id]))[w.id], { reactions: 1, comments: 1 });
    await A.signIn('u1'); await A.deleteWork(w.id); assert.deepStrictEqual((await A.getStats([w.id]))[w.id], { reactions: 0, comments: 0 });
  });
  await t('FR-25 檢舉留言→管理員刪除留言／停權留言者／駁回', async () => {
    await A.signIn('u3'); const c1 = await A.addComment('w1', '不當留言1'), c2 = await A.addComment('w1', '不當留言2'), c3 = await A.addComment('w1', '誤檢舉');
    await A.signIn('u1'); for (const c of [c1, c2, c3]) await A.report(c.id, '騷擾', '', 'comment'); await rej(A.report('nope', '其他', '', 'comment'), /不存在/);
    await A.signIn('u_admin'); const rs = (await A.listReports()).filter(r => r.targetType === 'comment' && r.status === 'pending'); assert.strictEqual(rs.length, 3);
    assert((await A.getComment(c1.id)).text === '不當留言1');
    await A.resolveReport(rs.find(r => r.targetId === c1.id).id, 'remove'); assert(!(await A.listComments('w1')).some(x => x.id === c1.id));
    await rej(A.resolveReport(rs.find(r => r.targetId === c3.id).id, 'regrade', 'adult'), /不適用/);
    await A.resolveReport(rs.find(r => r.targetId === c3.id).id, 'dismiss'); assert((await A.listComments('w1')).some(x => x.id === c3.id));
    await A.resolveReport(rs.find(r => r.targetId === c2.id).id, 'ban'); await A.signIn('u3'); await rej(A.addComment('w1', 'x'), /停權/);
  });
  await A.reset();
  const sGood = { type: 'novel', title: '測試連載', description: '', cover: '', status: 'ongoing', circleTag: '原創', tags: ['x'], rating: 'general' };
  await t('FR-11 建立連載：驗證、類型不可改、僅創作者', async () => {
    await A.signIn('u1'); await rej(A.saveSeries({ ...sGood, type: 'x' }), /類型/); await rej(A.saveSeries({ ...sGood, title: ' ' }), /標題/);
    await rej(A.saveSeries({ ...sGood, rating: '' }), /分級/); await rej(A.saveSeries({ ...sGood, circleTag: '' }), /作品圈/); await rej(A.saveSeries({ ...sGood, tags: ['1', '2', '3', '4', '5'] }), /4/);
    const s = await A.saveSeries(sGood); assert.strictEqual(s.chapterCount, 0);
    const e = await A.saveSeries({ ...sGood, id: s.id, type: 'comic', title: '改名' }); assert(e.type === 'novel' && e.title === '改名');
    await A.signIn('u2'); await rej(A.saveSeries({ ...sGood, id: s.id }), /自己/); await A.signOut(); await rej(A.saveSeries(sGood), /登入/);
  });
  await t('FR-12 小說章節：字數上限、草稿僅作者可見、發布依序編號且不能退回草稿', async () => {
    await A.signIn('u1'); const s = (await A.listSeries({ authorId: 'u1' })).find(x => x.title === '改名');
    await rej(A.saveChapter({ seriesId: s.id, title: 'a', text: '' }), /內容/); await rej(A.saveChapter({ seriesId: s.id, title: 'a', text: 'あ'.repeat(20001) }), /20,?000/);
    const d = await A.saveChapter({ seriesId: s.id, title: '', text: '草稿內容' }, { draft: true }); assert.strictEqual(d.status, 'draft');
    assert.strictEqual((await A.getSeries(s.id)).chapterCount, 0); assert(!(await A.listWall()).some(x => x.id === s.id), '無已發布章節不上牆');
    await A.signOut(); assert.strictEqual(await A.getChapter(d.id), null); assert.strictEqual(await A.getSeries(s.id), null);
    await A.signIn('u1'); const c1 = await A.saveChapter({ id: d.id, seriesId: s.id, title: '第一章', text: '甲乙丙丁戊己庚辛' }); assert(c1.status === 'published' && c1.order === 1);
    const c2 = await A.saveChapter({ seriesId: s.id, title: '第二章', text: '第二章內容' }); assert.strictEqual(c2.order, 2);
    await rej(A.saveChapter({ id: c1.id, title: 'x', text: 'y' }, { draft: true }), /草稿/);
    assert.deepStrictEqual(await A.chapterNav(c1.id), { prev: null, next: { id: c2.id, title: '第二章' } }); assert((await A.chapterNav(c2.id)).prev.id === c1.id);
    assert((await A.listWall()).some(x => x.id === s.id && x.kind === 'series' && x.latest.id === c2.id), '混排顯示最新章節');
  });
  await t('FR-12 漫畫章節：1–30 張、格式驗證、他人不可新增', async () => {
    await A.signIn('u2'); const sc = (await A.listSeries({ authorId: 'u2' })).find(x => x.type === 'comic'); const im = 'https://x.com/a.png';
    await rej(A.saveChapter({ seriesId: sc.id, title: 'a', imageUrls: [] }), /圖片/); await rej(A.saveChapter({ seriesId: sc.id, title: 'a', imageUrls: Array(31).fill(im) }), /30/);
    await rej(A.saveChapter({ seriesId: sc.id, title: 'a', imageUrls: ['http://x.com/a.png'] }), /格式/);
    const c = await A.saveChapter({ seriesId: sc.id, title: '新話', imageUrls: Array(30).fill(im) }); assert.strictEqual(c.pages, 30);
    await A.signIn('u1'); await rej(A.saveChapter({ seriesId: sc.id, title: 'a', imageUrls: [im] }), /自己/);
  });
  await t('FR-13 螢光筆：僅本人可見、範圍驗證、漫畫不可用、可移除', async () => {
    await A.signIn('u3'); const hs = await A.addHighlight('ch4', 0, 5, 'yellow'); assert.strictEqual((await A.listHighlights('ch4')).length, 1);
    await rej(A.addHighlight('ch4', 5, 5), /範圍/); await rej(A.addHighlight('ch4', 0, 99999), /範圍/); await rej(A.addHighlight('ch4', 0, 3, 'red'), /顏色/); await rej(A.addHighlight('ch1', 0, 3), /小說/);
    await A.signIn('u2'); assert.strictEqual((await A.listHighlights('ch4')).length, 0); await rej(A.removeHighlight(hs.id), /找不到/);
    await A.signOut(); await rej(A.addHighlight('ch4', 0, 3), /登入/); await A.signIn('u3'); await A.removeHighlight(hs.id); assert.strictEqual((await A.listHighlights('ch4')).length, 0);
  });
  await t('FR-20 追蹤動態含連載新章節；FR-21 連載檢舉與下架', async () => {
    await A.signIn('u3'); if (!(await A.isFollowing('u1'))) await A.toggleFollow('u1'); assert((await A.listFeed()).some(x => x.kind === 'series' && x.authorId === 'u1'));
    await A.report('s2', '侵權', '', 'series'); await A.signIn('u_admin'); const r = (await A.listReports()).find(x => x.targetType === 'series' && x.status === 'pending'); assert(r);
    await A.resolveReport(r.id, 'remove'); assert(!(await A.listWall()).some(x => x.id === 's2')); assert((await A.getSeries('s2')).removed); assert((await A.listSeries({ removed: true })).length === 1);
    await A.signOut(); assert.strictEqual(await A.getSeries('s2'), null); assert.strictEqual(await A.getChapter('ch4'), null);
    await A.signIn('u_admin'); await A.restoreSeries('s2'); assert((await A.listWall()).some(x => x.id === 's2'));
  });
  await t('刪除連載連帶刪除章節與標示', async () => {
    await A.signIn('u3'); await A.addHighlight('ch5', 0, 3); await A.signIn('u1'); await A.deleteSeries('s2');
    assert.strictEqual(await A.getChapter('ch5'), null); await A.signIn('u3'); assert.strictEqual((await A.listHighlights('ch5')).length, 0);
  });
  await t('FR-18 跨圈隨機探索：只含公開一般分級、最多 12 件、可重抽', async () => {
    await A.reset(); await A.signOut(); const r = await A.listRandom(12); assert(r.length > 0 && r.length <= 12);
    assert(r.every(x => x.rating === 'general' && (x.kind === 'series' || x.status === 'active')), '不含成人、爭議或草稿');
    assert.strictEqual(new Set(r.map(x => x.id)).size, r.length); assert((await A.listRandom(2)).length === 2);
    await A.signIn('u1'); const d = await A.saveWork({ ...good, rating: 'general' }, { draft: true }); assert(!(await A.listRandom(50)).some(x => x.id === d.id), '草稿不出現');
  });
  await t('FR-14 委託資訊：創作者可公布、訪客可見、驗證長度與狀態、一般會員不可', async () => {
    await A.reset(); await A.signIn('u1'); const u = await A.updateProfile({ name: '月影繪師', commission: { status: 'open', note: '接單', price: '800', contact: 'https://x.com/a' } });
    assert(u.commission.status === 'open'); await A.signOut(); assert.strictEqual((await A.getUser('u1')).commission.status, 'open');
    await A.signIn('u1'); await rej(A.updateProfile({ name: 'a', commission: { status: 'x' } }), /狀態/); await rej(A.updateProfile({ name: 'a', commission: { status: 'open', note: '字'.repeat(301) } }), /300/);
    assert.strictEqual((await A.updateProfile({ name: 'a', commission: { status: '' } })).commission, null);
    await A.signIn('u3'); await rej(A.updateProfile({ name: 'x', commission: { status: 'open' } }), /創作者/); assert.strictEqual((await A.updateProfile({ name: '小明' })).name, '小明');
  });
  await t('縮圖：作品與連載封面可帶縮圖，格式驗證，舊資料無縮圖仍可用', async () => {
    await A.reset(); await A.signIn('u1'); const th = 'data:image/jpeg;base64,/9j/4AAQ', big = 'data:image/jpeg;base64,' + 'A'.repeat(130000);
    const w = await A.saveWork({ ...good, imageUrls: ['https://i.example.com/a.png', 'https://i.example.com/b.png'], thumbUrls: [th], cover: 1 });
    assert.deepStrictEqual(w.thumbUrls, [th, '']);
    await rej(A.saveWork({ ...good, thumbUrls: ['javascript:alert(1)'] }), /縮圖/); await rej(A.saveWork({ ...good, thumbUrls: [big] }), /縮圖/);
    assert.deepStrictEqual((await A.saveWork({ ...good })).thumbUrls, ['']);
    const s = await A.saveSeries({ type: 'novel', title: 't', status: 'ongoing', circleTag: '原創', rating: 'general', cover: 'https://i.example.com/c.png', coverThumb: th });
    assert.strictEqual(s.coverThumb, th); assert.strictEqual(s.cardThumb, th);
    const s2 = await A.saveSeries({ id: s.id, type: 'novel', title: 't', status: 'ongoing', circleTag: '原創', rating: 'general', cover: '', coverThumb: th }); assert.strictEqual(s2.coverThumb, '');
    assert.strictEqual((await A.getSeries('s1')).cardThumb, 'https://img.example.com/s1-1-1.png');
  });
  await t('Google 登入：第一次建立一般會員、需 18+ 聲明、再次登入沿用資料、缺資料被拒', async () => {
    await A.reset(); await rej(A.signInExternal({}), /不完整/);
    const u = await A.signInExternal({ uid: 'g_abc123', name: '  小王  ' }); assert(u.id === 'g_abc123' && u.role === 'member' && u.name === '小王' && !u.ageConfirmedAt && u.ext);
    await A.confirmAge(); await A.updateProfile({ name: '小王子' }); await A.signOut(); assert.strictEqual(await A.me(), null);
    const again = await A.signInExternal({ uid: 'g_abc123', name: '別的名字' }); assert(again.name === '小王子' && again.ageConfirmedAt, '不覆蓋已編輯的資料與聲明');
    await rej(A.saveWork(good), /受邀創作者/); await A.signInExternal({ uid: 'g_abc123' }); assert.strictEqual((await A.me()).role, 'member');
    assert.strictEqual((await A.signInExternal({ uid: 'g_x', name: '' })).name, '新使用者');
  });
  console.log(`\n結果：${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
