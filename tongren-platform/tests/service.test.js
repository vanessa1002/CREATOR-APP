// 服務層功能測試：node tests/service.test.js
const A = require('../js/data.js'), assert = require('assert');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '-', e.message); } };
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
  console.log(`\n結果：${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
