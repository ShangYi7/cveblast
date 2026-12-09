import { z } from "zod";
import type {
  QueryReceipt,
  SupplyChainGraph,
  VulnerabilityNode,
  Severity,
} from "./contracts";
import { parseLockfile } from "./parser";
export const osvSchema = z
  .object({
    id: z.string(),
    aliases: z.array(z.string()).optional(),
    summary: z.string().optional(),
    published: z.string().optional(),
    severity: z
      .array(z.object({ type: z.string(), score: z.string() }))
      .optional(),
    database_specific: z
      .object({ severity: z.string().optional() })
      .passthrough()
      .optional(),
    affected: z
      .array(
        z.object({
          package: z
            .object({ name: z.string(), ecosystem: z.string().optional() })
            .optional(),
          ranges: z
            .array(
              z.object({
                type: z.string(),
                events: z.array(
                  z.object({
                    introduced: z.string().optional(),
                    fixed: z.string().optional(),
                  }),
                ),
              }),
            )
            .optional(),
        }),
      )
      .optional(),
  })
  .passthrough();
export type OsvRecord = z.infer<typeof osvSchema>;
export interface Snapshot {
  records: OsvRecord[];
  matches: Record<string, string[]>;
  receipt: QueryReceipt;
}
export const packageKey = (name: string, version: string) =>
  `${name}@${version}`;
