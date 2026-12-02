import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { expect, it } from "vitest";

const origin = "https://infra-ma-2.vercel.app";
const directoryUrl = origin + "/one-off-requests";
const presentationPath = "/one-off-requests/infrastructure-cv-portfolio-tombstones.pptx";
const expectedDigest = "a3c39b6a93492137758639131b0b4bc9d42d7e4c6a2a78d0628069a23e44503d";
const run = promisify(execFile);

it("checks the public December release and the published PowerPoint bytes", async () => {
  const deadline = Date.now() + 18 * 60_000;
  let renderedDecemberHeader = false;
  while (Date.now() < deadline) {
    const response = await fetch(directoryUrl, { signal: AbortSignal.timeout(30_000) });
    if (response.ok && response.url === directoryUrl) {
      const html = await response.text();
      const summary = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      renderedDecemberHeader = /\bLatest Dec 2026 Most recent request\b/.test(summary);
      if (renderedDecemberHeader) {
        expect(html).toContain('href="' + presentationPath + '"');
        break;
      }
    }
    await delay(15_000);
  }
  expect(renderedDecemberHeader, "December Latest summary metric on the canonical site").toBe(true);

  const temporary = await mkdtemp(join(tmpdir(), "cv-release-verification-"));
  try {
    const reportPath = join(temporary, "canonical-smoke.json");
    const smoke = await run(process.execPath, [
      "scripts/release-smoke.mjs", "--base-url=" + origin, "--skip-health", "--output=" + reportPath,
    ], { timeout: 4 * 60_000 });
    console.log(smoke.stdout.trim());
    const report = JSON.parse(await readFile(reportPath, "utf8"));
    expect(report.passed).toBe(true);
    console.log("Canonical smoke checks passed:", report.checks.length);

    const response = await fetch(origin + presentationPath, { signal: AbortSignal.timeout(45_000) });
    expect(response.status).toBe(200);
    expect(response.url).toBe(origin + presentationPath);
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
    const digest = createHash("sha256").update(bytes).digest("hex");
    expect(digest).toBe(expectedDigest);
    console.log("December Latest verified. Public PowerPoint SHA-256:", digest, "bytes:", bytes.length);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}, 24 * 60_000);
