# CVEBlast 核心驗證

驗證日期：2026-12-09，Windows x64、Node.js 24.21.0、npm 11.5.2、Chrome headless。工作對應 item 23、原始策劃師請求 `msg_5e0733cdfc2b`。這是本機核心交付，不含 push、部署或 PR。

核心提交的精確檔案清單：[core-files.txt](evidence/core-files.txt)。UI 的 DESIGN.md、index.html、src/main.tsx、App.tsx、components／styles／i18n／hooks 由原工作者另外提交，沒有混入核心提交。

## 實際數據

數據由重新開啟 `data/cveblast-demo.rl` 查回，完整機器證據在 [core.json](evidence/core.json)。

| 項目 | 實測值 |
|---|---:|
| npm 安裝位置節點 | 84 |
| 根專案直接依賴邊 | 5 |
| 套件間依賴邊 | 123 |
| 依賴邊合計 | 128 |
| AFFECTED_BY 命中邊 | 81 |
| OSV 原始全文紀錄 | 82 |
| aliases 去重後漏洞群組 | 81 |
| 群組內不同 CVE aliases | 82 |
| 群組內不同 GHSA aliases | 82 |
| 根專案可達漏洞路徑 | 87 |
| Ghost chains（路徑套件深度至少 2） | 19 |
| Ghost 漏洞群組 | 13 |
| 來源明示 Critical／High 群組 | 46 |
| 安裝圖 BFS 最深深度 | 5 |
| 漏洞鏈最深套件深度 | 3 |
| 未解析的依賴宣告 | 0 |
| 離線快照覆蓋 | 84 命中、0 未覆蓋 |
| Native 單檔大小 | 319,488 bytes |

路徑深度上限 16、路徑上限 10,000、展開上限 50,000；本範例展開 174 次、跳過循環 0 次、未截斷。刻意含循環與限額的測試會正確標示 cyclesSkipped／truncated／reasons。Package.depth 是最短深度，chain.packageDepth 是該條路徑的深度，不能混用。

Greedy set cover 的前兩個選擇是 `tar@4.4.13` 與 `axios@0.21.0`，分別覆蓋 31、25 條路徑，合計 **56／87＝64.36781609195403%**。what-if 切斷這兩個直接入口後，已列舉範圍有 56 組漏洞不再可達，剩 25 組、31 條路徑。這不表示實際升級可修復，不保證數學全域最優；recommendedVersion 全部留空，沒有捏造 overrides 或升級版本。

81 組漏洞都沒有來源直接給出的數字 CVSS 分數，因此 cvssScore 留 null；其中 **80 組仍有原始 CVSS 向量**，完整保留於 cvssVectors，未擅自把向量文字當數字。37 組沒有唯一可指認的 fixedIn，保留 null；其他值只取自 npm／SEMVER 受影響紀錄的 fixed 事件。多分支版本可能有多個 fixed，原始 affected/ranges 仍保留於快照，沒有任選一個充當保證安全版本。

## 真實資料與來源回執

範例由 npm 真正執行 `--package-lock-only --ignore-scripts --lockfile-version=3 --audit=false` 產生；再以同一份鎖檔轉為 v2，兩者解析所得節點／邊完全一致。沒有安裝或執行歷史套件程式。

OSV 擷取時間 `2026-12-09T06:08:08.663Z`，送出 **84 筆 name/ecosystem/version 查詢**，真正執行 **1 次 querybatch＋82 次官方 vulnerability GET＝83 次請求**。querybatch 的 ID 逐一 GET 全文後才正規化與 aliases 去重。這是資料擷取的 live 行為；隨附預設離線圖的 queriesSent／requestsSent 都為 0，不把擷取時的請求數冒充 runtime 離線外連數。

- 原始回應：`sample-data/osv-raw/000.json` 至 `082.json`。
- 每份來源 URL 與 SHA-256：`sample-data/sources.json`。
- 正規化前的完整 OSV 紀錄與原始 live 回執：`sample-data/osv-snapshot.json`。
- 原始查詢 payload：`sample-data/osv-query-payloads.json`，內容是依序送出的 JSON 字串陣列；payloadSha256 計算方式為 SHA-256(JSON.stringify(這個陣列))。`scripts/collect-evidence.ts` 從真實鎖檔重建相同 payload 並比對 hash，沒有額外對外查詢。
- Runtime Native live import 必須 confirmLiveOsv=true；來源原文、請求 body 與快照保存在本機 `data/scans/<隨機識別>.json`，不納入 Git。只送公開套件識別資料，不送專案名稱、原始碼或本機絕對路徑。

