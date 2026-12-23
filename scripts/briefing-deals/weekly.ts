import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { listPublishedBriefingEditions } from "../../src/modules/briefings/publication";
import { prepareBriefingDealRows } from "../../src/modules/imports/deals";
import { digest, editionSchema, issueSchema, loadIssues, normalizeName, sourceKey, type Card, type Issue } from "./archive";
import { validateApprovedProposal, type Decision } from "./domain";

const required = z.string().trim().min(1);
const id = required.regex(/^[A-Za-z0-9_.-]+$/);
const optionalText = required.nullable();
export const weeklyRecord = z.object({
  legacyId: id, title: required, target: required, buyer: required, seller: required,
  sector: required, subsector: required, region: required, category: z.array(required),
  date: editionSchema, status: z.enum(["Announced", "Closed"]), description: required,
  targetDescription: required, country: required, enterpriseValue: optionalText, equityValue: optionalText,
  stake: optionalText, closingDate: editionSchema.nullable(), assetScale: optionalText,
  valuationMultiple: optionalText, fundVehicle: optionalText, keyHighlights: z.array(required),
  sourceName: required, sourceUrl: z.url().refine(s => !!sourceKey(s)),
}).strict();

const common = { cardKey: required, evidence: required };
export const weeklyRow = z.discriminatedUnion("action", [
  z.object({
    ...common, action: z.literal("CREATE"), record: weeklyRecord,
    distinctFrom: z.array(id).default([]), mappingNote: required.optional(),
  }).strict(),
  z.object({
    ...common, action: z.literal("MATCH"), canonicalId: id, canonicalTarget: required,
    addCitation: z.boolean().default(false), sourceName: required.optional(),
  }).strict(),
]);
export const weeklyPacket = z.object({
  version: z.literal(1), edition: editionSchema, contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  rows: z.array(weeklyRow).min(1),
}).strict();

export type WeeklyRow = z.infer<typeof weeklyRow>;
export type WeeklyPacket = z.infer<typeof weeklyPacket>;
export type ApprovalBasis = "previously-approved" | "owner-approval-2026-12-22" | "final-published-email";
export interface Selection {
  issue: Issue;
  approval: ApprovalBasis;
  // No rows for the already imported, separately owner-approved baseline.
  cards: { card: Card; canonicalId: string; row?: WeeklyRow; prior?: Decision }[];
}

export function provisionalId(card: Card) {
  return `WB-${digest({ source: card.sourceUrl, target: normalizeName(card.target), date: card.announcementDate }).slice(0, 24)}`;
}

export function createFields(row: Extract<WeeklyRow, { action: "CREATE" }>, card: Card) {
  const { legacyId: _legacyId, ...record } = row.record;
  const structure = record.category.length === 0 ? { exactStructure: card.transactionType } : {};
  return { ...record, ...structure, publicParticipantNames: true };
}

// The preparation command can validate a draft but cannot approve it.
export function readSelection(issue: Issue, input: unknown): Omit<Selection, "approval"> {
  const packet = weeklyPacket.parse(input);
  if (issue.edition !== packet.edition || issue.contentHash !== packet.contentHash) {
    throw new Error(`${issue.edition}: weekly review does not match the final email. Reconcile the changes.`);
  }
  const rows = new Map(packet.rows.map(row => [row.cardKey, row]));
  if (rows.size !== packet.rows.length || rows.size !== issue.cards.length) {
    throw new Error(`${issue.edition}: every final card requires exactly one decision`);
  }
  const ids = new Set<string>();
  const cards = issue.cards.map(card => {
    const key = `${issue.edition}/${card.key}`;
    const row = rows.get(card.key);
    if (!row) throw new Error(`Missing selected card: ${key}`);
    if (!card.announcementDate || card.announcementDate > issue.edition || !sourceKey(card.sourceUrl)) {
      throw new Error(`Missing or invalid disclosure date or source: ${key}`);
    }
    const canonicalId = row.action === "CREATE" ? row.record.legacyId : row.canonicalId;
    if (ids.has(canonicalId)) throw new Error(`Two cards in one issue identify the same deal: ${key}`);
    ids.add(canonicalId);
    if (row.action === "CREATE") {
      const r = row.record;
      if (r.date !== card.announcementDate || sourceKey(r.sourceUrl) !== sourceKey(card.sourceUrl)
        || normalizeName(r.target) !== normalizeName(card.target)) {
        throw new Error(`Target, source or disclosure date differs from the email: ${key}`);
      }
      if ((r.region !== card.region || r.sector !== card.sector || !r.category.length) && !row.mappingNote) {
        throw new Error(`Explain the classification exception: ${key}`);
      }
      if (row.distinctFrom.includes(canonicalId)) throw new Error(`A deal cannot be distinct from itself: ${key}`);
      const result = prepareBriefingDealRows([{ ...createFields(row, card), id: canonicalId }]);
      if (result.prepared.length !== 1 || result.errors.length) {
        throw new Error(`Invalid website fields for ${key}: ${result.errors.map(e => e.message).join(", ")}`);
      }
    } else if (row.addCitation && !row.sourceName) {
      throw new Error(`Name the additional source: ${key}`);
    }
    return { card, canonicalId, row };
  });
  return { issue, cards };
}

