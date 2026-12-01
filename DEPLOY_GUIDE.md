# 🚀 Wordle PVP 免費公開上線與 Google 搜尋收錄教學手冊

這份手冊專為**第一次把網站放上公開網路（WWW）**的你設計。不用擔心看不懂專有名詞，下面會先用白話解釋每個零件在做什麼，再一步一步帶你操作。

---

## 📖 名詞白話小字典

| 專有名詞 | 白話意思 | 在本專案的角色 |
| :--- | :--- | :--- |
| **雲端主機 (Hosting)** | 借一台 24 小時開機、連著網際網路的電腦來跑你的 Python 程式 | 我們使用 **Render（免費方案）** |
| **WSGI / Gunicorn + Gevent** | 正式上線用的「高效能接待員」，能同時應付多人連線與即時對戰（WebSocket） | 取代原本只能在本機開發的 `python run.py` |
| **SQLite vs PostgreSQL** | 兩種資料庫。SQLite 是一個本機檔案；PostgreSQL 是獨立的專業資料庫伺服器。Render 免費主機每次休眠重啟會清空本機檔案，所以上線一定要接雲端 PostgreSQL | 本機開發自動用 SQLite；線上正式環境用免費的 **Neon PostgreSQL** |
| **環境變數 (Env Vars)** | 放在伺服器保險箱裡的秘密設定（例如金鑰、資料庫密碼），不會直接寫死在程式碼或上傳到 GitHub | `FLASK_SECRET_KEY`、`DATABASE_URL`、`GOOGLE_SITE_VERIFICATION` |
| **HTTPS (SSL)** | 網址列旁邊的小鎖頭，代表玩家與網站間的密碼與資料都有加密保護 | Render 免費自動幫你掛好，不用自己申請 |
| **SEO / Sitemap / Search Console** | SEO 是讓 Google 看懂你的網站；`sitemap.xml` 是給 Google 爬蟲看的地圖；Search Console 是去 Google 官方後台登記網站 | 讓你做好的遊戲真的能被大家在 Google 搜尋到 |

---

## 🪜 上線四步驟（照著做就能完成！）

### Step 1：把最新的程式碼推上 GitHub

雲端主機（Render）是直接從你的 GitHub 倉庫抓程式碼來跑的，所以第一步要確保最新程式已經在 GitHub 上：

```bash
git status
git add .
git commit -m "Prepare for production deployment, SEO, guest mode, and agent docs"
git push origin main
```

---

### Step 2：在 Neon 建立免費永久資料庫（約 2 分鐘）

> 目的：讓玩家的帳號、分數、排行榜永久保存，不會因為 Render 休眠重啟而消失。

