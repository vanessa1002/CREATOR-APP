# Firebase 設定步驟（Firestore 與 Storage）

網站在 `js/firebase-config.js` 填入 Firebase 設定後，會自動進入「雲端模式」：資料存在 Firestore、圖片存在 Storage、不顯示示範帳號。

## 1. 貼上 Firestore 安全規則（必做）
1. Firebase 主控台 → 建置 → Firestore Database → 「規則」分頁。
2. 把 `firebase/firestore.rules` 的全部內容貼上，取代原本的內容，按「發布」。
   沒貼規則前，資料庫是「正式版模式」，所有讀寫都會被拒絕。

## 2. 設定自己為管理員（必做）
1. 先用網站「使用 Google 登入」登入一次（會建立你的會員資料）。
2. 主控台 → Authentication → 「使用者」分頁，複製你那一列的「使用者 UID」。
3. 主控台 → Firestore Database → 「資料」分頁 → 「開始集合」，集合 ID 填 `admins`，文件 ID 貼上剛剛的 UID，欄位隨便填一個（例如 `note`，字串 `admin`），儲存。
4. 回到網站重新整理，側欄會出現「管理後台」。

## 3. 建立官方作品圈與邀請碼
管理後台 →「官方作品圈 Tag」新增（例如 原創）；按「產生邀請碼」，把邀請碼給創作者，對方在「邀請碼」頁輸入即可發布作品。

## 4. 啟用 Storage 並貼上規則（發布作品需要）
1. 主控台 → 建置 → Storage → 「開始使用」。需要先升級 Blaze 方案（綁定付款方式；建議在 Google Cloud 設定預算提醒）。位置建議選 US-CENTRAL1、US-EAST1 或 US-WEST1（有永久免費額度）。
2. 「規則」分頁貼上 `firebase/storage.rules` 的內容，按「發布」。

## 5. 常見錯誤
- 「沒有權限執行這個操作」：Firestore 規則沒貼，或該帳號權限不足。
- 「圖片上傳被拒絕／找不到 Storage」：Storage 尚未啟用，或規則沒貼。
- 「網域未授權」：Authentication → 設定 → 已授權網域，加入你的網址。
- 想回到純示範（資料只存瀏覽器）：把 `js/firebase-config.js` 的 `window.FIREBASE_CONFIG` 改回 `null`。
