import { digest } from "./archive";
import type { WeeklyPlan } from "./plan";

const cell = (value: unknown) => String(value ?? "").replace(/[\r\n|]/g, " ").replace(/[<>&\[\]*_`\\]/g, s => `&#${s.charCodeAt(0)};`);

export function reviewMarkdown(plan: WeeklyPlan) {
  const { decisions, issues } = plan.proposal;
  const creates = decisions.filter(d => d.action === "CREATE").length;
  const lines = [
    "# Weekly email → Deal Tape", "",
    `${plan.editionCount} published editions · ${plan.cardCount} cards · ${plan.dealCount} distinct transactions`, "",
    `**${creates} new deals, ${decisions.length - creates} existing or repeated appearances, ${plan.removals.length} removed links.**`, "",
    ...(issues.length ? [
      "The owner has approved the deal selections. GitHub’s protected Production approval authorizes only the database changes below. The attached JSON contains the website fields and approval basis. New counterparty names get no sponsor profile.", "",
    ] : ["Every published card is linked. No approval is needed.", ""]),
    `Review fingerprint  ${digest(plan)}`, "",
  ];
  for (const issue of issues) {
    lines.push(`## ${issue.edition} · ${issue.cards.length} cards`, "",
      `Selection approval · ${plan.selectionApprovals[issue.edition]}`, "",
      "| # | Target and source | Disclosure | Tape action | Parties and status | Classification |",
      "| --- | --- | --- | --- | --- | --- |");
    for (const card of issue.cards) {
      const d = decisions.find(v => v.edition === issue.edition && v.cardKey === card.key)!;
      const data = d.data;
      const terms = d.action === "CREATE" ? `${data?.buyer} ← ${data?.seller} · ${data?.status}` : d.evidence;
      const mapped = d.action === "CREATE"
        ? [data?.sector, data?.region, data?.exactStructure || (data?.category as string[]).join(", ")].join(" · ")
        : d.data?.addCitation ? "Keep existing terms and add source" : "Keep existing terms";
      const href = d.verificationSourceUrl!.replace(/\(/g, "%28").replace(/\)/g, "%29");
      lines.push(`| ${card.position} | [${cell(card.target)}](${href}) | ${d.verifiedAnnouncementDate} | ${d.action} · ${cell(d.canonicalId)} | ${cell(terms)} | ${cell(mapped)} |`);
      if (d.action === "CREATE" && (data?.sector !== card.sector || data?.region !== card.region)) {
        lines.push(`| | **Classification** | | | ${cell(card.sector)} · ${cell(card.region)} | ${cell(d.evidence)} |`);
      }
    }
    lines.push("");
  }
  for (const removed of plan.removals) lines.push(`- Remove link only · ${removed.edition} / ${cell(removed.cardKey)}`);
  return lines.join("\n") + "\n";
}

export function productionReviewer(env: NodeJS.ProcessEnv) {
  if (env.GITHUB_ACTIONS !== "true" || env.GITHUB_REF !== "refs/heads/main" ||
    env.GITHUB_WORKFLOW_REF !== `${env.GITHUB_REPOSITORY}/.github/workflows/weekly-deal-tape.yml@refs/heads/main` ||
    !env.GITHUB_REPOSITORY || !/^\d+$/.test(env.GITHUB_RUN_ID ?? "") || !/^[\w-]+$/.test(env.WEEKLY_REVIEWER ?? "")) {
    throw new Error("Use the protected Weekly Deal Tape production review on main");
  }
  return `${env.WEEKLY_REVIEWER} · https://github.com/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
}

export async function refreshCache(method: "GET" | "POST", token?: string) {
  if (!token || !/^[0-9a-f]{64}$/i.test(token)) throw new Error("Missing production cache token");
  const url = "https://infra-ma-2.vercel.app/api/internal/fund-refresh/revalidate";
  let ok = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        method, redirect: "error", headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok && (await response.json())[method === "GET" ? "ready" : "revalidated"] === true) {
        ok = true;
        break;
      }
    } catch { /* A transient edge failure can be retried without replaying the write. */ }
  }
  if (!ok) throw new Error(method === "GET" ? "Cache preflight failed" : "Data committed. Re-run the failed sync job to retry the cache refresh.");
}
