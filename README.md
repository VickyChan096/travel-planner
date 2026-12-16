# 旅行規劃

和旅伴一起規劃行程、記帳與準備清單的網頁 App。資料存在你自己的 Google 試算表，不需要另外架設伺服器或資料庫。

## 功能

- **多趟旅行**：每趟旅行有自己的試算表分頁，可以用邀請碼和旅伴共用
- **行程**：每日地點、備案、交通票券，並在地圖上顯示路線
- **用 AI 調整行程**：匯出成文字檔交給 AI 修改，貼回後先確認差異再套用
- **記帳**：支援外幣與匯率，並計算分攤金額
- **清單**：待辦事項和每個人的行李清單

## 開始使用

### 1. 準備試算表

1. 建立一份新的 Google 試算表，打開「擴充功能 → Apps Script」。
2. 貼上 [`apps-script/Code.gs`](apps-script/Code.gs) 的全部內容並儲存，再重新整理試算表。
3. 在試算表選單執行「旅行 App → 1. 建立旅行清單」，並依畫面授權。
4. 執行「旅行 App → 2. 顯示通行碼」，把通行碼記下來。
5. 回到 Apps Script，選「部署 → 新增部署作業 → 網頁應用程式」。執行身分選「我」，存取權選「所有人」。
6. 複製結尾是 `/exec` 的網址。

更新 `Code.gs` 後，要到「部署 → 管理部署作業」建立新版本才會生效。

### 2. 連接 App

打開 App，輸入腳本網址和通行碼。邀請旅伴時，請給他們該趟旅行的邀請碼，不要給通行碼。

通行碼可以管理所有旅行，請不要公開，也不要寫進程式碼。

## 開發

需要 Node.js 22 以上。

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # 檢查型別
npm run build    # 打包到 dist/
```

## 發佈到 GitHub Pages

到 repo 的「Settings → Pages」，把 Source 設為「GitHub Actions」。之後推送到 `main` 就會自動發佈。

## 使用技術

React、TypeScript、Vite、Tailwind CSS、MapLibre GL、Google Apps Script