1. 打開 [https://neon.tech](https://neon.tech)，點 **Sign Up**，直接選擇 **Continue with GitHub** 登入。
2. 建立一個新專案（Project）：
   - Project name：`wordle-pvp`
   - Region：選離台灣最近的亞洲節點（例如 **Singapore (`aws-ap-southeast-1`)**）。
   - Postgres version：維持預設即可。
3. 建立完成後，在主控台找到 **Connection string（連線字串）**，複製那一整串以 `postgresql://` 開頭的網址（長得像 `postgresql://neondb_owner:xxxx@ep-xxxx.aws.neon.tech/neondb?sslmode=require`）。
   - ⚠️ 這串網址包含資料庫密碼，**請妥善保管、不要上傳到公開 GitHub**。

---

### Step 3：在 Render 部署網站（約 3 分鐘）

> 目的：把 Python 伺服器放到公開網路上，拿到 `https://xxxx.onrender.com` 網址。

1. 打開 [https://render.com](https://render.com)，點 **Get Started**，選擇 **GitHub** 登入。
2. 專案已經幫你寫好了 [`render.yaml`](./render.yaml) 一鍵藍圖檔：
   - 方式 A（推薦，Blueprint 一鍵建置）：在 Render 右上角點 **New +** ➔ **Blueprint** ➔ 授權並選擇你的倉庫 `willstartgame/wordle_game`。
   - Render 會自動讀取 `render.yaml` 裡的所有啟動指令、健康檢查 `/health` 與預設環境變數，並跳出表單請你填入尚未設定的值：
     - **`DATABASE_URL`**：貼上剛剛從 Neon 複製的 `postgresql://...` 連線字串。
     - **`GOOGLE_SITE_VERIFICATION`**：先留空，等下一步去 Google 拿到驗證碼再回來填。
     - **`SITE_URL`**：可先留空，等服務建立拿到網址（例如 `https://wordle-pvp.onrender.com`）後再回來填入完整網址（結尾不要加 `/`）。
3. 點擊 **Apply / Deploy**，等待約 2~3 分鐘安裝套件與啟動。
4. 看到狀態變成綠色 **Live** 後，點擊頁面左上角給你的網址（例如 `https://wordle-pvp.onrender.com`），你就能在手機和電腦打開自己的網站了！

> 💡 **關於免費方案的 15 分鐘休眠**：Render Free 如果連續 15 分鐘沒有人連上網站，主機就會先睡覺省電；下一個人點開網址時需要等約 30~50 秒喚醒，醒來後遊戲與即時對戰就會跟平常一樣順暢！

---

### Step 4：向 Google 登記網站，讓大家搜尋得到（約 3 分鐘）

> 目的：剛上線的網站 Google 還不知道它存在，要去 Google 官方後台登記並提交 `sitemap.xml`。

1. 打開 **Google Search Console**：[https://search.google.com/search-console](https://search.google.com/search-console)，使用你的 Google 帳號登入。
2. 點擊左上角「新增資源」➔ 選擇右邊的 **「網址前置字元 (URL prefix)」** ➔ 輸入你的完整網址（例如 `https://wordle-pvp.onrender.com`）。
3. 在「驗證擁有權」畫面，向下展開 **「HTML 標記 (HTML tag)」**，你會看到類似這樣的一行字：
   ```html
   <meta name="google-site-verification" content="ABC123XYZ_這段就是驗證碼" />
   ```
   - 只需要複製 `content="..."` 引號裡面的那一串英文數字驗證碼。
4. 回到 **Render 後台** ➔ 點進你的 `wordle-pvp` 服務 ➔ 左側選單 **Environment** ➔ 編輯 **`GOOGLE_SITE_VERIFICATION`** 貼上剛剛那串驗證碼，同時把 **`SITE_URL`** 填上你的網址（例如 `https://wordle-pvp.onrender.com`）➔ 點 **Save, rebuild, and deploy**。
5. 等 1~2 分鐘 Render 重新部署完成（確保網頁能打開），回到 Google Search Console 點擊 **「驗證」**，就會看到綠色的驗證成功提示！
6. 接著在 Google Search Console 左側選單點 **「Sitemap」** ➔ 輸入 `sitemap.xml` ➔ 點 **「提交」**。
7. 額外加分：點上方搜尋列「網址檢查」，輸入你的首頁網址並按 **「要求建立索引」**。通常幾天內 Google 就會正式收錄你的網站！

---

## 🔄 日後要更新網站功能怎麼辦？

超簡單！每次你在自己電腦修改完程式碼（或請 AI 幫你加完新功能）並確認測試通過後，只要：
```bash
git add .
git commit -m "說明這次改了什麼"
git push origin main
```
Render 偵測到 GitHub 有新程式，就會**自動重新建置並更新你的線上網站**，完全不需要手動重啟！

---

## 🛟 常見問題排解

- **Q：打開網站一直轉圈圈很久才出來？**
  - A：這是 Render Free 休眠後正在甦醒（約 30~50 秒），重新整理一次通常就好了。
- **Q：怎麼看網站有沒有報錯？**
  - A：進 Render 後台 ➔ 點你的服務 ➔ 左側 **Logs**，就能即時看到伺服器的運作紀錄。
- **Q：以後想換成自己買的 `.com` 網址可以嗎？**
  - A：可以！到 Render 服務的 **Settings** ➔ **Custom Domains** 照著畫面指引把網域指過去，並同步更新 `SITE_URL` 環境變數即可，程式碼不用改。