/** 只接受來源明示的等級與數值；CVSS 向量不是數值分數，不猜分數。 */
function severityOf(record: OsvRecord): Severity {
  const value = record.database_specific?.severity?.toUpperCase();
  return value === "MODERATE"
    ? "MEDIUM"
    : ["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(value ?? "")
      ? (value as Severity)
      : "UNKNOWN";
}
export function createGraph(
  lockfileText: string,
  snapshot: Snapshot,
): SupplyChainGraph {
  const parsed = parseLockfile(lockfileText);
  const records = snapshot.records.map((record) => osvSchema.parse(record));
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let root = id;
    while (parent.has(root) && parent.get(root) !== root)
      root = parent.get(root)!;
    return root;
  };
  for (const record of records) {
    parent.set(record.id, parent.get(record.id) ?? record.id);
    for (const alias of record.aliases ?? []) {
      const root = find(record.id);
      const other = find(alias);
      if (root !== other) parent.set(other, root);
    }
  }
  const groups = new Map<string, OsvRecord[]>();
  for (const record of records) {
    const key = find(record.id);
    const list = groups.get(key) ?? [];
    list.push(record);
    groups.set(key, list);
  }
  const vulnerabilities = new Map<string, VulnerabilityNode>();
  const canonical = new Map<string, string>();
  for (const group of groups.values()) {
    group.sort((a, b) => a.id.localeCompare(b.id));
    const aliases = [
      ...new Set(
        group.flatMap((record) => [record.id, ...(record.aliases ?? [])]),
      ),
    ].sort();
    const first = group[0];
    const numeric = group
      .flatMap((record) => record.severity ?? [])
      .map((s) => s.score)
      .find((score) => /^(10(\.0)?|[0-9](\.[0-9])?)$/.test(score));
    const severity = group
      .map(severityOf)
      .sort(
        (a, b) =>
          ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"].indexOf(a) -
          ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"].indexOf(b),
      )[0];
    const vuln: VulnerabilityNode = {
      id: first.id,
      aliases,
      cveId: aliases.find((id) => id.startsWith("CVE-")) ?? null,
      ghsaId: aliases.find((id) => id.startsWith("GHSA-")) ?? null,
      severity,
      cvssScore: numeric === undefined ? null : Number(numeric),
      cvssVectors: [
        ...new Set(
          group
            .flatMap((record) => record.severity ?? [])
            .map((s) => s.score)
            .filter((s) => s.startsWith("CVSS:")),
        ),
      ],
      summary: group.find((record) => record.summary)?.summary ?? "",
      fixedIn: null,
      publishedAt: first.published ?? null,
      sourceUrl: `https://osv.dev/vulnerability/${encodeURIComponent(first.id)}`,
    };
    vulnerabilities.set(vuln.id, vuln);
    for (const alias of aliases) canonical.set(alias, vuln.id);
  }
  let matched = 0;
  const used = new Set<string>();
  for (const pkg of parsed.packages) {
    const key = packageKey(pkg.name, pkg.version);
    if (Object.hasOwn(snapshot.matches, key)) matched++;
    const dedup = new Set<string>();
    for (const osvId of snapshot.matches[key] ?? []) {
      const id = canonical.get(osvId);
      if (!id) throw new Error("SNAPSHOT_RECORD_MISSING");
      if (dedup.has(id)) continue;
      dedup.add(id);
      used.add(id);
      const related = records.filter(
        (record) => canonical.get(record.id) === id,
      );
      const fixes = [
        ...new Set(
          related
            .flatMap((record) => record.affected ?? [])
            .filter(
              (affected) =>
                affected.package?.name === pkg.name &&
                affected.package.ecosystem === "npm",
            )
            .flatMap((affected) => affected.ranges ?? [])
            .filter((range) => range.type === "SEMVER")
            .flatMap((range) => range.events)
            .flatMap((event) => (event.fixed ? [event.fixed] : [])),
        ),
      ];
      const fixedIn = fixes.length === 1 ? fixes[0] : null;
      parsed.edges.push({
        id: `edge:${parsed.edges.length}`,
        sourceId: pkg.id,
        targetId: id,
        kind: "AFFECTED_BY",
        fixedIn,
      });
    }
    pkg.isVulnerable = dedup.size > 0;
    pkg.directCveCount = dedup.size;
    const severity = [...dedup]
      .map((id) => vulnerabilities.get(id)!.severity)
      .sort(
        (a, b) =>
          ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"].indexOf(a) -
          ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"].indexOf(b),
      )[0];
    pkg.maxSeverity = severity ?? null;
  }
  const adjacency = new Map<string, string[]>();
  const affected = new Map<string, string[]>();
  for (const edge of parsed.edges) {
    const map = edge.kind === "AFFECTED_BY" ? affected : adjacency;
    const list = map.get(edge.sourceId) ?? [];
    list.push(edge.targetId);
    map.set(edge.sourceId, list);
  }
  // NOTE: 以可達漏洞集合計數，不將同一漏洞的多條路徑重複算成不同漏洞。
  for (const pkg of parsed.packages) {
    const seen = new Set([pkg.id]);
    const queue = [...(adjacency.get(pkg.id) ?? [])];
    const transitive = new Set<string>();
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const id = queue[cursor];
      if (seen.has(id)) continue;
      seen.add(id);
      for (const vuln of affected.get(id) ?? []) transitive.add(vuln);
      queue.push(...(adjacency.get(id) ?? []));
    }
    pkg.transitiveCveCount = transitive.size;
    const severities = [
      ...new Set([...transitive, ...(affected.get(pkg.id) ?? [])]),
    ].map((id) => vulnerabilities.get(id)!.severity);
    pkg.maxSeverity =
      severities.sort(
        (a, b) =>
          ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"].indexOf(a) -
          ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"].indexOf(b),
      )[0] ?? null;
  }
  for (const vuln of vulnerabilities.values()) {
    const fixes = new Set(
      parsed.edges
        .filter(
          (edge) => edge.kind === "AFFECTED_BY" && edge.targetId === vuln.id,
        )
        .map((edge) => edge.fixedIn ?? null),
    );
    vuln.fixedIn = fixes.size === 1 ? [...fixes][0] : null;
  }
  return {
    project: {
      id: "project",
      name: parsed.name,
      lockfileVersion: parsed.lockfileVersion,
      totalPackages: parsed.packages.length,
      totalCves: [...used].filter((id) => vulnerabilities.get(id)!.cveId)
        .length,
      scannedAt: snapshot.receipt.fetchedAt,
      osvMode: snapshot.receipt.mode,
      osvQueriesSent: snapshot.receipt.queriesSent,
    },
    packages: parsed.packages,
    vulnerabilities: [...vulnerabilities.values()].filter((v) =>
      used.has(v.id),
    ),
    edges: parsed.edges,
    receipt: snapshot.receipt,
    unresolved: parsed.unresolved,
    snapshotCoverage: { matched, unmatched: parsed.packages.length - matched },
  };
}
