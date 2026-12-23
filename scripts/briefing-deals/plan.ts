import { digest, normalizeName, sourceKey } from "./archive";
import { validateApprovedProposal, type Decision, type Proposal } from "./domain";
import type { snapshot } from "./store";
import { createFields, type ApprovalBasis, type Selection } from "./weekly";

type State = Awaited<ReturnType<typeof snapshot>>;
type Identity = { legacyId: string; target: string; date: string; sources: string[] };
const day = (value: Date) => value.toISOString().slice(0, 10);

function hasSource(identity: Identity, url: string) {
  return identity.sources.some(s => sourceKey(s) === sourceKey(url));
}

// Check both earlier editions and new records in this run. A candidate is a
// reason to review, never authority to merge two assets or publish a draft.
function checkNewIdentities(selections: Selection[], records: Identity[]) {
  const known: Identity[] = [...records];
  const scheduled = new Map<string, Identity>();
  for (const { issue, cards } of selections) {
    for (const { row, canonicalId, card } of cards) {
      if (row?.action !== "CREATE") continue;
      const key = `${issue.edition}/${card.key}`;
      if (scheduled.has(canonicalId)) throw new Error(`Repeated CREATE at ${key}. Reuse the first ID with MATCH.`);
      const identity = { legacyId: canonicalId, target: row.record.target, date: row.record.date, sources: [row.record.sourceUrl] };
      scheduled.set(canonicalId, identity);
      if (records.some(d => d.legacyId === canonicalId)) continue;
      const candidate = known.find(d => !row.distinctFrom.includes(d.legacyId) && (
        hasSource(d, identity.sources[0]) ||
        (normalizeName(d.target) === normalizeName(identity.target) &&
          Math.abs(Date.parse(d.date) - Date.parse(identity.date)) <= 14 * 86400000)
      ));
      if (candidate) throw new Error(`Possible duplicate for ${key}. Review the match or name the distinct transaction in distinctFrom.`);
      known.push(identity);
    }
  }
  return scheduled;
}

export interface WeeklyPlan {
  proposal: Proposal;
  selectionApprovals: Record<string, ApprovalBasis>;
  removals: { edition: string; cardKey: string }[];
  editionCount: number;
  cardCount: number;
  dealCount: number;
}

export function planWeeklySync(selections: Selection[], state: State, target: Proposal["target"]): WeeklyPlan {
  const records = new Map(state.records.map(d => [d.legacyId, d]));
  const scheduled = checkNewIdentities(selections, state.records);
  const proposal: Proposal = { version: 1, target, snapshotHash: state.hash, issues: [], decisions: [], duplicates: [] };
  const selectionApprovals: WeeklyPlan["selectionApprovals"] = {};
  const removals: WeeklyPlan["removals"] = [];
  const ids = new Set<string>();
  const editions = new Set(selections.map(s => s.issue.edition));
  if (state.issues.some(i => !editions.has(i.edition))) throw new Error("An existing issue is missing from publication. Resolve the withdrawal separately.");
  for (const { issue, cards, approval } of selections) {
    const previous = state.issues.find(i => i.edition === issue.edition);
    const links = new Map(previous?.deals.map(d => [d.cardKey, d]));
    const currentBytes = previous?.contentHash === issue.contentHash;
    let changed = !previous || !currentBytes || previous.archivePath !== issue.archivePath ||
      day(previous.coverageStart) !== issue.coverageStart || day(previous.coverageEnd) !== issue.coverageEnd ||
      links.size !== cards.length;
    const decisions: Decision[] = [];
    for (const { card, canonicalId, row, prior } of cards) {
      const key = `${issue.edition}/${card.key}`;
      const existing = records.get(canonicalId);
      const link = links.get(card.key);
      if (existing && existing.status !== "PUBLISHED") throw new Error(`Unpublished identity at ${key}. No drafts can be released by weekly sync.`);
      if (link && (!existing || link.dealId !== existing.id)) {
        throw new Error(`Changed identity for ${key}. Review the remapping separately.`);
      }
      if (!link || link.position !== card.position) changed = true;
      ids.add(canonicalId);
      if (prior) {
        if (!existing) throw new Error(`Missing historically approved deal for ${key}`);
        // Never replay legacy create, merge, publication or citation flags.
        decisions.push({ ...prior, action: "MATCH", data: null, approved: false, reviewer: "" });
        continue;
      }
      if (!row) throw new Error(`Missing review at ${key}`);
      const identity = existing ?? scheduled.get(canonicalId);
      if (!identity || identity.date.slice(0, 10) !== card.announcementDate ||
        normalizeName(identity.target) !== normalizeName(row.action === "MATCH" ? row.canonicalTarget : card.target)) {
        throw new Error(`No verified target and date match for ${key}`);
      }
      const missingSource = !hasSource(identity, card.sourceUrl);
      if (missingSource && (row.action !== "MATCH" || !row.addCitation)) {
        throw new Error(`Unverified source for ${key}. Review any new citation explicitly.`);
      }
      if (missingSource) changed = true;
      const isCreate = row.action === "CREATE" && !existing;
      decisions.push({
        edition: issue.edition, cardKey: card.key, canonicalId, action: isCreate ? "CREATE" : "MATCH",
        verifiedAnnouncementDate: card.announcementDate, verificationSourceUrl: card.sourceUrl,
        approved: false, reviewer: "",
        evidence: row.action === "CREATE" ? [row.evidence, row.mappingNote].filter(Boolean).join(" ") : row.evidence,
        data: isCreate ? createFields(row, card) :
          missingSource && row.action === "MATCH" ? { addCitation: true, sourceName: row.sourceName } : null,
      });
    }
    if (!changed) continue;
    for (const link of links.values()) {
      if (!cards.some(c => c.card.key === link.cardKey)) removals.push({ edition: issue.edition, cardKey: link.cardKey });
    }
    for (const d of decisions) {
      if (d.action !== "MATCH" || d.data?.addCitation === true) continue;
      const match = records.get(d.canonicalId) ?? scheduled.get(d.canonicalId);
      if (!match || match.date.slice(0, 10) !== d.verifiedAnnouncementDate || !hasSource(match, d.verificationSourceUrl!)) {
        throw new Error(`Reviewed evidence conflicts with ${d.edition}/${d.cardKey}`);
      }
    }
    selectionApprovals[issue.edition] = approval;
    proposal.issues.push(issue);
    proposal.decisions.push(...decisions);
  }
  return { proposal, selectionApprovals, removals, editionCount: selections.length, cardCount: selections.reduce((n, s) => n + s.cards.length, 0), dealCount: ids.size };
}

export function reviewedWeeklyProposal(plan: WeeklyPlan, expectedHash: string, reviewer: string) {
  if (!reviewer.trim() || !expectedHash || digest(plan) !== expectedHash) throw new Error("Review is missing or the weekly plan changed. Refresh the review.");
  return validateApprovedProposal({
    ...plan.proposal,
    decisions: plan.proposal.decisions.map(d => {
      const basis = plan.selectionApprovals[d.edition];
      if (!basis) throw new Error(`Missing editorial approval for ${d.edition}`);
      return { ...d, approved: true, reviewer, evidence: `${d.evidence} [Selection approval · ${basis} · ${d.edition}]` };
    }),
  });
}
