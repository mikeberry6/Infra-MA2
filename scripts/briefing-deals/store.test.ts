// @vitest-environment node
import { createHash } from "node:crypto";
import { stageBriefingSchema } from "./stage-schema-store";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { digest, loadIssues } from "./archive";
import { buildProposal, type Proposal } from "./domain";
import { snapshot, applyProposal, checkPublicCounterparties, previousWeeklyReceipt } from "./store";
import { readPublishedSelections } from "./weekly";
import { planWeeklySync, reviewedWeeklyProposal } from "./plan";

let db: PGlite; let server: PGLiteSocketServer; let client: PrismaClient;
const issue = { ...loadIssues(process.cwd(), "2026-10-30")[0], cards: [loadIssues(process.cwd(), "2026-10-30")[0].cards[0]] };
async function proposal(id: string): Promise<Proposal> {
  const state = await snapshot(client);
  const result = buildProposal([issue], state.records, state.hash);
  result.decisions[0] = { ...result.decisions[0], canonicalId: id, action: "CREATE", verifiedAnnouncementDate: "2026-10-29", verificationSourceUrl: "https://example.test/transaction", approved: true, reviewer: "Synthetic integration test", evidence: "Synthetic fixture only", data: {
    target: issue.cards[0].target, title: issue.cards[0].title, buyer: "Synthetic Fund", seller: "N/A", sector: "Power & ET", subsector: "Power", region: "North America", category: ["Joint Venture"], date: "2026-10-29", description: "Synthetic test transaction", targetDescription: "Synthetic platform", country: "United States", status: "Announced", sourceUrl: "https://example.test/transaction", sourceName: "Fixture",
  } };
  return result;
}
beforeAll(async () => {
  db = await PGlite.create();
  const schemaSql = execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "diff", "--from-empty", "--to-schema", "prisma/schema.prisma", "--script"], { encoding: "utf8" });
  await db.exec(schemaSql);
  // Prisma schema diffs omit these production partial indexes; replay the migration's index statements.
  const citationMigration = readFileSync("prisma/migrations/20260722033000_primary_citations/migration.sql", "utf8");
  for (const statement of citationMigration.split(";").filter(s => s.includes("CREATE UNIQUE INDEX"))) await db.exec(statement);
  // Exercise the additive migration against an existing schema without its new tables.
  await db.exec('DROP TABLE "BriefingDeal"; DROP TABLE "BriefingIssue";');
  await db.exec(`CREATE TABLE "_prisma_migrations" (id TEXT PRIMARY KEY, checksum TEXT NOT NULL, finished_at TIMESTAMPTZ, migration_name TEXT NOT NULL, started_at TIMESTAMPTZ, rolled_back_at TIMESTAMPTZ, applied_steps_count INTEGER);`);
  server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1", maxConnections: 2 });
  await server.start();
  client = new PrismaClient({ adapter: new PrismaPg({ connectionString: `postgresql://postgres:postgres@${server.getServerConn()}/postgres`, max: 1 }) });
  const sql = readFileSync("prisma/migrations/20261103160000_briefing_deal_membership/migration.sql", "utf8");
  const checksum = createHash("sha256").update(sql).digest("hex");
  await stageBriefingSchema(client, sql, checksum);
  await stageBriefingSchema(client, sql, checksum);
  expect((await db.query('SELECT * FROM "_prisma_migrations"')).rows).toHaveLength(1);
  await expect(stageBriefingSchema(client, sql, "wrong")).rejects.toThrow("conflicts");
  await client.auditEvent.deleteMany(); // schema approval receipt is separate from import receipt assertions
}, 60000);
afterAll(async () => { await client?.$disconnect(); await server?.stop(); await db?.close(); });
describe("reviewed transactional import on isolated Postgres", () => {
  it("applies an additive migration and preserves one canonical deal on repeat apply", async () => {
    const input = await proposal("SYNTHETIC-1");
    const hash = digest(input);
    expect((await applyProposal(client, input, hash)).alreadyApplied).toBe(false);
    expect((await applyProposal(client, input, hash)).alreadyApplied).toBe(true);
    expect(await client.deal.count()).toBe(1);
    expect(await client.briefingDeal.count()).toBe(1);
    expect(await client.auditEvent.count()).toBe(1);
  });
  it("rejects a stale snapshot without partial writes", async () => {
    const input = await proposal("SYNTHETIC-2");
    await client.deal.update({ where: { legacyId: "SYNTHETIC-1" }, data: { description: "Richer updated record" } });
    await expect(applyProposal(client, input, digest(input))).rejects.toThrow("stale");
    expect(await client.deal.count()).toBe(1);
  });
  it("blocks a match whose existing date or source disagrees with verified evidence", async () => {
    const input = await proposal("SYNTHETIC-1");
    input.decisions[0].action = "MATCH";
    input.decisions[0].verifiedAnnouncementDate = "2026-10-28";
    await expect(applyProposal(client, input, digest(input))).rejects.toThrow("conflicts with verified evidence");
    input.decisions[0].verifiedAnnouncementDate = "2026-10-29";
    input.decisions[0].verificationSourceUrl = "https://example.test/other";
    await expect(applyProposal(client, input, digest(input))).rejects.toThrow("conflicts with verified evidence");
    expect(await client.deal.count()).toBe(1);
  });
  it("rolls back creates when a later membership write fails", async () => {
    const input = await proposal("SYNTHETIC-3");
    await client.$executeRaw`CREATE FUNCTION reject_briefing_membership() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic membership failure'; END $$`;
    await client.$executeRaw`CREATE TRIGGER reject_briefing_membership BEFORE INSERT ON "BriefingDeal" FOR EACH ROW EXECUTE FUNCTION reject_briefing_membership()`;
    try {
      await expect(applyProposal(client, input, digest(input))).rejects.toThrow("synthetic membership failure");
    } finally {
      await client.$executeRaw`DROP TRIGGER reject_briefing_membership ON "BriefingDeal"`;
    }
    expect(await client.deal.count()).toBe(1);
    expect(await client.briefingDeal.count()).toBe(1);
    expect(await client.auditEvent.count()).toBe(1);
  });
  it("links a second issue appearance without overwriting richer deal data", async () => {
    const state = await snapshot(client);
    const secondIssue = { ...issue, edition: "2026-11-06" };
    const input = buildProposal([secondIssue], state.records, state.hash);
    input.decisions[0] = { ...input.decisions[0], action: "MATCH", verifiedAnnouncementDate: "2026-10-29", verificationSourceUrl: "https://example.test/transaction", approved: true, canonicalId: "SYNTHETIC-1", reviewer: "Synthetic test", evidence: "Same transaction" };
    await applyProposal(client, input, digest(input));
    expect(await client.deal.count()).toBe(1);
    expect(await client.briefingDeal.count()).toBe(2);
    expect((await client.deal.findUniqueOrThrow({ where: { legacyId: "SYNTHETIC-1" } })).description).toBe("Richer updated record");
  });
  it("keeps buyer/seller roles and closed status while normalizing fund aliases", async () => {
    const state = await snapshot(client);
    await client.organization.create({ data: { name: "CVC DIF", status: "PUBLISHED", types: ["FUND_MANAGER"] } });
    const thirdIssue = { ...issue, edition: "2026-11-13" };
    const input = buildProposal([thirdIssue], state.records, state.hash);
    const fixture = await proposal("SYNTHETIC-CLOSED");
    input.decisions[0] = { ...fixture.decisions[0], edition: thirdIssue.edition, data: { ...fixture.decisions[0].data!, buyer: "GSAM (via Platform)", seller: "CVC (CVC DIF)", status: "Closed" } };
    await applyProposal(client, input, digest(input));
    const deal = await client.deal.findUniqueOrThrow({ where: { legacyId: "SYNTHETIC-CLOSED" }, include: { participants: true } });
    expect(deal.dealStatus).toBe("CLOSED");
    expect(deal.participants.find(p => p.role === "BUYER")?.displayName).toBe("Goldman Sachs Asset Management (via Platform)");
    expect(deal.participants.find(p => p.role === "SELLER")?.displayName).toBe("CVC DIF");
  });
  it("appends an explicitly approved citation without replacing existing sources", async () => {
    const state = await snapshot(client);
    const input = buildProposal([{ ...issue, edition: "2026-11-20" }], state.records, state.hash);
    input.decisions[0] = { ...input.decisions[0], canonicalId: "SYNTHETIC-1", action: "MATCH", approved: true, reviewer: "Synthetic owner", evidence: "Approved additional primary source", verifiedAnnouncementDate: "2026-10-29", verificationSourceUrl: "https://example.test/additional", data: { addCitation: true } };
    await applyProposal(client, input, digest(input));
    expect(await client.citation.count({ where: { deal: { legacyId: "SYNTHETIC-1" } } })).toBe(2);
  });
  it("archives a reviewed duplicate while preserving the canonical deal and old identity", async () => {
    const original = await client.deal.findUniqueOrThrow({ where: { legacyId: "SYNTHETIC-1" } });
    const { id: _id, legacyId: _legacyId, createdAt: _createdAt, updatedAt: _updatedAt, ...data } = original;
    const duplicate = await client.deal.create({ data: { ...data, legacyId: "DUPLICATE-1" } });
    await client.citation.updateMany({ where: { dealId: original.id }, data: { isPrimary: false } });
    const canonicalCitation = await client.citation.findFirstOrThrow({ where: { dealId: original.id } });
    await client.citation.update({ where: { id: canonicalCitation.id }, data: { isPrimary: true } });
    const duplicateSource = await client.source.create({ data: { url: "https://example.test/duplicate-closing", label: "Closing announcement" } });
    await client.citation.create({ data: { dealId: duplicate.id, sourceId: duplicateSource.id, isPrimary: true } });
    const state = await snapshot(client);
    const input = buildProposal([{ ...issue, edition: "2026-11-27" }], state.records, state.hash);
    input.decisions[0] = { ...input.decisions[0], action: "MATCH", canonicalId: "SYNTHETIC-1", approved: true, reviewer: "Synthetic owner", evidence: "Same announcement", verifiedAnnouncementDate: "2026-10-29", verificationSourceUrl: "https://example.test/transaction", data: null };
    input.duplicates = [{ duplicateId: "DUPLICATE-1", canonicalId: "SYNTHETIC-1", evidence: "Same acquisition, later closing update", sourceUrl: "https://example.test/transaction" }];
    await applyProposal(client, input, digest(input));
    expect((await client.deal.findUniqueOrThrow({ where: { legacyId: "DUPLICATE-1" } })).status).toBe("ARCHIVED");
    expect(await client.citation.count({ where: { dealId: original.id, isPrimary: true } })).toBe(1);
    expect((await client.citation.findFirstOrThrow({ where: { dealId: original.id, sourceId: duplicateSource.id } })).isPrimary).toBe(false);
    expect((await client.deal.findUniqueOrThrow({ where: { legacyId: "SYNTHETIC-1" } })).description).toBe("Richer updated record");
    expect((await client.auditEvent.findFirstOrThrow({ where: { entityId: "DUPLICATE-1", action: "MERGE" } })).metadata).toMatchObject({ canonicalLegacyId: "SYNTHETIC-1" });
  });
  it("publishes an explicitly approved existing draft without creating another record", async () => {
    const original = await client.deal.findUniqueOrThrow({ where: { legacyId: "SYNTHETIC-1" } });
    const { id: _id, legacyId: _legacyId, createdAt: _createdAt, updatedAt: _updatedAt, ...data } = original;
    await client.deal.create({ data: { ...data, legacyId: "EXISTING-DRAFT", status: "DRAFT" } });
    const state = await snapshot(client);
    const input = buildProposal([{ ...issue, edition: "2026-12-04" }], state.records, state.hash);
    input.decisions[0] = { ...input.decisions[0], action: "MATCH", canonicalId: "EXISTING-DRAFT", approved: true, reviewer: "Synthetic owner", evidence: "Approved published card; restore source and publish existing draft", verifiedAnnouncementDate: "2026-10-29", verificationSourceUrl: "https://example.test/draft-source", data: { addCitation: true, publishExisting: true } };
    await applyProposal(client, input, digest(input));
    expect((await client.deal.findUniqueOrThrow({ where: { legacyId: "EXISTING-DRAFT" } })).status).toBe("PUBLISHED");
    expect(await client.deal.count({ where: { legacyId: "EXISTING-DRAFT" } })).toBe(1);
  });
  it("rejects changed approval hashes", async () => {
    const input = await proposal("SYNTHETIC-4");
    await expect(applyProposal(client, input, "wrong")).rejects.toThrow("hash");
  });
  it("creates a first appearance and a differently sourced recap atomically, preserving the primary citation", async () => {
    const first = await proposal("NEW-AND-REPEATED");
    const recap = { ...first.issues[0], edition: "2026-12-11" };
    const original = first.decisions[0];
    original.data = { ...original.data, publicParticipantNames: true, buyer: "New public counterparty" };
    const duplicate = { ...original, edition: recap.edition, action: "MATCH" as const,
      verificationSourceUrl: "https://example.test/recap", data: { addCitation: true, sourceName: "Second disclosure" } };
    const combined = { ...first, issues: [recap, ...first.issues], decisions: [duplicate, original] };
    const stale = structuredClone(combined);
    stale.decisions[0].verifiedAnnouncementDate = "2026-10-28";
    await expect(applyProposal(client, stale, digest(stale))).rejects.toThrow("conflicts with verified evidence");
    await applyProposal(client, combined, digest(combined));
    const saved = await client.deal.findUniqueOrThrow({ where: { legacyId: original.canonicalId },
      include: { briefingAppearances: true, citations: { include: { source: true } }, participants: { include: { organization: true } } } });
    expect(saved.briefingAppearances).toHaveLength(2);
    expect(saved.citations).toHaveLength(2);
    expect(saved.citations.filter(c => c.isPrimary).map(c => c.source.url)).toEqual([original.verificationSourceUrl]);
    expect(saved.participants[0].organization).toMatchObject({ status: "PUBLISHED", types: ["OTHER"] });
  });

  it("will not publish an existing draft organization and rolls back other counterparty changes", async () => {
    await client.organization.create({ data: { name: "Restricted name", status: "DRAFT", types: ["OTHER"] } });
    const decision = await proposal("DO-NOT-PUBLISH");
    decision.decisions[0].data = { ...decision.decisions[0].data, buyer: "Restricted name / Safe name", publicParticipantNames: true };
    await expect(checkPublicCounterparties(client, decision)).rejects.toThrow(decision.decisions[0].cardKey);
    await expect(applyProposal(client, decision, digest(decision))).rejects.toThrow("unpublished organization");
    expect(await client.organization.count({ where: { name: "Safe name" } })).toBe(0);
    expect((await client.organization.findUniqueOrThrow({ where: { name: "Restricted name" } })).status).toBe("DRAFT");
    expect(await client.deal.count({ where: { legacyId: "DO-NOT-PUBLISH" } })).toBe(0);
  });

  it("reuses a bare legacy name only when already public, without publishing the organization", async () => {
    const name = "Previously disclosed placeholder";
    const legacy = await proposal("LEGACY-NAME");
    legacy.decisions[0].data = { ...legacy.decisions[0].data, buyer: name };
    await applyProposal(client, legacy, digest(legacy));
    const where = { name };
    const org = await client.organization.findUniqueOrThrow({ where });
    expect(org.status).toBe("DRAFT");
    const next = await proposal("REUSED-NAME");
    next.decisions[0].data = { ...next.decisions[0].data, publicParticipantNames: true, buyer: name };
    await client.dealParticipant.updateMany({ where: { organizationId: org.id }, data: { displayName: "Different name" } });
    await expect(checkPublicCounterparties(client, next)).rejects.toThrow("unpublished organization");
    await client.dealParticipant.updateMany({ where: { organizationId: org.id }, data: { displayName: name } });
    await client.organization.update({ where, data: { description: "Private profile" } });
    await expect(checkPublicCounterparties(client, next)).rejects.toThrow("unpublished organization");
    await client.organization.update({ where, data: { description: null } });
    expect(await checkPublicCounterparties(client, next)).not.toContain(name);
    await applyProposal(client, next, digest(next));
    expect(await client.organization.findUniqueOrThrow({ where })).toMatchObject({ id: org.id, status: "DRAFT" });
    expect(await client.dealParticipant.count({ where: { organizationId: org.id, displayName: name } })).toBe(2);
  });

  it("runs the weekly planner, rechecks all six outstanding issues, and does no work on replay", async () => {
    const selections = (await readPublishedSelections()).filter(s =>
      s.issue.edition >= "2026-11-14" && s.issue.edition <= "2026-12-19");
    const target = { host: "127.0.0.1", database: "in-memory" };
    // Isolate the six issues from unrelated synthetic memberships above.
    await client.briefingDeal.deleteMany();
    await client.briefingIssue.deleteMany();
    const before = await snapshot(client);
    const review = planWeeklySync(selections, before, target);
    await checkPublicCounterparties(client, review.proposal);
    const input = reviewedWeeklyProposal(review, digest(review), "Isolated integration test");
    const result = await applyProposal(client, input, digest(input), digest(review));
    await expect(previousWeeklyReceipt(client, digest(review))).resolves.toEqual({ alreadyApplied: true, manifestHash: digest(input) });
    await expect(previousWeeklyReceipt(client, "0".repeat(64))).rejects.toThrow("No committed weekly import");
    expect(result).toMatchObject({ issueCount: 6, cardCount: 150, alreadyApplied: false });
    const after = await snapshot(client);
    expect(after.records.length - before.records.length).toBe(113);
    expect(after.issues.flatMap(i => i.deals)).toHaveLength(150);
    expect(new Set(after.issues.flatMap(i => i.deals.map(d => d.dealId))).size).toBe(113);
    expect(planWeeklySync(selections, after, target).proposal.issues).toEqual([]);
    expect((await applyProposal(client, input, digest(input))).alreadyApplied).toBe(true);
    expect((await snapshot(client)).hash).toBe(after.hash);
  }, 60000);
});
