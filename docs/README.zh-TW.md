# CVEBlast

[English](../README.md)

專案原始碼：[GitHub](https://github.com/ShangYi7/cveblast)

把真實 npm 安裝樹與 OSV 公開紀錄存進 Relate 單檔圖，追蹤間接漏洞鏈，並以 MCP 提供給本機工具。

需要 Node.js 22.12+、npm 與 Chrome。範例與 `.rl` 已附上，使用時不需 OSV 或 AI 金鑰。

```powershell
npm ci
npm run build
npm start
```

正式工作台：`http://127.0.0.1:8787/`；核心診斷：`http://127.0.0.1:8787/engine.html`。`npm start` 固定使用正式 CSP；`npm run dev` 用於 Vite 開發服務。兩者都只綁定 loopback。關閉自己啟動的服務請在其終端按 Ctrl+C。

正式工作台使用 Native HTTP；核心診斷使用獨立 worker 的 WASM OPFS。**兩種儲存分別驗證，沒有主張 .rl 與 OPFS 檔案互通**。瀏覽器完成首次載入後，診斷頁可由 service worker 快取殼層、由 OPFS 查圖及離線匯入。首次開啟仍須取得本機靜態資產，並非憑空在未載入過的瀏覽器離線啟動。瀏覽器 live_osv 尚未提供，請用 Native API；正式 UI 的完整互動驗收請見 UI 工作者報告。

```powershell
npm run mcp
npm run verify:mcp
npm run verify:browser
```

stdio MCP 設定的 command 為 `node`、args 為 `['--import','tsx','server/mcp.ts']`，cwd 設為本 repo。只有七項唯讀工具，沒有寫檔、執行 shell 或 AI provider 工具。

資料、數據與驗證：[驗證報告](verification.md)、[API 合約](api-contract.md)、[機器可讀證據](evidence/core.json)。唯一型別在 `shared/contracts.ts`，不要複製一套平行型別。

範例是用 npm 真正產生的歷史依賴鎖檔，**只用作分析，不安裝或執行其中的舊套件**。`sample-data/npm-project` 的產生指令使用 `--package-lock-only --ignore-scripts --audit=false`。已附 v2 與 v3，實測兩者安裝節點與邊一致。原始 OSV 回應在 `sample-data/osv-raw`，來源與 SHA-256 在 `sample-data/sources.json`；`osv-query-payloads.json` 可驗證送出的欄位只含 name、npm ecosystem、version。

離線快照只涵蓋精確 name@version；未涵蓋者是未知，不代表安全。live_osv 要求 `confirmLiveOsv:true`，會連向 OSV 官方 API 並在本機 `data/scans` 保存原始回應與回執，不送原始碼、本機路徑或專案名稱。這些紀錄由操作者自行保留與刪除，不上傳也不納入 Git。AI advisor 尚未實作。

Greedy set cover 只是在已列舉路徑中挑選直接依賴，並非數學全域最優。what-if 模擬切斷路徑，並非證明升級能消除漏洞；沒有新 lockfile 重掃證據就不提供升級目標或 overrides。

MIT 授權；Relate 套件本身遵循其 Apache-2.0 授權。
