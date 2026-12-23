// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it, vi, afterEach } from "vitest";
import { parse } from "yaml";
import { IMPORT_CONTRACTS, importFieldNames } from "../../src/modules/imports/contracts";
import { prepareDealRows } from "../../src/modules/imports/deals";
import { dealTypeLabels, dealTypeOptions, reportedStructure } from "../../src/lib/deal-structure";
import { filterDealScreen } from "../../src/lib/deal-screen";
import type { DealListView } from "../../src/modules/shared/types";
import { digest, loadIssues } from "./archive";
import { validateApprovedProposal } from "./domain";
import type { snapshot } from "./store";
import { planWeeklySync, reviewedWeeklyProposal } from "./plan";
import { productionReviewer, refreshCache, reviewMarkdown } from "./weekly-review";
import { inventoryWithIssue, packetPath, publishedApproval, readPublishedSelections, readSelection, weeklyPacket, weeklyRecord } from "./weekly";

type State = Awaited<ReturnType<typeof snapshot>>;
const target = { host: "localhost", database: "fixture" };
const empty: State = { records: [], issues: [], hash: "before" };
const original = loadIssues(process.cwd(), "2026-11-14")[0];
const packet = weeklyPacket.parse(JSON.parse(readFileSync(packetPath(original.edition), "utf8")));
const sample = packet.rows[0];
if (sample.action !== "CREATE") throw new Error("Missing example");
const create = sample;
const record = create.record;
const issue = { ...original, cards: original.cards.slice(0, 1) };
const input = { ...packet, rows: [create] };
const selection = { ...readSelection(issue, input), approval: "final-published-email" as const };
const [card] = issue.cards;
const existing = {
  id: "row", legacyId: record.legacyId, target: record.target, date: record.date,
  sources: [record.sourceUrl], buyers: [], sellers: [], updatedAt: "before", status: "PUBLISHED",
};
const state: State = { ...empty, records: [existing] };
const linked: State = { ...state, issues: [{
  edition: issue.edition, archivePath: issue.archivePath, contentHash: issue.contentHash,
  updatedAt: new Date(), coverageStart: new Date(issue.coverageStart), coverageEnd: new Date(issue.coverageEnd),
  deals: [{ issueEdition: issue.edition, cardKey: card.key, dealId: existing.id, position: 1 }],
}] };

