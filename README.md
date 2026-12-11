# CVEBlast

[繁體中文說明](docs/README.zh-TW.md)

Drop a real `package-lock.json` into a single-file Relate graph, see which transitive packages pull known OSV vulnerabilities into your project, and find the one or two direct dependencies whose removal cuts the most paths.

![CVEBlast cover](docs/assets/cveblast-devpost-cover.png)

- Repository: `https://github.com/ShangYi7/cveblast`
- Demo video (under 2 minutes): [YouTube](https://youtu.be/_zqbTf9EAGg)（離線備份：[Download MP4](https://github.com/ShangYi7/cveblast/releases/download/v1.0.0-hackathon/cveblast-demo.mp4)）
- Demo release and English subtitles: [Hackathon demo](https://github.com/ShangYi7/cveblast/releases/tag/v1.0.0-hackathon)
- License: MIT. Relate itself is Apache-2.0.

## Use case

`npm audit` prints a flat list. It tells you `qs@6.7.0` has an advisory, but not that `express` dragged it in two hops down, or that the same top-level package is behind five other findings. When you have twenty findings and an afternoon, the useful question is which direct dependency to deal with first.

CVEBlast answers that from a graph:

- **Ghost chains.** Every path from your project through a direct dependency and one or more transitive packages to a vulnerability, with hop counts. In the bundled sample, 19 of the 87 reachable vulnerable paths start below the first layer.
- **Minimal fix set.** A greedy set cover over those paths. In the sample, cutting the paths through `tar@4.4.13` and `axios@0.21.0` covers 56 of 87 paths (64.37%).
- **What-if simulation.** Pick direct dependencies and watch which red chains turn into dashed green "cut" lines and which ones stay.
- **Bottlenecks, severity by depth, package risk, read-only Cypher.** For the follow-up questions.
- **MCP server.** The same graph exposed as seven read-only tools, so a coding agent can ask "is this package on a vulnerable path?" before it edits your dependencies.

Everything runs locally with no API key. The bundled graph needs no network at all.

![Topology atlas](docs/assets/cveblast-topology-atlas.png)

## How it uses Relate

**Mode: `single file`** (`data/cveblast-demo.rl`, 319,488 bytes, Relate 1.6.0)

There is also a browser diagnostic page (`/engine.html`) that runs Relate WASM in a web worker and stores its graph in the browser's Origin Private File System (OPFS). After the first load it can reopen the graph, run the six analyses and re-import a lockfile with the network switched off. This OPFS store is a separate instance seeded from the same data. We have not tested whether a Native `.rl` file and the OPFS store are interchangeable, and we don't claim they are.

### Why this mode

- One file is the whole result. A judge can open it with the Relate CLI, Python or our MCP server without running our app, and without starting a database server.
- It fits the job. A dependency scan is a snapshot of one lockfile at one point in time, so a single portable file you can commit, attach to a ticket, or delete is the right unit.
- Import is safe to retry. A Native import writes a new temporary `.rl` and only swaps it in after the whole build succeeds.
- Reads are provably reads. Native Cypher runs with `readOnly=true`, and the server checks that the `.rl` SHA-256 is identical before and after each query.

### What the graph models

Counts below were read back from `data/cveblast-demo.rl` with the Relate CLI.

| Node label | Count | What it is |
|---|---:|---|
| `Project` | 1 | The root project from the lockfile |
| `Package` | 84 | One node per npm install location. Two copies of the same `name@version` in different `node_modules` folders are two nodes. |
| `Vulnerability` | 81 | Real OSV.dev advisories, deduplicated by aliases from 82 raw records |
| `ImportMeta` | 1 | Source name, OSV mode, timestamp |

| Relationship | Count | Meaning |
|---|---:|---|
| `(:Project)-[:DIRECT_DEP]->(:Package)` | 5 | Dependencies the project declares |
| `(:Package)-[:DEPENDS_ON]->(:Package)` | 123 | Lockfile edges between installed packages |
| `(:Package)-[:AFFECTED_BY]->(:Vulnerability)` | 81 | This exact installed version matches an OSV record |

That makes 128 dependency edges in total. Other facts from the sample: the deepest install path is 5, the deepest vulnerable package sits at depth 3, 46 advisories are marked Critical or High by their source, and there are 0 unresolved dependency declarations.

### Two queries we ran against the committed file

Graph inventory:

```cypher
MATCH (n) RETURN labels(n) AS label, count(*) AS n
```

```
["Project"]        1
["Package"]       84
["Vulnerability"] 81
["ImportMeta"]     1
```

Ghost chains (vulnerable packages that are not direct dependencies):

```cypher
MATCH path = (:Project)-[:DIRECT_DEP]->(:Package)
             -[:DEPENDS_ON*1..5]->(p:Package)
             -[:AFFECTED_BY]->(v:Vulnerability)
RETURN count(path) AS ghost_paths, count(DISTINCT v) AS ghost_vulns
```

```
ghost_paths  ghost_vulns
19           13
```

Both were run with `--read-only`; the file's SHA-256 was the same before and after (`294472e7…1b16ae`). The app's six analyses also start from Relate queries over these nodes and relationships, then do bounded, cycle-safe path enumeration on what comes back.

## Setup and run

Requirements: Node.js 22.12 or newer, npm. Chrome is only needed for `npm run verify:browser`.

```bash
npm ci && npm run build && npm start
```

The same command works in Windows cmd, PowerShell 7+, macOS, and Linux. In Windows PowerShell 5.1, run the three commands separately, stopping on errors.

Open <http://127.0.0.1:8787/> for the workbench and <http://127.0.0.1:8787/engine.html> for the OPFS diagnostic. The server binds to loopback only. Stop it with Ctrl+C.

Optional checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run verify:mcp`, `npm run verify:browser`.

### Relate CLI

Download Relate v1.6.0 from the [official release](https://github.com/relatedb/relate/releases/tag/v1.6.0). The CLI collects anonymous usage metrics unless you opt out, so run `relate telemetry off` once:

```bash
relate telemetry off
relate --database data/cveblast-demo.rl --read-only --mode table \
  'MATCH (p:Package) RETURN count(p) AS packages'
```

### Python

```bash
python -m venv .venv
.venv/bin/pip install relate-db==1.6.0      # Windows: .venv\Scripts\pip
.venv/bin/python scripts/verify-python.py
```

The script opens the file read-only, expects 84 packages, and checks the SHA-256 did not change.

### MCP

```bash
npm run mcp
```

Client config (stdio):

```json
{
  "mcpServers": {
    "cveblast": {
      "command": "node",
      "args": ["--import", "tsx", "server/mcp.ts"],
      "cwd": "/absolute/path/to/cveblast"
    }
  }
}
```

Tools, all read-only: `get_supply_chain_summary`, `find_ghost_cve_chains`, `compute_minimal_fix_set`, `find_bottleneck_packages`, `simulate_package_fix`, `explain_package_risk`, `run_readonly_cypher`. There is no tool that writes files, runs shell commands or calls an AI provider. `run_readonly_cypher` accepts only the whitelisted query templates and rejects `CALL`, multiple statements, `UNION` and comments.

### Using your own lockfile

Click **Import package-lock.json** (v2 or v3, up to 20 MiB) and pick a mode:

- **Offline Snapshot** (default). Matches against the bundled OSV snapshot with 0 outbound requests. A package that isn't in the snapshot is shown as "no record", not as safe.
- **Live OSV.dev**. Requires ticking a confirmation box. Sends only `{name, ecosystem: "npm", version}` per package to `api.osv.dev`, then shows a receipt with request count and payload hash. No source code, file paths or project name leave your machine. Live mode currently works in the Native app only; the browser OPFS page refuses it.

![Architecture](docs/assets/cveblast-architecture.png)

## Where the data lives

- `data/cveblast-demo.rl` is the persistent Relate store, committed to the repo. SHA-256 `294472e7d995d2144c05b4528aefc31a38118b85089fc9d81a64c57f7b1b16ae`.
- `sample-data/real-lockfile-sample.json` is the lockfile it was built from. It was generated by npm itself (`--package-lock-only --ignore-scripts --lockfile-version=3 --audit=false`) from a set of old, real package versions. Nothing from it was installed or executed. `real-lockfile-v2-sample.json` is the same tree as lockfile v2 and parses to identical nodes and edges.
- `sample-data/osv-raw/000.json` to `082.json` are the raw OSV responses, with URLs and SHA-256 in `sample-data/sources.json`. The one-time capture on 2026-12-09 asked about 84 packages and made 83 requests in total: 1 `querybatch` plus 82 GETs for the full advisory records. Opening or analysing the bundled graph makes 0 requests.
- `sample-data/osv-query-payloads.json` is the exact payload sent, so you can check it only contains name, ecosystem and version.
- `data/scans/` holds your own live-mode receipts. It is gitignored and stays on your machine.
- In the browser, the OPFS diagnostic keeps its graph and offline snapshot in the origin's private storage.

Full numbers and evidence: [docs/verification.md](docs/verification.md), [docs/api-contract.md](docs/api-contract.md), [docs/evidence/core.json](docs/evidence/core.json).

## AI and third-party tools

**Built with AI coding assistants.** The project was written with OpenAI Codex, Google Antigravity and Anthropic Claude (Claude Code), working as coding agents under one developer's direction and review. The Relate integration is working code in `server/` and `src/services/`, not prompts.

**Relate capabilities used:** Relate 1.6.0 single-file store via `@relate/relate` (Node), `@relate/relate-wasm` with OPFS in a web worker, the Relate CLI, the `relate-db` Python package, read-only execution, and variable-length Cypher traversal.

**Third-party services and libraries:** OSV.dev public API (no key; only used for the optional live mode and the one-time sample capture), Model Context Protocol TypeScript SDK, React, Vite, Zod, TypeScript, Playwright for browser checks.

**AI Advisor: planned, not implemented.** The AI Advisor tab makes zero external calls. It builds a sanitized JSON payload (package names, versions, advisory IDs, the greedy fix candidates; no source code or local paths) that you can preview and copy into an assistant of your choice. There are no provider switches and no API key fields, because there is nothing for a key to unlock yet. Every feature in this README works without any key.

## What we claim, and what we don't

- **The fix set is greedy.** Greedy set cover picks `tar@4.4.13` (31 paths) then `axios@0.21.0` (25 paths) for 56 of 87 paths, 64.37%. Greedy is a good heuristic, not a proof of the global optimum. It also covers only paths we enumerated (depth limit 16, 10,000 paths; the sample used 174 expansions and was not truncated).
- **A simulated cut is not an upgrade.** "Simulate" removes paths through the chosen direct dependencies in the graph. It doesn't prove that upgrading those packages fixes anything or that nothing else breaks. That needs a new lockfile and a rescan. We leave `recommendedVersion` empty and generate no `overrides` because we have no rescan evidence for any target version. A vulnerability is only listed as neutralized when every enumerated path to it is cut.
- **We don't invent scores or fix versions.** None of the 81 OSV records gives a single numeric CVSS score, so `cvssScore` is `null` for all of them; 80 keep their original CVSS vector strings. 37 have no single unambiguous `fixedIn`, and those stay `null` too.
- **Offline means "as of the snapshot".** The snapshot reflects OSV on 2026-12-09 for exact `name@version` pairs. A package with no record is unknown, not clean.
- **Two stores, two checks.** The OPFS diagnostic page and the Native `.rl` file are separate Relate instances, each verified on its own. The main workbench uses the Native HTTP backend.
- **Scope.** This is a local, single-user tool on 127.0.0.1. Server limits: 2,000 install nodes, 20,000 dependency edges, JSON depth 64, 64 nested `node_modules` locations, and 1,000 distinct dependency declarations per package across dependency fields. npm workspace links are rejected. We have not tested Firefox or Safari, or interaction performance above about 1,500 nodes.