| 檔案／內容 | SHA-256 |
|---|---|
| Native `.rl` | `294472e7d995d2144c05b4528aefc31a38118b85089fc9d81a64c57f7b1b16ae` |
| npm v3 鎖檔 | `6fe8dbfdf8b559c506a25dfba1c1bbfa81ea2968186326ef7a3d1edbc0b27a6b` |
| npm v2 鎖檔 | `c46a1e3683eb871caee4a67b2f8c6deb366fbee52fa71202857793c6c2cb3c12` |
| 原始 OSV 快照 | `e68d7f98981a235107b25268256393aee3a6e2e0e48bfa9638751057687f5abf` |
| 查詢 payload | `2383385fc4105babc043b580aded1aae3898609e7eeb2aafa85842cee324a678` |

## 驗證結果

| 檢查 | 結果與證據 |
|---|---|
| npm run typecheck | PASS，全專案 strict TypeScript |
| npm run lint | PASS，未停用 no-explicit-any；註冊真正 react-hooks plugin |
| npm run build | PASS，產出生產 App、engine、worker、9.5 MB WASM；Zod 第三方 PURE 註解有 Rollup 警告，不影響成功 |
| npm test | PASS，13 個測試，0 失敗、0 skipped |
| npm audit | PASS，根專案目前回報 0，見 [原始輸出](evidence/npm-audit.json)；不代表安全審計保證 |
| 真 CLI v1.6.0 重開 .rl | PASS，84 packages；Cypher 真兩跳遍歷得到 19 筆命中，見 [packages](evidence/cli-packages.json)、[traversal](evidence/cli-traversal.json) |
| Python relate-db 1.6.0 獨立程序 | PASS，同檔唯讀重開得到 84，hash 前後一致，見 [python.json](evidence/python.json) |
| MCP 真 stdio client | PASS，listTools=7，實際呼叫全部七工具，CALL 被拒絕，見 [mcp.json](evidence/mcp.json) |
| Native 唯讀防護 | PASS，四個精確模板以 readOnly=true 執行，.rl hash 前後不變；直接 CREATE 也遭引擎拒絕；CALL／多語句／UNION／註解／大小寫變體拒絕 |
| engine.html WASM OPFS | PASS，真 Relate 1.6.0 worker 寫入 OPFS、重開、執行六項分析；context 真正離線後 reload 仍查得到 84 套件、19 ghost chains |
| OPFS 離線匯入 | PASS，斷網狀態用真實鎖檔重新匯入，84 命中、0 未覆蓋、0 OSV requests，重載後仍可查；快照已存 OPFS |
| engine Cypher 唯讀 | PASS，execute readOnly=true，查前後邏輯圖 hash 相同；此 hash 不是 OPFS 目錄的實體檔案 hash |
| HTTP 核心端點 | PASS，真 POST 呼叫 graph／summary／六分析／package-risk；Origin 偽造 403、非法深度 400、CALL 400 |
| lockfile 邊界 | PASS，v2/v3、巢狀同名版本位置、向上尋找、缺失邊不補造、循環；20 MiB 超限、深度 65、危險鍵、workspace link 拒絕 |
| OSV 邊界 | PASS，未確認時先拒絕、零 fetch；ID-only querybatch 用 GET 取全文測試；payload 精確比對欄位；原始快照 SHA-256 驗證 |
| 正式 App 首頁 | PASS，生產版載入且 0 外連、0 pageerror、0 404，favicon.svg=200；[首頁紀錄](evidence/app.json)、[實際截圖](evidence/app.png) |
| 8787 釋放 | PASS，測試由 finally 關閉自己建立的 HTTP／瀏覽器；最後 Get-NetTCPConnection 無 Listen。沒有停止其他程序 |

原始瀏覽器回應與兩次 OPFS 數據在 [browser.json](evidence/browser.json)，[診斷截圖](evidence/engine.png) 只呈現核心診斷輸出，不是正式 UI 驗收。

六項分析均先從 Relate 查出真實 Project／Package／Vulnerability 與實體關係，再對查回的鄰接圖做有界、cycle-safe 列舉與集合運算；不是回傳預編的 JS 分析答案。Node CLI 另以實際 Cypher 多跳遍歷交叉檢查。`public/demo-graph.json` 只作瀏覽器首次匯入的資料種子，分析時會重新查詢 OPFS Relate。

## 可重現命令

```powershell
npm ci
npm run typecheck
npm run lint
npm run build
npm test
npm run verify:mcp
npm run verify:browser
npx tsx scripts/collect-evidence.ts
```

