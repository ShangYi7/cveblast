# CVEBlast 最終收斂驗證報告

驗證日期：2026-12-09（Asia/Taipei）。指定並核對的基底為 `b02071ee8ec0c89f1168a41dd7eb31aa2fbf8331`，開始時 HEAD 完全相同，git status 乾淨；專案與 G:/、G:/code/、G:/code/Hackathons/ 未找到額外 AGENTS.md／GEMINI.md，沿用本次交辦規則。程式與測試均由本工作者執行，沒有子工作者；未 push、建立 PR、部署、migration、seed 或停止他人服務。

## 修補結果

- M1：僅接受以 node_modules/套件（含 scope）逐層組成的安裝位置，保留既有 2,048 字元上限，拒絕空段、點段、反斜線與多餘路徑片段，限制最多 64 層。每套件四種依賴欄位的相異名稱合計不超過 1,000，包含非根套件 dev 宣告；重複名稱不重複計數。第 20,001 條已解析邊即拋錯，不再解析後續宣告。
- M2：分析 API 的 SIMULATION_NOTICE 使用英文，React 兩頁籤讀取既有 EN／繁中字典；語系切換不改動模擬選取。MCP 七個工具說明皆改為英文，沒有更改工具權限或輸入合約。
- L1：原 Python 使用者絕對路徑改為 python；掃描全部 docs 未發現本機使用者目錄的絕對路徑。文件中的 Python 安裝命令本次未執行，本機未提供裸 python 命令；文件沿用一般 Python 環境的標準命令。
- 正式入口：npm start 執行 node --import tsx server/start.ts，設定 production 後才動態 import，明確呼叫 production 模式並在 SIGINT／SIGTERM 關閉自己建立的服務。
- 文件與素材：英文模板落為根 README，繁中版移至 docs/README.zh-TW.md 並修正相對連結；新增 Devpost／展示腳本與封面／架構圖，既有拓樸圖未修改。啟動統一 npm ci && npm run build && npm start，PowerShell 5.1 註明依序執行三條命令；CLI 遙測關閉統一 relate telemetry off。專案網址為 https://github.com/ShangYi7/cveblast；影片發布後補入[正式 MP4](https://github.com/ShangYi7/cveblast/releases/download/v1.0.0-hackathon/cveblast-demo.mp4) 與 [Release／英文字幕](https://github.com/ShangYi7/cveblast/releases/tag/v1.0.0-hackathon)。

## 自動檢查與時間

環境：Windows、Node.js v24.21.0、npm 11.5.2。

| 檢查 | 結果 |
|---|---|
| npm ci | 通過，新增 338 套件，audit 339 套件、0 vulnerabilities；eslint 版本已停止支援警告仍存在 |
| npm run typecheck | 最終通過；首次發現 start.ts 缺少模組標記，補 export {} 後重跑通過 |
| npm run lint | 通過 |
| npm run build | 通過；Vite 對 Zod 兩處 PURE 註解提出警告並移除該註解，未造成失敗 |
| npm test | 18/18，0 失敗／略過，總耗時 736.6301 毫秒；原 13 項＋本次 5 項 |
| git diff --check | 通過 |

新增測試：64／65 層界線及 scoped package 向上解析；非 npm 路徑與惡意片段；1,000／1,001 相異依賴（合併欄位、根與非根 dev）；20,000／20,001 邊且確認超限先於後續非法名稱中止；獨立子程序的惡意輸入限時測試。

惡意時間以子程序 performance.now 計算 parseLockfile 本身：901 個非安裝格式片段（1,801 字元）、1,000 個缺失依賴為 **8.154 毫秒**；65 層 node_modules、1,000 個缺失依賴為 **2.454 毫秒**。整個惡意測試子程序含啟動為 278.5639 毫秒，execFileSync timeout 設為 5,000 毫秒，避免同步迴圈卡住測試執行緒；這是本機單次量測，不是跨機效能保證。

本機原始紀錄（Git 忽略）：.verification/final-typecheck.log、final-lint.log、final-build.log、final-test.log、final-http.json。

## Production HTTP 與埠

啟動前 Get-NetTCPConnection -LocalPort 8787 -State Listen 沒有 listener，才執行 npm start。伺服器只綁定 127.0.0.1:8787，本次 Node PID 14136，命令列為 node --import tsx server/start.ts；Invoke-WebRequest 實測首頁 HTTP **200**。

實際 Content-Security-Policy：

`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; worker-src 'self' blob:`