describe("weekly publication contract", () => {
  it("covers every released card, including future editions, with its exact issue and canonical decision", async () => {
    const catalog = await readPublishedSelections();
    const baseline = catalog.filter(s => s.issue.edition <= "2026-12-19");
    const appearances = baseline.flatMap(s => s.cards);
    expect(baseline).toHaveLength(44);
    expect(appearances).toHaveLength(625);
    expect(new Set(appearances.map(c => c.canonicalId)).size).toBe(585);
    expect(appearances.filter(c => c.row?.action === "CREATE")).toHaveLength(113);
    expect(appearances.filter(c => c.row?.action === "MATCH")).toHaveLength(37);
    for (const { issue, cards } of catalog) {
      expect(cards.map(c => c.card.key)).toEqual(issue.cards.map(c => c.key));
      expect(new Set(cards.map(c => c.canonicalId)).size).toBe(issue.cards.length);
    }
    const recent = baseline.filter(s => s.issue.edition > "2026-11-07");
    const plan = planWeeklySync(recent, empty, target);
    expect(plan.proposal.decisions.filter(d => d.data?.addCitation)).toHaveLength(2);
    const lookup = (name: string) => recent.flatMap(s => s.cards.filter(c => c.card.target === name).map(c => c.canonicalId));
    expect(new Set(lookup("Kinetik Holdings")).size).toBe(2);
    expect(lookup("EDOTCO Philippines")).toEqual(lookup("EDOTCO International Tower Portfolio"));
    expect(lookup("Le Mas Campsite")[0]).not.toEqual(lookup("Chianti Glamping Resort")[0]);
    expect(plan.proposal.decisions.every(d => !d.approved && !d.reviewer)).toBe(true);
    expect(() => validateApprovedProposal(plan.proposal)).toThrow("Unreviewed");
    expect(reviewedWeeklyProposal(plan, digest(plan), "Synthetic test").decisions).toHaveLength(150);
    expect(new Set(recent.map(s => s.approval))).toEqual(new Set(["owner-approval-2026-12-22"]));
    expect(plan.proposal.decisions.find(d => d.cardKey === "logoplaste")?.data)
      .toMatchObject({ sector: "Transportation", region: "Europe", country: "Portugal / Global" });
    expect(reviewMarkdown(plan)).toContain("owner-approval-2026-12-22");
    expect(reviewMarkdown(plan)).toContain("owner approved Transportation and Europe");
  });

  it("binds the owner approval to the exact records and uses the final email for later selections", () => {
    const raw = JSON.parse(readFileSync(packetPath(original.edition), "utf8"));
    expect(publishedApproval(original, raw)).toBe("owner-approval-2026-12-22");
    raw.rows[0].record.buyer = "Changed";
    expect(() => publishedApproval(original, raw)).toThrow("owner-approved deal records changed");
    expect(() => publishedApproval({ ...original, contentHash: "a".repeat(64) }, raw)).toThrow("historical");
    const next = { ...issue, edition: "2026-12-26", contentHash: "b".repeat(64) };
    const nextInput = { ...input, edition: next.edition, contentHash: next.contentHash };
    const prepared = readSelection(next, nextInput);
    expect(prepared).not.toHaveProperty("approval");
    const published = { ...prepared, approval: publishedApproval(next, nextInput) };
    const plan = planWeeklySync([published], empty, target);
    expect(plan.selectionApprovals).toEqual({ "2026-12-26": "final-published-email" });
    expect(plan.proposal.decisions[0].approved).toBe(false);
    const verified = reviewedWeeklyProposal(plan, digest(plan), "Protected reviewer");
    expect(verified.decisions[0].evidence).toContain("final-published-email · 2026-12-26");
    const missing = { ...plan, selectionApprovals: {} };
    expect(() => reviewedWeeklyProposal(missing, digest(missing), "Test")).toThrow("editorial approval");
    expect(inventoryWithIssue([issue], next).issues).toEqual([issue, next]);
    expect(inventoryWithIssue([issue, next], next).issueCount).toBe(2);
  });

  it("uses all 24 website fields, never research notes, publish flags or unselected candidates", () => {
    expect(Object.keys(weeklyRecord.shape)).toEqual(importFieldNames(IMPORT_CONTRACTS.deals));
    for (const value of [
      { ...input, contentHash: "a".repeat(64) }, { ...input, rows: [] },
      { ...input, rows: [create, create] }, { ...input, rows: [{ ...create, action: "BLOCK" }] },
      { ...input, rows: [{ ...create, cardKey: "removed" }] },
      { ...input, rows: [{ ...create, publishExisting: true }] },
      { ...input, rows: [{ ...create, record: { ...record, privateNotes: "do not publish" } }] },
    ]) expect(() => readSelection(issue, value)).toThrow();
    for (const change of [
      { date: "2026-01-01" }, { status: "" }, { sourceUrl: "https://other.example" },
      { category: ["Private Equity"] }, { sector: "Digital" }, { target: "Another asset" },
      { category: [] }, { seller: "" }, { region: "Global" },
    ]) expect(() => readSelection(issue, { ...input, rows: [{ ...create, record: { ...record, ...change } }] })).toThrow();
  });

  it("preserves a non-enum structure only with an exact stated type, without relaxing ordinary imports", () => {
    const originalRow = packet.rows.find(r => r.action === "CREATE" && !r.record.category.length);
    if (!originalRow || originalRow.action !== "CREATE") throw new Error("Expected exact structure");
    const row = originalRow.record;
    expect(prepareDealRows([row]).errors).toHaveLength(1);
    const label = reportedStructure(row.keyHighlights);
    expect(label).toBe("Co-Investment");
    const view = { category: [], transactionStructure: label, date: row.date } as unknown as DealListView;
    expect(dealTypeOptions(["IPO"], [view, view])).toEqual(["IPO", "Co-Investment"]);
    expect(dealTypeLabels(view)).toEqual([label]);
    expect(filterDealScreen([view], new URLSearchParams({ category: label! }))).toHaveLength(1);
    expect(filterDealScreen([view], new URLSearchParams({ category: "Acquisition (Minority Stake)" }))).toHaveLength(0);
    const altered = structuredClone(packet);
    const wrong = altered.rows.find(r => r.cardKey === originalRow.cardKey);
    if (wrong?.action === "CREATE") wrong.record.keyHighlights = ["Transaction structure · Buyout"];
    expect(() => readSelection(original, altered)).toThrow("Invalid website fields");
  });
});