verify:browser 預設使用已安裝的 Chrome，並自行開關 loopback 8787。若該埠屬於別人，啟動會失敗；不要終止佔用者。CLI 下載到 `.verification/relate.exe`，來源為 [Relate 官方 v1.6.0 release](https://github.com/relatedb/relate/releases/tag/v1.6.0)，SHA-256 與官方 SHA256SUMS 一致：`1c0d660395a977741d90779481a255c396a6bff8f0288136a1b9637e5bf41d19`；[完整校驗表](evidence/relate-cli-sha256.txt)。此次未獨立驗證發行簽章。

```powershell
& '.verification/relate.exe' --database 'data/cveblast-demo.rl' --read-only --mode envelope 'MATCH (p:Package) RETURN count(p) AS packages'
& '.verification/relate.exe' --database 'data/cveblast-demo.rl' --read-only --mode envelope 'MATCH (a:Package)-[:DEPENDS_ON]->(b:Package)-[:AFFECTED_BY]->(v:Vulnerability) RETURN count(v) AS vulnerable_two_hop_edges'
python -m venv '.verification/python'
& '.verification/python/Scripts/python.exe' -m pip install 'relate-db==1.6.0'
& '.verification/python/Scripts/python.exe' 'scripts/verify-python.py'
Get-FileHash 'data/cveblast-demo.rl' -Algorithm SHA256
Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue
```

若要重新向 OSV 擷取，明確執行 `npm run demo:fetch`；這會更新範例來源，不是離線檢查。`npm run demo:build` 刻意拒絕覆寫已存在 `.rl`，請先自行備份並移開自己要重建的目標，再建立。沒有授權不要刪除別人的資料。若只想查隨附範例，不需要重建或外連。

## 已修正的失敗與未測邊界

- 初次 npm audit 發現 Zod `<4.6.6` 的 GHSA-mrhx-c7xc-m3w5。已從 [官方 advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) 與 npm registry 確認首個修補版 4.6.6、可用 4.6.7；升到 4.6.7 並適配 z.record 的雙參數，重跑全部檢查。[原始 advisory](evidence/zod-advisory.json) 保留在 repo。
- 初次正式頁檢查真的抓到 fonts.googleapis.com 請求，已由 UI 工作者移除外部字型，重跑生產頁實測才判定零外連。開發模式的 HMR 斷網 WebSocket 錯誤沒有被忽略；改以實際生產 build 做離線驗證。
- Python 綁定與 Node API 不相同；早期 connect/query 嘗試失敗後，最終以真實 relate.connect、execute、cursor.data 完成驗證，沒有把失敗輸出當 PASS。
- **正式 UI 完整操作驗收未完成**。1280×720 首頁截圖可見圖譜縮到 25%、多漏洞節點令垂直延伸與文字偏小；已交由原 UI 工作者處理，不由核心改 UI。不把 engine PASS、首頁網路 PASS 當成視覺或互動 PASS。
- 正式 App 使用 Native HTTP；沒有宣稱正式 App 已提供 OPFS 切換。瀏覽器端 live_osv 明確拒絕，目前只有 Native live。AI advisor、供應商、Demo Preset 均未實作，不假稱支援。
- 沒有測 Firefox／Safari、1,500+ 節點的互動效能、硬體斷電、磁碟滿、跨分頁並發匯入或遠端公開服務。HTTP 現在是單一目前圖的本機工作階段；不是多租戶服務。
- 沒有測 WASM／OPFS 與 Native `.rl` 格式互通；Node、CLI、Python 互通證據只適用 Native。
- OSV 快照僅代表擷取時間與精確 name@version，沒有保證之後仍完整。沒有進行漏洞利用驗證、實際升級／新鎖檔重掃、歷史套件程式執行或根專案以外的安全審計。
- live API 目前設每次 30 秒、整體 120 秒 deadline、單回應 30 MiB、全部原始回應 64 MiB、最多 1,020 requests；超限會失敗，不能拿不完整資料宣稱完整掃描。HTTP body 41 MiB、lockfile 20 MiB、節點 2,000、依賴邊 20,000，都是服務端上限。
- 這次指定全專案檢查是在含 UI 未提交改動的工作樹上執行；核心提交刻意不納入 UI 檔案。完整可 checkout 的產品狀態仍需 UI 工作者接續提交自己的檔案，不能聲稱只有核心 SHA 已包含完整正式工作台。

## Modern Web Guidance

使用 brainstorming、writing-plans、Code、security-audit 做範圍、計畫與信任邊界檢查；依任務直接實作，沒有另派子工作者。

- **security**：依「CORS is a permission grant, not a defense」在服務端直接檢查 Host／Origin／Sec-Fetch-Site，不能只靠 CORS。產品只載入同來源資產；以同來源 CORP 與 same-origin-allow-popups 保護資源及 opener。這個版本的 Relate WASM 未依賴 SharedArrayBuffer，因此沒有強加 COEP／跨來源隔離。生產版限制 script-src 並允許 wasm-unsafe-eval，以實際瀏覽器確認 WASM 正常。
