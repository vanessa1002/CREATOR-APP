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
    const [{ initializeApp }, { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js')]);
    const auth = getAuth(initializeApp(cfg)), provider = new GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
    window.Auth = {
      enabled: true,
      async signIn() { try { await signInWithPopup(auth, provider); } catch (e) { throw new Error(FRIENDLY[e.code] || '登入失敗：' + (e.code || e.message)); } },
      async signOut() { await signOut(auth); }
    };
    onAuthStateChanged(auth, async user => {
      const me = await window.Api.me();
      if (user) await window.Api.signInExternal({ uid: user.uid, name: user.displayName || (user.email || '').split('@')[0], photo: user.photoURL || '' });
      else if (me && me.ext) await window.Api.signOut(); // 只登出 Google 帳號的工作階段，不影響開發用測試帳號
      emit();
    });
  } catch (e) { fail('無法載入 Firebase，請檢查網路與設定：' + (e.message || e)); emit(); }
}
})();
