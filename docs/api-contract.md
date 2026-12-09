# API 合約

唯一型別來源：`shared/contracts.ts`。前端只匯入型別，不另建平行定義。`src/services/graphClient.ts` 提供 `request(operation, input, signal)`；相同介面將由 `src/services/browserGraphClient.ts` 提供 OPFS 實作。

入口 `http://127.0.0.1:8787`，全部 API 使用 `POST /api/{operation}`，JSON 回應直接為合約中的 response，不多包一層。錯誤是 `{error:{code,message}}`，message 為技術診斷，UI 依 code 做 i18n。內含 lockfile 上限 20 MiB；body 另限 41 MiB，以容納鎖檔文字 JSON 編碼後的跳脫字元，只允許同來源瀏覽器請求及無 Origin 的本機 CLI。

| operation | input | response |
|---|---|---|
| graph | `{}` | SupplyChainGraph |
| summary | `{}` | SupplyChainSummary |
| ghost-chains | `{minDepth?:number,severity?:Severity}` | `{chains,report}` |
| minimal-fix-set | `{maxFixes?:number}` | MinimalFixResult |
| bottlenecks | `{limit?:number}` | `{packages,report}` |
| severity-matrix | `{}` | `{cells}` |
| simulate-fix | `{packageIds:string[]}` | SimulationResult |
| cypher | `{query:string}` | CypherQueryResult |
| package-risk | `{packageName:string}` | PackageRisk |
| import | `{lockfileText,mode,confirmLiveOsv?}` | SupplyChainGraph |

安裝位置不同即為不同 Package id；`depth:null` 表示根專案無法到達，不能填假深度。漏洞沒有已知數值分數時 `cvssScore:null`，向量保留 `cvssVectors`；無已知等級為 UNKNOWN，矩陣包含 UNKNOWN。`fixedIn` 只供該命中套件參考，不代表頂層升級目標；邊的 fixedIn 更精確對應受影響的 package。

minimal-fix-set 是 greedy set cover，不保證全域最優；建議切斷直接依賴路徑，`recommendedVersion:null` 代表沒有重掃證據支持版本建議。simulate-fix 只是切斷路徑的情境，不能宣稱已修復，不能產生無證據的 overrides。report 提供深度／路徑／展開上限及截斷；截斷時覆蓋率僅指已列舉範圍。Cypher 只接受 `READONLY_QUERIES` 精確模板，不允許任意編輯後查詢；每次 Native 執行使用 readOnly=true 並驗證 .rl SHA-256 前後不變。

offline_snapshot 預設零外連，未覆蓋的 name@version 不代表安全；請顯示 snapshotCoverage。live_osv 必須 confirmLiveOsv=true，僅送 name/ecosystem/version。receipt 含 payload hash、請求數、時間、來源及快照 hash。AI advisor 尚未實作，UI 不得顯示已支援供應商。

## 補充邊界

`src/services/graphClient.ts` 是 Native HTTP client；`createBrowserGraphClient()`（`src/services/browserGraphClient.ts`）是獨立 OPFS client，支援相同 request 介面與 close。瀏覽器 live_osv 會拒絕為 LIVE_OSV_NATIVE_REQUIRED。`engine.html` 專門驗證 OPFS，正式 App 是否切換儲存後端由 UI 決定，不能從診斷入口通過推論正式 App 有 OPFS 切換功能。

Native Cypher hash 是 .rl 實體檔 SHA-256；OPFS Cypher hash 是查回邏輯圖序列化的 SHA-256，不是聲稱瀏覽器目錄等同 .rl。OPFS 另外以 execute 的 readOnly=true 拒絕寫入。瀏覽器首次取得 demo 與原始快照後，把快照存於同一 OPFS store 的 OfflineSnapshot 節點；離線匯入不再 fetch 快照。

安全上限為 2,000 個安裝節點、20,000 條依賴宣告邊、JSON 深度 64、500,000 個 JSON 項目；workspace link 目前明確拒絕。Native import 先寫新的暫存 .rl，成功才切換；OPFS import 在單一 transaction 內替換圖，失敗 rollback。HTTP/MCP 是單一工作階段的目前圖，不提供多租戶／遠端公開服務。

矩陣 count 為「安裝套件與漏洞的命中對」數量；同漏洞在不同位置可以佔多格。ghost chain 的 packageDepth 是該路徑深度，Package.depth 為 BFS 最短深度；同一個位置可以透過較長路徑出現於 ghost chains。模擬的 neutralizedCveIds／remainingCveIds 只指根專案可達且已列舉的路徑；名稱雖保留 CveIds，內容使用去重後 OSV 主 ID，可能為 GHSA。只有所有已列舉入口都被切斷時，才列入 neutralizedCveIds；部分路徑切斷不能說漏洞消失。
