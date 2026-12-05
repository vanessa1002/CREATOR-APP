// Firebase 設定檔。
// 1) 到 Firebase 主控台 → 專案設定 → 一般 → 「你的應用程式」→ 網頁應用程式，複製 firebaseConfig 貼到下方。
// 2) 保持 null 時，網站會使用示範用的模擬登入（不連線 Firebase）。
// firebaseConfig 是公開資訊（不是密碼），資料安全靠 Firebase 的 Authorized domains 與 Security Rules。
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyAgtMNa33rr0Y0F6r_mPYWaCUNz9oRUXHA",
  authDomain: "creator-5a2ee.firebaseapp.com",
  projectId: "creator-5a2ee",
  storageBucket: "creator-5a2ee.firebasestorage.app",
  messagingSenderId: "765287504476",
  appId: "1:765287504476:web:4f0ede71d758c44585a499"
};
/* 範例：
window.FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "你的專案.firebaseapp.com",
  projectId: "你的專案",
  appId: "1:123456789:web:abcdef"
};
*/
// 設定 Firebase 後即進入「雲端模式」：資料存在 Firestore、圖片存在 Storage、不顯示示範帳號。
// 想回到純示範（資料只存在瀏覽器）時，把上面的 window.FIREBASE_CONFIG 改回 null。
window.APP_OPTIONS = {};