export const packetPath = (edition: string) => join("audits/briefing-deals/weekly", `${editionSchema.parse(edition)}.json`);
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const ownerApproval = z.object({
  editions: z.array(z.object({
    edition: editionSchema, contentHash: required, packetHash: required,
  })).min(1),
  standingApproval: z.object({
    afterEdition: editionSchema, basis: z.literal("final-published-email"), protectedProductionReview: z.literal(true),
  }),
}).parse(read("audits/briefing-deals/owner-approval-2026-12-22.json"));

// Call only after checking the publication index, inventory and final HTML.
// An unchanged email cannot silently acquire different approved website terms.
export function publishedApproval(issue: Issue, packet: unknown): ApprovalBasis {
  const entry = ownerApproval.editions.find(e => e.edition === issue.edition);
  if (entry && entry.contentHash === issue.contentHash) {
    if (entry.packetHash !== digest(packet)) throw new Error(`${issue.edition}: the owner-approved deal records changed`);
    return "owner-approval-2026-12-22";
  }
  if (issue.edition > ownerApproval.standingApproval.afterEdition) return ownerApproval.standingApproval.basis;
  throw new Error(`${issue.edition}: historical editions require a separate approved correction`);
}

// Preparing one edition must not promote other dated drafts to published status.
export function inventoryWithIssue(previous: Issue[], issue: Issue) {
  const issues = [...previous.filter(i => i.edition !== issue.edition), issue]
    .sort((a, b) => a.edition.localeCompare(b.edition));
  return { issues, issueCount: issues.length, cardCount: issues.reduce((n, i) => n + i.cards.length, 0) };
}

// Only the published archive determines inclusion. Neither discovery outputs
// nor a dated HTML draft nor an unapproved chart edition can add a deal.
export async function readPublishedSelections(): Promise<Selection[]> {
  const editions = new Set(await listPublishedBriefingEditions());
  const inventory = z.array(issueSchema).parse(read("audits/briefing-deals/archive.json").issues);
  const issues = [...editions].sort().flatMap(edition => loadIssues(process.cwd(), edition));
  if (!editions.size || issues.length !== editions.size) throw new Error("Missing published weekly email");
  if (digest(issues) !== digest(inventory.filter(i => editions.has(i.edition)))) {
    throw new Error("The weekly inventory differs from the final email. Refresh it before publication.");
  }
  const historical = new Map<string, { contentHash: string; decisions: Decision[] }>();
  for (const path of ["approved-backfill-2026-11-03", "approved-november-7-2026"]) {
    const approved = validateApprovedProposal(read(`audits/briefing-deals/${path}.json`));
    for (const issue of approved.issues) {
      historical.set(issue.edition, { contentHash: issue.contentHash, decisions: approved.decisions.filter(d => d.edition === issue.edition) });
    }
  }
  for (const edition of historical.keys()) {
    if (!editions.has(edition)) throw new Error(`A previously imported edition is no longer published: ${edition}`);
  }
  for (const { edition } of ownerApproval.editions) {
    if (!editions.has(edition)) throw new Error(`Owner-approved edition missing from publication: ${edition}`);
  }
  for (const file of readdirSync("audits/briefing-deals/weekly")) {
    if (file.endsWith(".json") && !editions.has(file.slice(0, -5))) throw new Error(`Unpublished weekly review file: ${file}`);
  }
  return issues.map(issue => {
    const path = packetPath(issue.edition);
    if (existsSync(path)) {
      const packet = read(path);
      return { ...readSelection(issue, packet), approval: publishedApproval(issue, packet) };
    }
    const prior = historical.get(issue.edition);
    if (!prior || prior.contentHash !== issue.contentHash) {
      throw new Error(`${issue.edition} has no matching Deal Tape review. Finalize the selected rows with briefings:prepare.`);
    }
    return { issue, approval: "previously-approved", cards: issue.cards.map(card => {
      const decision = prior.decisions.find(d => d.cardKey === card.key);
      if (!decision) throw new Error(`Missing historical decision for ${issue.edition}/${card.key}`);
      return { card, canonicalId: decision.canonicalId, prior: decision };
    }) };
  });
}
