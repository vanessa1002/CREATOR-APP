// 登入服務（Firebase Authentication，Google 登入）。
// 只負責「你是誰」：登入成功後把 uid／顯示名稱交給 Api.signInExternal，其餘資料（角色、18+ 聲明、作品）仍由 Api 管理，
// 之後串接 Firestore 時只需替換 data.js，這個檔案不用改。
(async () => {
const cfg = window.FIREBASE_CONFIG, emit = () => window.dispatchEvent(new CustomEvent('auth-changed'));
const FRIENDLY = {
  'auth/popup-closed-by-user': '登入視窗被關閉了，請再試一次',
  'auth/cancelled-popup-request': '登入視窗被關閉了，請再試一次',
  'auth/popup-blocked': '瀏覽器擋住了登入視窗，請允許本站的彈出視窗後再試',
  'auth/unauthorized-domain': '此網址尚未加入 Firebase 的 Authorized domains，請到 Firebase 主控台 → Authentication → 設定 → 已授權網域新增',
  'auth/operation-not-allowed': 'Firebase 尚未啟用 Google 登入方式，請到 Authentication → Sign-in method 啟用',
  'auth/network-request-failed': '網路連線失敗，請稍後再試'
};
const fail = msg => { window.Auth = window.Auth || { enabled: false, signIn: async () => { throw new Error(msg); }, signOut: async () => {} }; };
if (!(cfg && cfg.apiKey)) { /* 未設定 Firebase：沿用模擬登入 */ }
else {
  try {
    const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
    const [{ initializeApp }, { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }, F, S] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js'), import(base + 'firebase-storage.js')]);
    const app = initializeApp(cfg), auth = getAuth(app), fs = F.getFirestore(app), storage = S.getStorage(app), provider = new GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
    window.Auth = {
      enabled: true,
      async signIn() { try { await signInWithPopup(auth, provider); } catch (e) { throw new Error(FRIENDLY[e.code] || '登入失敗：' + (e.code || e.message)); } },
      async signOut() { await signOut(auth); }
    };
    // 雲端資料層：Firestore 讀寫、Storage 上傳（邏輯在 cloud.js）
    const sdk = { collection: F.collection, doc: F.doc, getDoc: F.getDoc, getDocs: F.getDocs, query: F.query, where: F.where, writeBatch: F.writeBatch, ref: S.ref, uploadBytes: S.uploadBytes, getDownloadURL: S.getDownloadURL };
    window.Api.useCloud(deps => window.Cloud.create({ sdk, fs, storage, ...deps }));
    onAuthStateChanged(auth, async user => {
      try { await window.Api.cloudSync(user ? { uid: user.uid, name: user.displayName || (user.email || '').split('@')[0], photo: user.photoURL || '' } : null); }
      catch (e) { window.Api.cloudFailed('無法從雲端載入資料：' + (e.code || e.message || e) + '。請確認已建立 Firestore 並貼上安全規則。'); }
      emit();
    });
  } catch (e) { fail('無法載入 Firebase，請檢查網路與設定：' + (e.message || e)); window.Api.cloudFailed('無法載入 Firebase，請檢查網路與設定：' + (e.message || e)); emit(); }
}
})();