describe("incremental matching", () => {
  it("can attach a known identity or create once, and plans nothing on a second run", () => {
    expect(planWeeklySync([selection], empty, target).proposal.decisions[0].action).toBe("CREATE");
    expect(planWeeklySync([selection], state, target).proposal.decisions[0].action).toBe("MATCH");
    expect(planWeeklySync([selection], linked, target).proposal.issues).toEqual([]);
  });
  it("requires explicit disambiguation and rejects drafts, conflicting dates, sources and identifiers", () => {
    for (const change of [
      { status: "DRAFT" }, { status: "ARCHIVED" }, { status: "IN_REVIEW" },
      { date: "2026-01-01" }, { sources: [] }, { target: "Another" },
      { legacyId: "another" }, { legacyId: "another", target: "another asset" },
      { legacyId: "another", sources: ["https://different.example"] },
    ]) expect(() => planWeeklySync([selection], { ...state, records: [{ ...existing, ...change }] }, target)).toThrow();
    const explicit = { ...readSelection(issue, { ...input, rows: [{ ...create, distinctFrom: ["another"] }] }), approval: selection.approval };
    expect(planWeeklySync([explicit], { ...state, records: [{ ...existing, legacyId: "another", target: "Other asset" }] }, target).proposal.decisions[0].action).toBe("CREATE");
    expect(() => planWeeklySync([], linked, target)).toThrow("withdrawal");
    expect(() => planWeeklySync([selection], { ...linked, records: [{ ...existing, id: "replaced" }] }, target)).toThrow("Changed identity");
  });
  it("updates a corrected edition without deleting an underlying deal or replaying old attributes", () => {
    const prior = structuredClone(linked);
    prior.issues[0].contentHash = "old";
    prior.issues[0].deals.push({ ...prior.issues[0].deals[0], cardKey: "withdrawn", position: 2, dealId: "other" });
    const plan = planWeeklySync([selection], prior, target);
    expect(plan.removals).toEqual([{ edition: issue.edition, cardKey: "withdrawn" }]);
    expect(plan.proposal.duplicates).toEqual([]);
    expect(plan.proposal.decisions[0]).toMatchObject({ action: "MATCH", data: null });
    expect(() => reviewedWeeklyProposal(plan, digest(plan), "")).toThrow("Review");
    expect(() => reviewedWeeklyProposal({ ...plan, removals: [] }, digest(plan), "Test")).toThrow("changed");
  });
});

describe("protected publication", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("requires the protected main job with a recorded production reviewer", () => {
    const env = {
      GITHUB_ACTIONS: "true", GITHUB_REPOSITORY: "example/repo", GITHUB_RUN_ID: "42", GITHUB_REF: "refs/heads/main",
      GITHUB_WORKFLOW_REF: "example/repo/.github/workflows/weekly-deal-tape.yml@refs/heads/main", WEEKLY_REVIEWER: "reviewer",
    };
    expect(productionReviewer(env)).toContain("reviewer");
    for (const key of Object.keys(env)) expect(() => productionReviewer({ ...env, [key]: "" })).toThrow();
  });
  it("runs when email publication advances, with one protected write and no schema, seed or promotion step", () => {
    const workflow = readFileSync(".github/workflows/weekly-deal-tape.yml", "utf8");
    const parsed = parse(workflow);
    expect(parsed.on.push.branches).toEqual(["main"]);
    expect(parsed.on.push.paths).toEqual(expect.arrayContaining(["public/email-format/*.html", "audits/briefing-deals/archive.json", "audits/briefing-deals/weekly/*.json"]));
    expect(parsed.jobs.review.environment).toBeUndefined();
    expect(parsed.jobs.sync.environment).toBe("production");
    expect(parsed.jobs.sync.needs).toBe("review");
    expect(parsed.jobs.sync.if).toContain("needs.review.outputs.pending == 'true'");
    expect(workflow).not.toMatch(/db:seed|migrate|stage-schema|promotion/i);
    expect(workflow).toContain("needs.review.outputs.hash");
    expect(workflow).toContain("/approvals");
    expect(workflow).toContain('(.name | ascii_downcase) == "production"');
  });
  it("checks the response body and retries cache invalidation without re-importing", async () => {
    const request = vi.fn().mockResolvedValueOnce(Response.json({ ready: true }))
      .mockResolvedValueOnce(Response.json({ revalidated: false }))
      .mockResolvedValueOnce(Response.json({ revalidated: true }));
    vi.stubGlobal("fetch", request);
    await refreshCache("GET", "a".repeat(64));
    await refreshCache("POST", "a".repeat(64));
    expect(request.mock.calls.map(call => call[1].method)).toEqual(["GET", "POST", "POST"]);
    await expect(refreshCache("POST", undefined)).rejects.toThrow("token");
  });
});
