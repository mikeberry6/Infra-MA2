import { config } from "dotenv";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { dirname, join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { digest, editionSchema, issueSchema, loadIssues } from "./archive";
import { planWeeklySync, reviewedWeeklyProposal } from "./plan";
import { applyProposal, checkPublicCounterparties, previousWeeklyReceipt, snapshot } from "./store";
import { validateApplyTarget, validateReadTarget } from "./target";
import { inventoryWithIssue, packetPath, provisionalId, readPublishedSelections, readSelection, weeklyPacket } from "./weekly";
import { productionReviewer, refreshCache, reviewMarkdown } from "./weekly-review";

const [command, ...rest] = process.argv.slice(2);
const { values } = parseArgs({ args: rest, options: {
  edition: { type: "string" }, rows: { type: "string" }, env: { type: "string" },
  output: { type: "string" }, target: { type: "string" }, confirmation: { type: "string" },
  "expected-hash": { type: "string" }, "reviewed-by": { type: "string" },
} });
const output = values.output ?? "tmp/briefing-deals/weekly";
function save(path: string, value: unknown, exclusive = false) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n", { flag: exclusive ? "wx" : "w" });
}

function prepare() {
  const edition = editionSchema.parse(values.edition);
  const [issue] = loadIssues(process.cwd(), edition);
  if (!issue) throw new Error(`Missing email for ${edition}`);
  if (!values.rows) {
    const file = join(output, `${edition}.selected.json`);
    save(file, issue.cards.map(c => ({
      cardKey: c.key, action: "BLOCK", evidence: "",
      record: {
        legacyId: provisionalId(c), title: c.title, target: c.target, buyer: "", seller: "",
        sector: c.sector, subsector: c.subsector, region: c.region, category: [], date: c.announcementDate,
        status: "", description: c.description, targetDescription: "", country: c.country,
        enterpriseValue: null, equityValue: null, stake: null, closingDate: null, assetScale: null,
        valuationMultiple: null, fundVehicle: null, keyHighlights: [`Transaction structure · ${c.transactionType}`],
        sourceName: "", sourceUrl: c.sourceUrl,
      },
    })), true);
    console.log(`Draft website rows for fact checking written to ${file}`);
    return;
  }
  const rows = JSON.parse(readFileSync(values.rows, "utf8"));
  const packet = weeklyPacket.parse({ version: 1, edition, contentHash: issue.contentHash, rows });
  readSelection(issue, packet);
  const archive = "audits/briefing-deals/archive.json";
  const previous = issueSchema.array().parse(JSON.parse(readFileSync(archive, "utf8")).issues);
  save(packetPath(edition), packet);
  save(archive, inventoryWithIssue(previous, issue));
  console.log(`Prepared ${packet.rows.length} decisions with the publication inventory. Database unchanged.`);
}

async function main() {
  if (command === "prepare") return prepare();
  const selections = await readPublishedSelections();
  if (command === "check") {
    console.log(`Validated ${selections.length} published emails and ${selections.flatMap(s => s.cards).length} card decisions.`);
    return;
  }
  if (!["plan", "sync"].includes(command)) throw new Error("Choose prepare, check, plan or sync");
  config({ path: values.env || ".env", quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const production = values.target === "production";
  const applying = command === "sync";
  const targetUrl = applying
    ? validateApplyTarget(url, values.target, process.env, values.confirmation)
    : validateReadTarget(url, values.target, process.env);
  const target = { host: targetUrl.hostname, database: targetUrl.pathname.slice(1) };
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const preview = () => client.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const plan = planWeeklySync(selections, await snapshot(tx), target);
    await checkPublicCounterparties(tx, plan.proposal);
    return plan;
  }, { isolationLevel: "RepeatableRead", maxWait: 30000, timeout: 90000 });

  try {
    const plan = await preview();
    const hash = digest(plan);
    const pending = plan.proposal.issues.length !== 0;
    const totals = { editions: plan.editionCount, cards: plan.cardCount, dealsInEmails: plan.dealCount };
    if (!applying) {
      const { issues, decisions } = plan.proposal;
      save(join(output, "review.json"), { ...totals, hash, issues, decisions, selectionApprovals: plan.selectionApprovals, removals: plan.removals });
      const review = reviewMarkdown(plan);
      writeFileSync(join(output, "review.md"), review);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, review);
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `hash=${hash}\npending=${pending}\neditions=${issues.map(i => i.edition).join(",")}\n`);
      console.log(JSON.stringify({ ...totals, hash, pending, newDeals: decisions.filter(d => d.action === "CREATE").length, linksToSync: decisions.length }));
      return;
    }
    const reviewer = production ? productionReviewer(process.env) : values["reviewed-by"]?.trim();
    const expected = values["expected-hash"];
    if (!expected || !/^[a-f0-9]{64}$/.test(expected) || !reviewer) throw new Error("A reviewed plan hash and reviewer are required");
    const proposal = pending ? reviewedWeeklyProposal(plan, expected, reviewer) : null;
    if (!pending && hash === expected) {
      console.log(JSON.stringify({ ...totals, alreadyApplied: true, verified: true }));
      return;
    }
    const previous = proposal ? null : await previousWeeklyReceipt(client, expected);
    const token = process.env.FUND_REFRESH_REVALIDATE_TOKEN;
    if (production) await refreshCache("GET", token);
    const receipt = proposal ? await applyProposal(client, proposal, digest(proposal), expected) : previous!;
    save(join(output, "receipt.json"), { ...receipt, ...totals, planHash: expected });
    // Re-running a failed post-commit step must refresh caches even when the
    // next comparison correctly reports zero database changes.
    if (production) await refreshCache("POST", token);
    const verified = await preview();
    if (verified.proposal.issues.length) throw new Error("Published issue verification failed after sync");
    const result = { ...receipt, ...totals, planHash: expected, verified: true, cacheRefreshed: production };
    save(join(output, "receipt.json"), result);
    console.log(JSON.stringify(result));
  } finally {
    await client.$disconnect();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Weekly Deal Tape sync failed");
  process.exitCode = 1;
});
