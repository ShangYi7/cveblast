import { readFile, mkdir, writeFile } from "node:fs/promises";
import { loadGraph } from "../server/graph";
import {
  summary,
  enumerateChains,
  minimalFixSet,
  simulateFix,
  severityMatrix,
} from "../shared/analysis";
import { sha256 } from "../server/osv";
import { packageKey, type Snapshot } from "../shared/snapshot";
import { parseLockfile } from "../shared/parser";
const graph = loadGraph();
const snapshot = JSON.parse(
  await readFile("sample-data/osv-snapshot.json", "utf8"),
) as Snapshot;
const parsed = parseLockfile(
  await readFile("sample-data/real-lockfile-sample.json", "utf8"),
);
const unique = [
  ...new Map(
    parsed.packages.map((pkg) => [packageKey(pkg.name, pkg.version), pkg]),
  ).values(),
];
const payloads: string[] = [];
for (let index = 0; index < unique.length; index += 100)
  payloads.push(
    JSON.stringify({
      queries: unique.slice(index, index + 100).map((pkg) => ({
        package: { name: pkg.name, ecosystem: "npm" },
        version: pkg.version,
      })),
    }),
  );
if (sha256(JSON.stringify(payloads)) !== snapshot.receipt.payloadSha256)
  throw new Error("PAYLOAD_HASH_MISMATCH");
await writeFile(
  "sample-data/osv-query-payloads.json",
  JSON.stringify(payloads, null, 2),
);
const fixes = minimalFixSet(graph, 2);
const chains = enumerateChains(graph);
const { receipt, ...counts } = summary(graph);
const evidence = {
  verifiedAt: new Date().toISOString(),
  counts,
  affectedEdges: graph.edges.filter((edge) => edge.kind === "AFFECTED_BY")
    .length,
  allChains: chains.chains.length,
  maxPackageDepth: Math.max(...graph.packages.map((pkg) => pkg.depth ?? 0)),
  maxGhostPathDepth: Math.max(
    ...chains.chains
      .filter((chain) => chain.packageDepth >= 2)
      .map((chain) => chain.packageDepth),
  ),
  unresolved: graph.unresolved,
  snapshotCoverage: graph.snapshotCoverage,
  missingCvssScore: graph.vulnerabilities.filter((v) => v.cvssScore === null)
    .length,
  withCvssVector: graph.vulnerabilities.filter((v) => v.cvssVectors.length > 0)
    .length,
  missingFixedIn: graph.vulnerabilities.filter((v) => v.fixedIn === null)
    .length,
  fixes,
  simulation: simulateFix(
    graph,
    fixes.candidates.map((candidate) => candidate.packageId),
  ),
  matrix: severityMatrix(graph),
  hashes: {
    database: sha256(await readFile("data/cveblast-demo.rl")),
    lockfile: sha256(await readFile("sample-data/real-lockfile-sample.json")),
    lockfileV2: sha256(
      await readFile("sample-data/real-lockfile-v2-sample.json"),
    ),
    snapshot: sha256(await readFile("sample-data/osv-snapshot.json")),
    payload: receipt.payloadSha256,
  },
  originalLiveReceipt: snapshot.receipt,
};
await mkdir("docs/evidence", { recursive: true });
await writeFile("docs/evidence/core.json", JSON.stringify(evidence, null, 2));
console.log(
  JSON.stringify(
    {
      ...counts,
      receipt: undefined,
      report: undefined,
      hashes: evidence.hashes,
      maxGhostPathDepth: evidence.maxGhostPathDepth,
      affectedEdges: evidence.affectedEdges,
      missingCvssScore: evidence.missingCvssScore,
      missingFixedIn: evidence.missingFixedIn,
    },
    null,
    2,
  ),
);