驗證後對本次 npm start 終端送 Ctrl+C，該終端已結束，再查 8787 沒有 listener。沒有終止其他程序。[機器可讀 HTTP／埠證據](evidence/final-production.json)。

## 真實瀏覽器重現

使用 Ego Lite Chromium 真實頁面，視窗 1209×832，工作台資料為已附的真實歷史 lockfile／Relate 範例。首次開啟相同本機來源時顯示另一專案 CircleMap 的舊 service worker 殼層；以 **此頁** Network.setBypassServiceWorker(bypass=true) 與 Page.reload(ignoreCache=true) 繞過，未清除瀏覽器／使用者儲存。這代表本次直接驗證正式伺服器資產，不驗證舊 service worker 的遷移或離線快取。

1. 開啟 http://127.0.0.1:8787/，等待 CVEBlast 載入 84 套件、81 漏洞，預設 EN。
2. 點 Min Fix，確認英文演算法與免責聲明，完整 tabpanel 文字及 aria-label 均無漢字；語言切換按鈕「繁中」是必要的語系名稱，不屬於頁籤內容。
3. 點 Simulate Top 2，再點 Simulate 2，確認 tar 與 axios、56/87 路徑、64.37%，完整頁籤文字與 aria-label 均無漢字。截圖只顯示視窗範圍，JSON 保留包含捲動下方的完整 tabpanel 文字。
4. 點繁中，確認相同兩個選取與 64.37% 保留，免責聲明切成繁中且沒有殘留英文聲明。
5. 點最小修補 3，確認繁中免責聲明、tar／axios 勾選保留。四張截圖皆已人工開圖檢查。

| 畫面 | 截圖 | 完整頁籤文字 |
|---|---|---|
| EN Min Fix | [截圖](evidence/final-en-min-fix.png) | [JSON](evidence/final-en-min-fix.json) |
| EN Simulate | [截圖](evidence/final-en-simulate.png) | [JSON](evidence/final-en-simulate.json) |
| 繁中 Min Fix | [截圖](evidence/final-zh-min-fix.png) | [JSON](evidence/final-zh-min-fix.json) |
| 繁中 Simulate | [截圖](evidence/final-zh-simulate.png) | [JSON](evidence/final-zh-simulate.json) |

## 修改檔案

- `CHANGELOG.md`
- `README.md`
- `docs/README.zh-TW.md`
- `docs/assets/cveblast-architecture.png`
- `docs/assets/cveblast-devpost-cover.png`
- `docs/demo-script.md`
- `docs/devpost-submission.md`
- `docs/evidence/final-en-min-fix.json`
- `docs/evidence/final-en-min-fix.png`
- `docs/evidence/final-en-simulate.json`
- `docs/evidence/final-en-simulate.png`
- `docs/evidence/final-production.json`
- `docs/evidence/final-zh-min-fix.json`
- `docs/evidence/final-zh-min-fix.png`
- `docs/evidence/final-zh-simulate.json`
- `docs/evidence/final-zh-simulate.png`
- `docs/final-verification.md`
- `docs/verification.md`
- `package.json`
- `server/mcp.ts`
- `server/start.ts`
- `shared/analysis.ts`
- `shared/parser.ts`
- `src/components/insights/tabs/MinimalFixTab.tsx`
- `src/components/insights/tabs/SimulateFixTab.tsx`
- `src/i18n/en.ts`
- `src/i18n/zh-TW.ts`
- `tests/parser-limits.test.ts`

## 未驗證範圍與限制

本次只驗證指定的 parser、聲明、啟動與文件，不是全面資安稽核；依本次明確授權執行一般本機 npm 測試，未聲稱具備隔離 OS 資源配額的惡意碼沙箱。未重跑 live OSV、MCP client、Relate CLI／Python、OPFS 離線、Firefox／Safari、macOS／Linux 實機或公開部署；start 寫法跨平台且在 Windows 本機驗證。未驗證 CVE 修復版本或真的升級套件；模擬仍只表示切斷已列舉路徑。標準 npm test 涵蓋既有唯讀 Native 與離線案例，不等於上述外部服務驗收。

本次提交只含本次檔案；提交 hash 與提交後 git status 另附於工作者最終交接，避免把報告自身 commit hash 寫入同一提交造成循環。

## 技能使用

參考 changelog-writing 撰寫現象、解法與完整路徑；security-audit 僅採本次指定信任邊界的聚焦指引，不擴大稽核；ego-browser 用於真實頁面驗證。modern-web-guidance 查詢 internationalization，回傳項目沒有本次既有字典文字替換適用的指引，因此未套用新的 Web API／CSS 作法。
