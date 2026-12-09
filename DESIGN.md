# CVEBlast — Design System & Zero-Hairball Topology Spec

> **Aesthetic Direction**: Editorial Security Blueprint / Supply-Chain Topology Atlas  
> **Visual Ground**: Linen paper (`#F6F5F1`) + elevated cream surface (`#FCFBF8`) + deep graphite ink (`#15171A`) + hairline 1px blueprint rules (`#DDD9CF`).  
> **Signal Palette (Data Only, Never Chrome)**:
> - Prussian Blue (`#0F4C81`) — Direct dependencies, safe paths, active selection focus
> - Crimson (`#C2302A`) — Critical & High CVEs, active vulnerability propagation chains
> - Amber (`#B86B11`) — Medium CVEs, Greedy Set Cover minimal fix candidates (`cut_direct_path`)
> - Pine Green (`#1C6B4A`) — Neutralized paths in What-If simulation (dashed `5 4`), verified offline 0-outbound state
> - Neutral Slate (`#5B6B7C`) — Low / `UNKNOWN` severity, quiet background dependency hairlines

## Non-Negotiable Visual & Honesty Principles

1. **Zero-Hairball Strict Left-to-Right Layered DAG**:
   - Columns: `ROOT` → `L1 DIRECT` → `L2` → `L3` → `L4+` → (`UNREACHABLE` when `depth === null` exists) → `REAL CVEs`.
   - Vulnerability-first vertical gravity (vulnerable chains anchored at top of each column; safe nodes grouped below a 24px divider gap).
   - 2-pass Barycenter ordering (right-to-left, then left-to-right) to minimize horizontal cubic Bézier crossings.
   - Automatic `Vulnerable Spine` clustering for large lockfiles (`> 80` packages) with collapsible `+N safe packages` capsules and one-click `All Deps` toggle.
   - Cycle back-edges (`target.columnIndex <= source.columnIndex`) are flagged and hidden by default; revealed as subtle bottom return arcs only when focused.
2. **Four-Tier Edge Alpha Hierarchy**:
   - Overview: Critical/High `0.72`, Medium `0.62`, Low/Unknown `0.48`, Safe background `0.08`.
   - Focused: Active upstream/downstream path `1.00`, all non-focused edges dimmed to `0.025` (`<= 0.03`).
   - Simulated Fix: Cut vulnerability edges transition to Pine Green `#1C6B4A` dashed (`5 4`, alpha `0.68`); remaining uncut vulnerability edges remain crisp Crimson/Amber (`0.95`).
3. **Contract-Honest Data Representation (`shared/contracts.ts`)**:
   - Package identity is installation path (`installPath`), never collapsed solely by `name@version`.
   - `Severity` explicitly models `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, and `UNKNOWN`.
   - `depth: null` renders in an explicit `UNREACHABLE` column/bucket rather than fabricating a fake depth.
   - `MinimalFixResult` clearly labels `greedy-set-cover` (`optimal: false`) and renders `recommendedVersion: null` without inventing upgrade versions.
   - `SimulationResult` clearly states path-cut simulation semantics (`suggestedOverridesJson: null`) and displays backend disclaimers.
   - `Cypher` strictly executes whitelisted `READONLY_QUERIES` templates and surfaces `dbHashBefore` / `dbHashAfter` SHA-256 immutability proof.
   - `QueryReceipt` and `snapshotCoverage` expose exact outbound request counts, payload hashes, and unmatched snapshot caveat.
   - `AI Advisor` honestly displays its unimplemented status (no fake LLM provider toggles) while providing a zero-source-code sanitized JSON payload preview & copy tool.
4. **Typography & Localization**:
   - 2 families only: `Plus Jakarta Sans` (+ `Noto Sans TC`) for UI prose and `JetBrains Mono` for technical identifiers (`pkg@version`, CVE/GHSA, CVSS, Cypher, SHA-256). `tabular-nums` enforced on all numbers.
   - English (`EN`) default with instant Traditional Chinese (`繁中`) toggle preserving user selections and state.
