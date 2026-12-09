import {
  mkdir,
  readFile,
  writeFile,
  copyFile,
  mkdtemp,
  rm,
} from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseLockfile } from "../shared/parser";
import { fetchOsv, sha256 } from "../server/osv";
if (!process.argv.includes("--confirm-live-osv"))
  throw new Error("LIVE_OSV_CONFIRMATION_REQUIRED");
execFileSync(
  process.platform === "win32" ? "npm.cmd" : "npm",
  [
    "install",
    "--package-lock-only",
    "--ignore-scripts",
    "--lockfile-version=3",
    "--audit=false",
  ],
  {
    cwd: "sample-data/npm-project",
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);
await copyFile(
  "sample-data/npm-project/package-lock.json",
  "sample-data/real-lockfile-sample.json",
);
const text = await readFile("sample-data/real-lockfile-sample.json", "utf8");
const v2Directory = await mkdtemp(join(tmpdir(), "cveblast-lock-v2-"));
try {
  await copyFile(
    "sample-data/npm-project/package.json",
    join(v2Directory, "package.json"),
  );
  await copyFile(
    "sample-data/real-lockfile-sample.json",
    join(v2Directory, "package-lock.json"),
  );
  execFileSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    [
      "install",
      "--package-lock-only",
      "--ignore-scripts",
      "--lockfile-version=2",
      "--audit=false",
    ],
    { cwd: v2Directory, stdio: "inherit", shell: process.platform === "win32" },
  );
  await copyFile(
    join(v2Directory, "package-lock.json"),
    "sample-data/real-lockfile-v2-sample.json",
  );
} finally {
  await rm(v2Directory, { recursive: true, force: true });
}
const { snapshot, raw } = await fetchOsv(parseLockfile(text).packages, true);
await mkdir("sample-data/osv-raw", { recursive: true });
for (let index = 0; index < raw.length; index++)
  await writeFile(
    `sample-data/osv-raw/${String(index).padStart(3, "0")}.json`,
    raw[index].text,
  );
await writeFile(
  "sample-data/osv-snapshot.json",
  JSON.stringify(snapshot, null, 2),
);
await writeFile(
  "sample-data/sources.json",
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      command:
        "npm install --package-lock-only --ignore-scripts --lockfile-version=3 --audit=false",
      npm: execFileSync(
        process.platform === "win32" ? "npm.cmd" : "npm",
        ["--version"],
        { shell: process.platform === "win32" },
      )
        .toString()
        .trim(),
      lockfileSha256: sha256(text),
      sources: raw.map((source, index) => ({
        ...source,
        text: undefined,
        file: `osv-raw/${String(index).padStart(3, "0")}.json`,
      })),
    },
    null,
    2,
  ),
);
console.log(
  JSON.stringify({
    packages: parseLockfile(text).packages.length,
    records: snapshot.records.length,
    requests: raw.length,
  }),
);
