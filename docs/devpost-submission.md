# CVEBlast: Devpost submission draft

> Drafting notes (Traditional Chinese, delete before pasting):
> - 評審名單只有代號（jexp / Oskar / William / Yaru / ABK / Jennifer / Stephen / Kate）。除了 jexp 是 Relate 官方 ideas repo 的作者，其他人的背景我沒有查證，所以下面不點名，只照評分標準和「Neo4j 圖資料庫的人會想看什麼」寫：多跳關係、可以自己打開的 `.rl`、能直接貼上執行的 Cypher、誠實邊界。
> - 數字全部來自 docs/verification.md 與我 2026-12-09 用 Relate CLI 唯讀重查 `data/cveblast-demo.rl` 的結果。
> - 專案網址已填入 `https://github.com/ShangYi7/cveblast`；展示影片以 [YouTube](https://youtu.be/_zqbTf9EAGg) 為主要觀看連結，[GitHub Release](https://github.com/ShangYi7/cveblast/releases/tag/v1.0.0-hackathon) 保留 MP4 離線備份與英文字幕。

## Project name

CVEBlast

## Tagline (under 200 characters)

Your package-lock.json as a single-file Relate graph: trace transitive CVE chains, find the direct dependency that cuts the most paths, and let your coding agent ask over MCP.

## Built with

`relate` · `relate-wasm` · `opfs` · `cypher` · `mcp` · `typescript` · `node.js` · `react` · `vite` · `zod` · `osv.dev` · `python`

---

## Project Story

### Inspiration

Every JavaScript developer has run `npm audit`, read twenty lines of advisories, and closed the terminal. The list is flat. It says `qs@6.7.0` is vulnerable but not that `express` pulled it in two levels down, and it doesn't tell you which single upgrade would clear the most findings.

That missing information is about relationships: who depends on whom, and which paths lead to a known advisory. Your lockfile is already a graph. We wanted to store it as one and ask graph questions about it, and Relate's single-file mode meant the result could be a file you commit or hand to a teammate instead of a server someone has to run.

### What it does

You give CVEBlast a real `package-lock.json` (v2 or v3). It builds a Relate graph of every install location, every lockfile dependency edge, and every match against real OSV.dev advisories. Then it answers:

- **Where are the ghost chains?** Paths like `Project → express → send@0.17.1 → advisory` where the vulnerable package is not something you declared. The bundled sample has 87 reachable vulnerable paths; 19 of them start below the first layer and reach 13 distinct advisories.
- **What should I fix first?** A greedy set cover over direct dependencies. In the sample, `tar@4.4.13` and `axios@0.21.0` together cover 56 of 87 paths (64.37%).
- **What happens if I cut those?** Click Simulate Top 2 and the cut chains turn from red to dashed green while the 31 remaining paths stay red.
- Plus bottleneck packages, a severity-by-depth matrix, per-package risk, and a whitelisted read-only Cypher panel.

The same graph is available to coding agents through a local MCP server with seven read-only tools.

The workbench lays the graph out left to right: root, direct dependencies, deeper layers, then advisories. Safe dependencies fade into faint hairlines so the vulnerable paths are what you see first.

### How we built it

The repo ships `data/cveblast-demo.rl`, a 319 KB Relate 1.6.0 single-file store built from a lockfile that npm generated with `--package-lock-only --ignore-scripts`. Nothing in it was ever installed or run.

What connects to what:

| | |
|---|---|
| `(:Project)-[:DIRECT_DEP]->(:Package)` | 5 |
| `(:Package)-[:DEPENDS_ON]->(:Package)` | 123 |
| `(:Package)-[:AFFECTED_BY]->(:Vulnerability)` | 81 |

84 `Package` nodes (one per install location, so duplicate versions in different folders stay separate), 81 `Vulnerability` nodes (82 raw OSV records, deduplicated by aliases), one `Project`, one `ImportMeta`.

You don't need our app to check this. With the Relate CLI:

```cypher
MATCH path = (:Project)-[:DIRECT_DEP]->(:Package)
             -[:DEPENDS_ON*1..5]->(p:Package)
             -[:AFFECTED_BY]->(v:Vulnerability)
RETURN count(path) AS ghost_paths, count(DISTINCT v) AS ghost_vulns
// 19, 13
```

The pieces:

- **Native backend** (Node + `@relate/relate`) serves the workbench on 127.0.0.1:8787. Imports write a fresh temporary `.rl` and swap it in only on success. Cypher runs read-only, and the server compares the file's SHA-256 before and after every query.
- **Browser diagnostic** (`@relate/relate-wasm` in a worker, stored in OPFS). After the first load it reopens the graph, runs all six analyses, and re-imports a lockfile with the network off. It's a separate store, verified on its own.
- **MCP server** (stdio, TypeScript SDK): `get_supply_chain_summary`, `find_ghost_cve_chains`, `compute_minimal_fix_set`, `find_bottleneck_packages`, `simulate_package_fix`, `explain_package_risk`, `run_readonly_cypher`. Verified with a real MCP client calling all seven.
- **OSV import** in two modes: an offline snapshot with 0 outbound requests, or opt-in live queries that send only name, ecosystem and version and print a receipt with the payload hash.

We checked the committed file from four independent processes: the app, the Relate CLI, Python `relate-db`, and the MCP client. All read 84 packages, and the file hash did not change.

The code was written with AI coding agents (OpenAI Codex, Google Antigravity, Anthropic Claude) directed and reviewed by one developer.

### Challenges we ran into

- **Package identity.** `name@version` is not unique in a real lockfile; npm can install the same version in two folders with different parents. We key packages by install path, which keeps every dependency edge exact.
- **Honest numbers from OSV.** None of the 81 advisories in our sample carries a single numeric CVSS score; most carry vector strings. Rather than compute one, we store `null` and keep the vectors. 37 advisories have no single clear fixed version, and those stay `null` as well.
- **Paths, not just nodes.** Counting reachable vulnerable paths needs bounded enumeration that survives cycles. We set depth, path and expansion limits and report when a result is truncated (the sample isn't).
- **Our own audit.** Our first `npm audit` flagged Zod below 4.6.6 (GHSA-mrhx-c7xc-m3w5). We upgraded to 4.6.7 and reran everything. The root project now reports 0.

### Accomplishments that we're proud of

- A judge can verify the core claim with one CLI command against a committed file, without starting our app.
- The whole demo works offline with no API key.
- The UI stays readable: a layered left-to-right layout with no hairball, and a cut animation that shows the 64.37% instead of just stating it.
- We wrote down what the tool doesn't prove, and the UI shows the same caveats.

### What we learned

- Single-file mode changes what a scan result is. It becomes something you can commit next to the lockfile, diff by hash, and open with three different clients.
- Variable-length `DEPENDS_ON*` traversal expresses "how did this get here?" directly. The equivalent over a flat audit report is a pile of joins.
- Being exact about what you don't know (`null` scores, "no record" instead of "safe") takes more design work than filling in a plausible value. It's also what makes the output trustworthy enough to act on.

### What's next for CVEBlast

- Rescan after a simulated upgrade by regenerating the lockfile, so a recommended version is backed by evidence before we suggest it.
- Diff two `.rl` snapshots (before and after a dependency bump) as a graph.
- pnpm and Yarn lockfiles.
- The AI Advisor: today it only previews and copies a sanitized payload with zero external calls. Next is a real provider with bring-your-own-key, following the same preview, confirm, execute flow.

---

## What we claim, and what we don't

- Greedy set cover, 56/87 paths (64.37%). Not proven globally optimal.
- Simulate cuts paths in the graph. It doesn't prove a real upgrade fixes the advisory or breaks nothing.
- `cvssScore` and `fixedIn` stay `null` where OSV gives no single value.
- Offline results reflect the 2026-12-09 snapshot. "No record" means unknown.
- The OPFS diagnostic store and the Native `.rl` are separate instances, verified separately.
- AI Advisor makes no external calls yet and needs no key.

## Links

- GitHub: `https://github.com/ShangYi7/cveblast`
- Video: [YouTube](https://youtu.be/_zqbTf9EAGg)（離線備份：[Download MP4](https://github.com/ShangYi7/cveblast/releases/download/v1.0.0-hackathon/cveblast-demo.mp4)）
- Release and English subtitles: [Hackathon demo](https://github.com/ShangYi7/cveblast/releases/tag/v1.0.0-hackathon)

---

## 提交檢查清單（截止 2026-12-11 18:00 PST＝台灣 12/12 週六上午 10:00）

**Repo**
- [ ] 提交前確認 `https://github.com/ShangYi7/cveblast` 已公開，README 與 Devpost 的專案網址一致
- [ ] GitHub Topics：`relate`（必填）、`relate-neo4j-hackathon`
- [ ] LICENSE（MIT）在根目錄 ✅ 已有
- [ ] `data/cveblast-demo.rl` 已 commit，SHA-256 與 README 一致（`294472e7…1b16ae`）
- [ ] 沒有 commit 任何 API key（目前功能本來就不需要 key）
- [ ] README 換成 README.draft.md 的英文版，五個官方區塊都在：`# CVEBlast` + pitch、Use case、How it uses Relate、Setup and run、Where the data lives
- [ ] 三張圖放進 `docs/assets/`：`cveblast-devpost-cover.png`、`cveblast-topology-atlas.png`（已有）、`cveblast-architecture.png`
- [ ] 照 README 的 Setup 在乾淨資料夾重跑一次 `npm ci && npm run build && npm start` → 開 8787

**影片**
- [ ] 95–110 秒（上限 2 分鐘），確認 Devpost 接受目前的 YouTube 影片網址
- [x] GitHub Release 的 MP4 與英文 SRT 可匿名下載，HTTP 200，下載內容 SHA-256 與來源一致
- [ ] 畫面內出現：`.rl` 檔、CLI 查詢、MCP 呼叫、離線 0 Outbound 標示
- [ ] 背景音樂與素材有授權
- [x] 正式 YouTube、MP4 與 Release 網址已填入 README 與本份 Devpost 草稿

**Devpost 表單**
- [ ] Tagline、Project Story 七段、Built with 標籤
- [ ] What connects to what 表格有放進 How we built it
- [ ] AI 工具揭露（Codex / Antigravity / Claude）與第三方（OSV.dev、Relate 1.6.0、MCP SDK）
- [ ] 註明是 2026-11-11 之後的新專案（首次 commit 2026-12-09），使用的開源套件已列出
- [ ] 截圖上傳（可用 docs/evidence/ui-1280-*.png、ui-1440-*.png）
- [ ] Relate logo 若有使用，未改動且符合 Neo4j brand guidelines
- [ ] 送出後到 Devpost 預覽頁再檢查一次連結
