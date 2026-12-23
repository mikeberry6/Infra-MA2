# Weekly briefing → Deal Tape

The final published email is the owner’s approval of the deal selections. Apply that standing instruction to every future published issue without asking for the same editorial approval again. Its corresponding website rows supply the buyer, seller, announcement status, structure and terms that the email alone cannot reliably determine. Only editions accepted by the website’s publication rules participate. Weekly entries stay separate from seeds, research candidates and the historical backfill.

## Publish an edition

1. Complete editorial review and the applicable chart approvals. Keep `data-deal-id` stable when reordering. Supply a valid `data-announcement-date`, `data-region` and a Source link for every card. Verify sector counts.
2. Carry forward the selected research rows. If a starter is useful, run `npm run briefings:prepare -- --edition YYYY-MM-DD`. It writes a private `tmp/briefing-deals/weekly/YYYY-MM-DD.selected.json` without overwriting an existing draft. Each starter row begins as `BLOCK`. Keep unpublished materials and investor evidence logs out of the public handoff.
3. Finalize the publication using the reviewed array of selected rows. This updates only that edition in the publication inventory and saves its decisions without a database connection. Other dated drafts stay out of the inventory.

```sh
npm run briefings:prepare -- --edition YYYY-MM-DD --rows tmp/briefing-deals/weekly/YYYY-MM-DD.selected.json
npm run briefings:check
```

4. Include the final HTML, `audits/briefing-deals/archive.json`, `audits/briefing-deals/weekly/YYYY-MM-DD.json` and any chart approvals in the normal publication PR. The required test suite rejects uncovered cards, research-only fields, unresolved classifications and stale email hashes.
5. After merge, **Weekly Deal Tape** compares the published archive to production read-only. When changes exist, its summary and downloadable JSON show the exact rows and removed links. The existing protected `production` approval covers the database write for this specific list. The job verifies the actual production reviewer, confirms the publication revision and database snapshot, imports once, refreshes caches and checks the entire archive again. A separate browser job opens each changed edition and checks the filtered count and every deal ID, including subsequent pages. An unchanged archive with full coverage requires no write or approval.

### Selected rows

Use one decision per final card. See [November 14](../../audits/briefing-deals/weekly/2026-11-14.json) for new records and [December 5](../../audits/briefing-deals/weekly/2026-12-05.json) for a recap. The [December 22 owner approval](../../audits/briefing-deals/owner-approval-2026-12-22.json) identifies the exact six issues and their website records. Future editions use the verified published email as their approval. The comparison records this separately from the identity of the protected production reviewer.

- **CREATE** requires `cardKey`, `action`, `evidence` and `record`. Supply exactly the [24 website fields](../../src/modules/imports/contracts.ts) including a stable `legacyId`, verified disclosure date and HTTP(S) source matching the email. Keep full party names separated by ` / `. Use `N/A` where there is no seller, and distinguish an undisclosed seller. Preserve qualified terms. Project cost is separate from enterprise value. Use `Closed` for newly disclosed closings.
- **MATCH** requires `cardKey`, `action`, `evidence`, `canonicalId` and `canonicalTarget`. It reuses a published deal or another card’s new record in the same run. The date and source must agree. A reviewed additional source requires `addCitation: true` and `sourceName`. The original primary citation stays in place.
- **BLOCK** holds incomplete work outside publication. No insertion, field overwrite or automatic draft promotion occurs. For a known different agreement sharing a source or a near-date target, supply the other confirmed ID in `distinctFrom` and explain the distinction in `evidence`. A shared issuer, local card key or source alone cannot establish identity.
- Use `mappingNote` for any approved difference between the email and tracker’s region or sector. If no supported deal type fits, preserve the exact email transaction type in `keyHighlights` as `Transaction structure · <type>`, set `category` to `[]` and explain the mapping. This label appears in filtering and deal details without assigning an unsupported activity or ownership percentage. Standard admin imports still require a supported category.
- Review the actual financial counterparties. Maintain the shared manager aliases, operating-company exclusions and table abbreviations. A portfolio company’s acquisition alone cannot establish direct ownership by its sponsor. New participant names use bare `OTHER` organizations. Earlier imports stored some already disclosed names as `DRAFT` placeholders. Only an exact name already displayed on a published deal can reuse a bare placeholder. The weekly path cannot change or publish an existing private organization.

## Corrections and recovery

A new finalized email automatically includes any missed editions. Use `briefings:prepare` to bind a corrected email to its rows. Obtain explicit authorization before changing historical issues or their approved records. An omitted card removes its membership only. Published deal terms, historical IDs and other editions remain intact. A changed identity, competing record, private draft, invalid link, removed issue or unsupported mapping requires individual reconciliation. Use the authorized manual review route for changes to existing deal facts or duplicate mergers.

The first 38 editions use their existing owner-approved decisions. The weekly process never replays historical merger, publication or creation flags. The owner approved 150 appearances across 113 transactions from November 14 through December 19, including Transportation / Europe for Logoplaste. The December 5 edition includes 37 repeats. The historical `weekly-briefing-canonical.json` seed remains frozen.

Production uses the established database guards, the production environment and `FUND_REFRESH_REVALIDATE_TOKEN`. No migration or seed runs in the weekly job. A changed snapshot stops the apply. Re-run **Weekly Deal Tape** on the latest protected `main` for a fresh comparison. If a write committed but cache invalidation failed, re-run the failed job with the same reviewed fingerprint. The transaction receipt allows cache recovery without replaying the import. If only the browser check failed, verify the matching automatic deployment and retry just that check.

