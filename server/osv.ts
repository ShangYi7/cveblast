import { createHash } from "node:crypto";
import { z } from "zod";
import {
  osvSchema,
  packageKey,
  type Snapshot,
  type OsvRecord,
} from "../shared/snapshot";
import type { PackageNode } from "../shared/contracts";
export const sha256 = (text: string | Uint8Array) =>
  createHash("sha256").update(text).digest("hex");
export interface RawSource {
  url: string;
  text: string;
  sha256: string;
  requestBody?: string;
}
/** 外連只在明確同意後進行，固定官方 URL，不允許套件內容決定主機。 */
export async function fetchOsv(
  packages: PackageNode[],
  confirmed: boolean,
): Promise<{ snapshot: Snapshot; raw: RawSource[] }> {
  if (confirmed !== true) throw new Error("LIVE_OSV_CONFIRMATION_REQUIRED");
  const unique = [
    ...new Map(
      packages.map((pkg) => [packageKey(pkg.name, pkg.version), pkg]),
    ).values(),
  ];
  if (unique.length > 2000) throw new Error("TOO_MANY_PACKAGES");
  const deadline = AbortSignal.timeout(120000);
  let totalBytes = 0;
  const raw: RawSource[] = [];
  const matches: Record<string, string[]> = {};
  const records = new Map<string, OsvRecord>();
  const payloads: string[] = [];
  async function request(url: string, body?: string): Promise<unknown> {
    if (raw.length >= 1020) throw new Error("OSV_REQUEST_LIMIT");
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body,
      signal: AbortSignal.any([deadline, AbortSignal.timeout(30000)]),
      redirect: "error",
    });
    if (!response.ok) throw new Error(`OSV_HTTP_${response.status}`);
    if (!response.body) throw new Error("OSV_EMPTY_BODY");
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = response.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        totalBytes += value.byteLength;
        if (size > 30 * 1024 * 1024 || totalBytes > 64 * 1024 * 1024) {
          await reader.cancel();
          throw new Error("OSV_RESPONSE_TOO_LARGE");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const text = Buffer.concat(chunks).toString("utf8");
    raw.push({
      url,
      text,
      sha256: sha256(text),
      ...(body ? { requestBody: body } : {}),
    });
    return JSON.parse(text) as unknown;
  }
  for (let offset = 0; offset < unique.length; offset += 100) {
    const batch = unique.slice(offset, offset + 100);
    const body = JSON.stringify({
      queries: batch.map((pkg) => ({
        package: { name: pkg.name, ecosystem: "npm" },
        version: pkg.version,
      })),
    });
    payloads.push(body);
    const result = z
      .object({
        results: z.array(
          z.object({ vulns: z.array(z.object({ id: z.string() })).optional() }),
        ),
      })
      .parse(await request("https://api.osv.dev/v1/querybatch", body));
    if (result.results.length !== batch.length)
      throw new Error("OSV_BATCH_LENGTH_MISMATCH");
    for (let index = 0; index < batch.length; index++) {
      const pkg = batch[index];
      const ids = (result.results[index].vulns ?? []).map((v) => v.id);
      matches[packageKey(pkg.name, pkg.version)] = ids;
      for (const id of ids) {
        if (records.has(id)) continue;
        const record = osvSchema.parse(
          await request(
            `https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`,
          ),
        );
        if (record.id !== id) throw new Error("OSV_ID_MISMATCH");
        records.set(id, record);
      }
    }
  }
  return {
    snapshot: {
      records: [...records.values()],
      matches,
      receipt: {
        mode: "live_osv",
        queriesSent: unique.length,
        requestsSent: raw.length,
        payloadSha256: sha256(JSON.stringify(payloads)),
        fetchedAt: new Date().toISOString(),
        sources: raw.map(({ url, sha256 }) => ({ url, sha256 })),
        coveredPackageVersions: unique.map((pkg) =>
          packageKey(pkg.name, pkg.version),
        ),
      },
    },
    raw,
  };
}
