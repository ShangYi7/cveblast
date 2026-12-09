# CVEBlast Demo 影片腳本（目標 100 秒，上限 110 秒）

- 旁白：英文，約 220 字，語速每秒約 2.2 字。
- 畫面：1440×900 或 1920×1080 錄製，瀏覽器縮放 100%，深色終端機字級放大到 18pt 以上。
- 所有數字都要和畫面一致：84 packages、128 dependency edges、81 advisories、19 ghost chains（13 個漏洞）、56/87（64.37%）。
- 錄影前準備：
  1. `npm ci && npm run build && npm start`，瀏覽器開 `http://127.0.0.1:8787/`。
  2. 另一個終端機切到 repo 根目錄，先打好 CLI 與 MCP 指令（見第 6 段），不要錄到打錯字。
  3. 準備一份自己的 `package-lock.json` 給匯入畫面用（或直接用 `sample-data/real-lockfile-sample.json`）。
  4. 確認畫面上沒有個人路徑、Email、其他分頁。

---

## 1. 痛點（0:00–0:15）

**畫面**：終端機跑 `npm audit`（對 `sample-data/npm-project`），一長串文字往上捲。0:08 切到 CVEBlast 工作台，圖譜從左往右淡入。

**字幕卡**：`npm audit` → flat list ／ CVEBlast → graph

**旁白**：
> npm audit gives you a flat wall of text. Twenty advisories, no idea where they came from. CVEBlast drops your real package-lock.json into a single-file Relate graph, so you can see the paths.

## 2. 零毛線球分層拓樸（0:15–0:28）

**畫面**：整張圖靜止 2 秒，再慢慢平移：左邊 ROOT → L1 DIRECT → L2/L3 → 右邊 CVE 欄。滑鼠停在上方統計列，讓 84 / 128 / 81 入鏡。

**旁白**：
> This is the real sample: 84 packages, 128 dependency edges, 81 OSV advisories. Root on the left, direct dependencies, deeper layers, advisories on the right. Safe packages fade back.

## 3. Ghost Chains 焦點高亮（0:28–0:42）

**畫面**：點開 Ghost Chains 分頁，清單顯示 19 條。點 `express → send@0.17.1` 那一條，其他邊瞬間壓暗，只剩這條紅鏈發亮。

**旁白**：
> Open Ghost Chains. 19 paths reach a vulnerability through packages you never declared. Click one, and everything else dims. Express pulls in send, and send carries the advisory.

## 4. Minimal Fix：Simulate Top 2（0:42–0:58）

**畫面**：切到 Minimal Fix 分頁，清單第一、二名是 `tar@4.4.13`（31）與 `axios@0.21.0`（25）。按 **Simulate Top 2**，紅鏈轉成松綠虛線。橫幅顯示 `56/87 paths (64.37%)`，停 2 秒讓觀眾讀到。再把鏡頭帶到旁邊的免責說明一下。

**字幕卡**：Greedy set cover · simulated path cut

**旁白**：
> Which upgrade first? Minimal Fix runs a greedy set cover. Simulate Top 2: tar and axios. The red chains turn to dashed green. 56 of 87 paths cut, 64 percent. That's a simulated cut, and we never invent an upgrade version.

## 5. Lockfile Import（0:58–1:12）

**畫面**：按 **Import package-lock.json**，對話框兩個選項並排。先停在 Offline Snapshot（0 Outbound Requests），再移到 Live OSV.dev，勾選確認框（不一定要真的送出）。若時間夠，送出 Offline 匯入，帶到「Provenance Receipt」。

**旁白**：
> Bring your own lockfile. Offline Snapshot makes zero outbound requests. Live OSV is opt-in and sends only name, ecosystem and version, with a receipt.

## 6. 終端機：Relate CLI ＋ 真 MCP client（1:12–1:35）

**畫面**：切到終端機，依序執行（PowerShell 版本）：

```powershell
relate telemetry off
& '.verification/relate.exe' --database 'data/cveblast-demo.rl' --read-only --mode table 'MATCH path = (:Project)-[:DIRECT_DEP]->(:Package)-[:DEPENDS_ON*1..5]->(p:Package)-[:AFFECTED_BY]->(v:Vulnerability) RETURN count(path) AS ghost_paths, count(DISTINCT v) AS ghost_vulns'
npm run verify:mcp
```

CLI 結果要停在 `19 | 13`。`verify:mcp` 輸出捲到「7 tools」與逐一呼叫的段落。可用後製放大這兩處。

**字幕卡**：`data/cveblast-demo.rl` · read-only · 7 MCP tools

**旁白**：
> The graph is just a file. With tracking off, the Relate CLI opens it read-only. The ghost chain query returns 19 paths, the same number the UI showed. Then a real MCP client lists seven tools and calls them, so your coding agent can check a package before it touches your dependencies.

## 7. 片尾（1:35–1:45）

**畫面**：回到工作台全圖（模擬後的綠虛線狀態），疊上 Logo 文字「CVEBlast」與 `https://github.com/ShangYi7/cveblast`。右下角小字：Built on Relate by Neo4j · MIT。

**旁白**：
> No API key, no server, one file you can commit. CVEBlast. Links below.

---

## 旁白全文（照順序念，約 220 字）

npm audit gives you a flat wall of text. Twenty advisories, no idea where they came from. CVEBlast drops your real package-lock.json into a single-file Relate graph, so you can see the paths.

This is the real sample: 84 packages, 128 dependency edges, 81 OSV advisories. Root on the left, direct dependencies, deeper layers, advisories on the right. Safe packages fade back.

Open Ghost Chains. 19 paths reach a vulnerability through packages you never declared. Click one, and everything else dims. Express pulls in send, and send carries the advisory.

Which upgrade first? Minimal Fix runs a greedy set cover. Simulate Top 2: tar and axios. The red chains turn to dashed green. 56 of 87 paths cut, 64 percent. That's a simulated cut, and we never invent an upgrade version.

Bring your own lockfile. Offline Snapshot makes zero outbound requests. Live OSV is opt-in and sends only name, ecosystem and version, with a receipt.

The graph is just a file. With tracking off, the Relate CLI opens it read-only. The ghost chain query returns 19 paths, the same number the UI showed. Then a real MCP client lists seven tools and calls them, so your coding agent can check a package before it touches your dependencies.

No API key, no server, one file you can commit. CVEBlast. Links below.

---

## 錄影注意

- 「Twenty advisories」是 `npm audit` 畫面的形容。錄之前先實跑 `sample-data/npm-project` 的 `npm audit` 看實際筆數；若差很多，改成實際數字或改說「a long list of advisories」。
- 第 3 段那條 express → send 的鏈要先在 UI 確認存在並記下點擊位置（CLI 已查到 `express … send@0.17.1 → GHSA-m6fv-jmcg-4jfg`）。
- 第 4 段一定要讓「simulated」字樣或免責文字入鏡，對應 README 的 What we claim。
- 不要念「fixes 64% of vulnerabilities」。正確說法是切斷 56/87 條**路徑**。
- 不展示 AI Advisor 的供應商（本來就沒有）；如果要帶到，只拍「Planned」標題與 Payload Preview。
