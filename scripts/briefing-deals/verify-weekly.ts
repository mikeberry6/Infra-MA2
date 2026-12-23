import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { chromium, expect, type Page } from "@playwright/test";
import { editionSchema } from "./archive";
import { readPublishedSelections, type Selection } from "./weekly";

const live = "https://infra-ma-2.vercel.app";
const { values } = parseArgs({ options: { origin: { type: "string" }, editions: { type: "string" } } });

async function verify(page: Page, selection: Selection) {
  const { issue, cards } = selection;
  const edition = issue.edition;
  const result = await page.goto(`/weekly-briefing?edition=${edition}`, { waitUntil: "domcontentloaded" });
  if (!result?.ok()) throw new Error(`Edition ${edition} is unavailable`);
  const article = page.locator(`[data-briefing-edition="${edition}"]`);
  await expect(article).toHaveAttribute("data-briefing-deal-list", "verified");
  const link = article.getByRole("link", { name: "View these deals", exact: true }).first();
  const href = `/tracker?briefing=${edition}&via=briefing`;
  await expect(link).toHaveAttribute("href", href);
  await link.click();
  await expect(page).toHaveURL(new URL(href, page.url()).href);

  // The tracker can first render the unfiltered list before reading the URL.
  // Check the hydrated count and actual record IDs, across page boundaries.
  await expect(page.locator('[aria-label="Deal count"]')).toHaveText(
    new RegExp(`^${cards.length} of [0-9,]+ deals?$`), { timeout: 15000 },
  );
  const recordLinks = page.locator('tbody tr:visible a[href*="focus="]');
  const seen: string[] = [];
  while (seen.length < cards.length) {
    await expect(recordLinks.first()).toBeVisible();
    const ids = await recordLinks.evaluateAll(links => links.map(link =>
      new URL((link as HTMLAnchorElement).href).searchParams.get("focus") ?? ""));
    if (ids.some(id => !id || seen.includes(id))) throw new Error(`Duplicate or missing link in ${edition}`);
    seen.push(...ids);
    if (seen.length < cards.length) {
      const first = await recordLinks.first().getAttribute("href");
      await page.getByRole("button", { name: "Next page", exact: true }).last().click();
      await expect(recordLinks.first()).not.toHaveAttribute("href", first!);
    }
  }
  expect(seen.sort()).toEqual(cards.map(c => c.canonicalId).sort());
  console.log(`Verified ${edition} · ${seen.length} deal links`);
}

async function main() {
  const origin = values.origin;
  if (!origin || (origin !== live && !/^http:\/\/(?:127\.0\.0\.1|localhost):[0-9]+$/.test(origin))) {
    throw new Error("Supply the canonical public origin or a local test origin");
  }
  const catalog = await readPublishedSelections();
  const requested = values.editions?.split(",").map(e => editionSchema.parse(e)) ?? catalog.map(s => s.issue.edition);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      baseURL: origin, extraHTTPHeaders: { DNT: "1" }, reducedMotion: "reduce", viewport: { width: 1440, height: 900 },
    });
    // Keep automated checks out of the site's reader metrics. This public
    // smoke test uses no credentials and only needs same-origin reads.
    await page.addInitScript(() => Object.defineProperty(navigator, "doNotTrack", { value: "1" }));
    await page.route("**/*", route => {
      const request = route.request();
      return new URL(request.url()).origin === origin && ["GET", "HEAD"].includes(request.method())
        ? route.continue() : route.abort();
    });
    const deadline = Date.now() + (origin === live ? 300_000 : 0);
    for (const edition of requested) {
      const selection = catalog.find(s => s.issue.edition === edition);
      if (!selection) throw new Error(`Unpublished edition ${edition}`);
      for (;;) {
        try { await verify(page, selection); break; }
        catch (error) {
          if (Date.now() >= deadline) throw error;
          console.log(`Waiting for the public pages for ${edition} to reflect the publication`);
          await delay(15000);
        }
      }
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Publication check failed"); process.exitCode = 1; });