## Local verification

Use Node 24, npm 11 and an isolated loopback test database. The commands below are read-only. The browser check accepts the canonical public origin or loopback and defaults to all published editions. Supply `--editions YYYY-MM-DD,YYYY-MM-DD` for a limited check.

```sh
npm run typecheck:briefings
npm test -- scripts/briefing-deals
npm run briefings:plan -- --target local
npm run briefings:verify -- --origin http://127.0.0.1:3000
```

For an authorized local test apply, first inspect `tmp/briefing-deals/weekly/review.md` and `review.json`. Use `npm run briefings:sync -- --target local --expected-hash REVIEW_HASH --reviewed-by REVIEWER`. Re-run the comparison to verify zero pending changes.

## Existing operator workflow

The separate **Reviewed Briefing Deal Import** workflow remains available for exceptional manual resolutions.

### Archive inventory

`npm run briefings:inventory` rebuilds only the HTML inventory. Use `briefings:prepare` for a new publication. Tests require it to match every published card, so later editorial changes require regeneration. New issue files should include `data-deal-id`, `data-announcement-date`, `data-region`, and `data-weekly-sector` / `data-weekly-count` attributes. Stable card IDs must survive reordering.

The latest web briefing and email use this finalized inventory and verify its archive hashes. Editions managed by the separate chart approval workflow also require that workflow’s validated approval. A published editorial edition can be read before its database mapping is ready. Its tracker link appears after the published card keys, order, archive hash and deal publication states match the reviewed membership.

### Manual preview and individual review

Use Node 24 and npm 11. Run `npm run briefings:preview -- --env PATH --output tmp/briefing-deals/review.json` against the intended database. `--edition YYYY-MM-DD` scopes the review to one issue. `--transport http` supports read-only Neon snapshots when direct Postgres is unavailable; apply always uses a transactional Postgres connection and checks the snapshot again.

The proposal binds every card to its immutable archive content and database host/name. The companion report lists candidate IDs, their dates, sources and parties. A shared source URL is not sufficient evidence of transaction identity. All decisions start unapproved. A missing source, date, geography, category, status, or uncertain transaction identity requires research. Run `npm run briefings:sources` to capture primary-source metadata; metadata publication dates remain suggestions requiring verification of the actual announcement.

For every row set `approved: true`, `reviewer`, a substantive `evidence` note, `verifiedAnnouncementDate` (YYYY-MM-DD) and `verificationSourceUrl` only after user review. MATCH dates and sources must agree with the existing record; CREATE fields must agree with the verified evidence. Missing verification blocks publication. Choose:

- `MATCH`: set `canonicalId` to an existing deal's legacy ID. Explicit `data.addCitation: true` appends a researched missing citation; `data.publishExisting: true` publishes an approved existing DRAFT/IN_REVIEW record instead of duplicating it. Its richer fields remain untouched; conflicts requiring data edits must be resolved through the existing individual admin edit workflow and the preview regenerated.
- `CREATE`: set a stable canonical legacy ID and supply `data` following the existing deal import contract (title, target, buyer/seller, sector, subsector, region, category array, verified announcement date, overview, country, status and primary source). Preserve disclosed economics in their correct fields; prospective project scale is not enterprise value. Normalize fund names using the site's canonical aliases and update corporate exclusions when appropriate.
- `BLOCK`: unresolved. The entire selected issue cannot apply until every row is reviewed. Scope to another complete issue to proceed independently.

Repeated appearances use the same canonical ID. Use one `CREATE` payload consistently across appearances, or `MATCH` after that deal exists. Run `npm run briefings:validate -- --manifest FILE` to verify completeness and obtain the exact canonical manifest hash. Review the report, existing memberships, and proposed removals when replacing a corrected issue.

### Manual apply and release

The new migration creates only `BriefingIssue`, `BriefingDeal`, their foreign keys, and indexes. Validate it in an isolated database before requesting the protected production schema/data approval required by AGENTS.md. The application detects whether the additive tables exist and preserves the current deal view until they do. The protected apply job stages only this approved migration and records its checksum, without running unrelated pending migrations or cutovers. Do not run a full seed or the code-only promotion workflow.

Local apply requires `--target local` and localhost. Production apply requires the protected production job/approved operator environment, `EXPECTED_DATABASE_HOST`, `EXPECTED_DATABASE_NAME`, `FUND_REFRESH_REVALIDATE_TOKEN`, and the exact confirmation:

```
npm run briefings:apply -- --target production --confirmation APPLY-REVIEWED-BRIEFINGS --manifest FILE --expected-hash SHA256 --output RECEIPT
```

The existing internal revalidation endpoint invalidates all application data, including deals and counts. A preflight must pass before production writes. The transaction locks the importer, rejects stale snapshots, creates only reviewed new records, replaces memberships for reviewed issues, and stores the full approval manifest in `AuditEvent`. Identical manifests return their prior receipt; retry them to recover cache invalidation after a committed import. A changed manifest needs a fresh preview. The receipt is also written locally.

Release code through a scoped PR with the required build and Vercel automatic deployment. The application can deploy before the migration; issue choices appear after the protected schema and reviewed data apply. After the approved apply, verify per-issue membership counts and run `scripts/release-smoke.mjs` against the matching deployment. Test issue filtering on `/tracker?briefing=YYYY-MM-DD`, combined filters, exports as an authorized user, linked drawer dates, and `/weekly-briefing?edition=YYYY-MM-DD`.
