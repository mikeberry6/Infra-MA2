import type { Metadata } from "next";
import { Download, ExternalLink, FileText } from "lucide-react";
import { DatabaseIntelligenceHeader } from "@/components/shared/DatabaseIntelligenceHeader";

export const metadata: Metadata = {
  title: "Custom requests",
  description: "Browse presentations, research briefs, and reference tables prepared for custom requests.",
};

const ONE_OFF_REQUESTS = [
  {
    title: "2026 global infrastructure investment profiles",
    description:
      "256 deals disclosed through December 17, including 96 in North America. The index groups targets by subsector and region, links to one-page profiles and flags four deals pending verification.",
    href: "/one-off-requests/2026-Global-Infrastructure-Investment-Profiles.pdf",
    format: "PDF",
    date: "Dec 2026",
  },
  {
    title: "2026 global infrastructure deal book",
    description:
      "597 direct fund investments and 129 institutional deals disclosed through December 17, 2026, grouped by sector and subsector. Each entry includes the buyer and location.",
    href: "/one-off-requests/Global-Direct-Infrastructure-2026.pdf",
    format: "PDF",
    date: "Dec 2026",
  },
  {
    title: "2026 North American infrastructure deal book",
    description:
      "90 deals through December 11, 2026, grouped by sector and subsector. Each entry lists the target, acquirer, disclosure date and business description.",
    href: "/one-off-requests/NA_Infrastructure_2026_Deal_Book.pdf",
    format: "PDF",
    date: "Dec 2026",
  },
  {
    title: "2027 waste & environmental services conferences",
    description:
      "Eight industry conferences and eight investment banking conferences ranked by relevance, with months, organizers and a short description of each.",
    href: "/one-off-requests/2027-waste-environmental-services-conferences.html",
    format: "Outlook HTML",
    date: "Dec 2026",
  },
  {
    title: "Infrastructure continuation vehicle portfolio tombstones",
    description:
      "37 North American investments across four infrastructure managers, with 10 high-priority continuation vehicle candidates highlighted.",
    href: "/one-off-requests/infrastructure-cv-portfolio-tombstones.pptx",
    format: "PowerPoint",
    date: "Dec 2026",
    download: true,
  },
  {
    title: "Weekly Infrastructure M&A Briefing — November 21–27, 2026",
    description:
      "Infrastructure sponsor transactions for the week, with year-to-date deal counts by sector and region.",
    href: "/one-off-requests/weekly-briefing-2026-11-28.html",
    format: "Outlook HTML",
    date: "Nov 2026",
  },
  {
    title: "Montauk Renewables maintenance capex",
    description:
      "Five years of quarterly disclosures, management’s explanation of sustaining and expansion spending, and the effect on EBITDA-based valuation. Includes the sourcebook.",
    href: "/one-off-requests/montauk-maintenance-capex.html",
    format: "Research brief + PDF",
    date: "Nov 2026",
  },
  {
    title: "Email Design Gallery",
    description:
      "Compare three weekly briefing layouts, explore twelve annotated email designs, and copy a published edition into Outlook.",
    href: "/one-off-requests/email-design-gallery",
    format: "Outlook HTML",
    date: "Nov 2026",
  },
  {
    title: "Format",
    description:
      "Editable PowerPoint template with a six-column chart, a metrics table, and four sections for quarterly commentary.",
    href: "/one-off-requests/format.pptx",
    format: "PowerPoint",
    date: "Nov 2026",
    download: true,
  },
  {
    title: "Logo format",
    description:
      "Editable infrastructure logo landscape with sector and subsector groupings, deal counts, and acquirer labels.",
    href: "/one-off-requests/logo format.pptx",
    format: "PowerPoint",
    date: "Nov 2026",
    download: true,
  },
  {
    title: "PortCo format",
    description:
      "Editable North American infrastructure portfolio slides covering Vauban, InfraRed, and Ares, with corporate logos, investment dates, and fund labels.",
    href: "/one-off-requests/portco-format.pptx",
    format: "PowerPoint",
    date: "Nov 2026",
    download: true,
  },
  {
    title: "North American waste portfolio companies",
    description:
      "Infrastructure firms and their North American waste portfolio companies, with investment years and one-click Outlook copying.",
    href: "/one-off-requests/north-american-waste-portfolio-companies.html",
    format: "Outlook HTML",
    date: "Oct 2026",
  },
  {
    title: "Table format — Word",
    description:
      "Editable Word table with initials-only headers, bullet-and-bracket placeholders, and the weekly briefing color palette.",
    href: "/one-off-requests/table-format.docx",
    format: "Word",
    date: "Oct 2026",
    download: true,
  },
  {
    title: "Table format",
    description:
      "Editable sell-side process status table with first-letter-only placeholders, Merriweather Black headers, and Roboto body text.",
    href: "/one-off-requests/table-format.pptx",
    format: "PowerPoint",
    date: "Oct 2026",
    download: true,
  },
  {
    title: "Planning format",
    description:
      "Editable portrait planning-responsibilities table with first-letter-only placeholders, true PowerPoint bullets, and space for a title and margins.",
    href: "/one-off-requests/Planning format.pptx",
    format: "PowerPoint",
    date: "Oct 2026",
    download: true,
  },
  {
    title: "Agenda format",
    description:
      "Editable Word agenda with initials-only text and the weekly briefing color palette.",
    href: "/one-off-requests/agenda format.docx",
    format: "Word",
    date: "Oct 2026",
    download: true,
  },
  {
    title: "Calendar format",
    description:
      "Editable October 2026 slide with three milestone calendars and initials-only text outside the calendars.",
    href: "/one-off-requests/calendar format.pptx",
    format: "PowerPoint",
    date: "Oct 2026",
    download: true,
  },
  {
    title: "Divider format",
    description:
      "Editable section divider with the Guggenheim logo and three fillable text fields retaining the initials P, F, and S.",
    href: "/one-off-requests/divider format.pdf",
    format: "Editable PDF",
    date: "Sep 2026",
    download: true,
  },
  {
    title: "Formatted Slides",
    description:
      "Three-slide Rio Tinto PowerPoint covering Pilbara Power, Canada Power, and BC Works, with asset profiles and maps.",
    href: "/one-off-requests/formatted-slides.pptx",
    format: "PowerPoint",
    date: "Sep 2026",
    download: true,
  },
  {
    title: "Rio Tinto Infrastructure Monetization",
    description:
      "Pilbara and Canadian power infrastructure monetization note covering scope, rationale, the proposed minority structure, and the process outlook.",
    href: "/one-off-requests/rio-tinto-infrastructure-monetization.html",
    format: "Outlook HTML",
    date: "Sep 2026",
  },
  {
    title: "CRA growth questions",
    description:
      "60 due-diligence questions across six CRA growth areas, with priority questions bolded. Copy into Outlook in 10pt Arial.",
    href: "/one-off-requests/recycling-businesses-by-material-stream-outlook.html",
    format: "Outlook HTML",
    date: "Sep 2026",
  },
  {
    title: "Slide format",
    description:
      "Editable Rio Tinto slide format with initials-only text, accompanied by the complete source copy on the webpage.",
    href: "/one-off-requests/slide-format",
    format: "PowerPoint + text",
    date: "Sep 2026",
  },
  {
    title: "Weekly process update — agenda and process calendar",
    description:
      "Editable two-slide PowerPoint with an agenda, milestone calendars, process windows, workstream shading, key dates, and holiday markers.",
    href: "/one-off-requests/weekly-process-update-aug-sep-2026.pptx",
    format: "PowerPoint",
    date: "Aug 2026",
    download: true,
  },
  {
    title: "Word format",
    description:
      "Editable one-page Word agenda with initials-only text treatment and CRA branding removed.",
    href: "/one-off-requests/word-format.docx",
    format: "Word",
    date: "Aug 2026",
    download: true,
  },
  {
    title: "IB & PE reusable icon library",
    description:
      "420 reusable icons across 14 investment-banking and private-equity categories, with PowerPoint-compatible transparent PNG fallbacks.",
    href: "/one-off-requests/ib-pe-reusable-icon-library.pptx",
    format: "PowerPoint",
    date: "Aug 2026",
    download: true,
  },
  {
    title: "Rio Tinto infrastructure overview",
    description:
      "Succinct overview of Rio Tinto's core infrastructure assets, potential monetization perimeter, transaction structure, and current status.",
    href: "/one-off-requests/rio-tinto-infrastructure-overview.html",
    format: "Outlook HTML",
    date: "Aug 2026",
  },
  {
    title: "Company X data cube — Outlook summary",
    description:
      "Succinct, copy-friendly overview of the two data cubes and the main fields for all six datasets.",
    href: "/one-off-requests/company-x-data-cube-outlook-summary.html",
    format: "Outlook HTML",
    date: "Aug 2026",
  },
  {
    title: "Company X data cube — dataset index 01–06",
    description:
      "Copy-friendly data specification covering customer and site master, contracts, churn and retention, asset master, monthly operating data, and fleet utilization.",
    href: "/one-off-requests/company-x-data-cube-dataset-index-01-06.html",
    format: "Outlook HTML",
    date: "Aug 2026",
  },
  {
    title: "Data slides",
    description:
      "CRA Data Cube and Index templates, including the replacement-icons reference page.",
    href: "/one-off-requests/data-slides.pptx",
    format: "PowerPoint",
    date: "Aug 2026",
    download: true,
  },
  {
    title: "Data format",
    description:
      "Customer and site master data-format presentation, preserved as the supplied PowerPoint and available as a direct download.",
    href: "/one-off-requests/data-format.pptx",
    format: "PowerPoint",
    date: "Aug 2026",
    download: true,
  },
  {
    title: "Company X customer & site master — slide text",
    description:
      "Copy-friendly text from the latest chat response, with company references updated to Company X.",
    href: "/one-off-requests/company-x-customer-site-master-text.html",
    format: "Outlook HTML",
    date: "Aug 2026",
  },
  {
    title: "CIM table of contents — box format",
    description: "Box format",
    href: "/one-off-requests/box-format.pptx",
    format: "PowerPoint",
    date: "Aug 2026",
    download: true,
  },
  {
    title: "Pre-launch workstream — timeline format",
    description: "Timeline format",
    href: "/one-off-requests/timeline-format.pptx",
    format: "PowerPoint",
    date: "Aug 2026",
    download: true,
  },
  {
    title: "Company X illustrative CIM table of contents",
    description:
      "Outlook-friendly confidential information memorandum outline with nine numbered sections and one-click copying.",
    href: "/one-off-requests/company-x-illustrative-cim-table-of-contents.html",
    format: "Outlook HTML",
    date: "Aug 2026",
  },
  {
    title: "U.S. bottleless water cooler market",
    description:
      "Market-size overview and competitor taxonomy covering dedicated POU platforms, regional operators, service bundlers, dealer networks, and hardware alternatives.",
    href: "/one-off-requests/us-bottleless-water-cooler-market-outlook.html",
    format: "Outlook HTML",
    date: "Jul 2026",
  },
  {
    title: "TEN 2026 specialized fleet disclosure guide",
    description:
      "BamSEC reading list focused on TEN's LNG carriers and DP2 shuttle tankers, with priority pages, slides, and Q&A.",
    href: "/one-off-requests/ten-2026-specialized-fleet-disclosures-outlook.html",
    format: "Outlook HTML",
    date: "Jul 2026",
  },
  {
    title: "TEN 2026 business disclosure guide",
    description:
      "BamSEC reading list for TEN's Q1 2026 release, presentation and call transcript, with priority sections and slides.",
    href: "/one-off-requests/ten-2026-business-disclosures-outlook.html",
    format: "Outlook HTML",
    date: "Jul 2026",
  },
  {
    title: "Operating benchmark source compendium - full evidence archive",
    description:
      "Full provenance pack with five research reports, a 35-metric and 19-business evidence audit, and final briefs that repeat every comp-derived input on the relevant company page.",
    href: "/one-off-requests/operating-benchmark-two-pagers/operating-benchmark-source-compendium.pdf",
    format: "PDF",
    date: "Jul 2026",
  },
  {
    title: "Operating benchmark two-page briefs - combined pack",
    description:
      "Ten-page review pack covering five subverticals; comp-derived inputs appear in each company profile and unsupported estimates use first-principles directional frameworks.",
    href: "/one-off-requests/operating-benchmark-two-pagers/all-subverticals-two-page-briefs.pdf",
    format: "PDF",
    date: "Jul 2026",
  },
  {
    title: "Home Comfort operating benchmark",
    description:
      "Two-page brief with metric rationales and supporting business profiles for Reliance Home Comfort and Enercare.",
    href: "/one-off-requests/operating-benchmark-two-pagers/01-home-comfort-two-page-brief.pdf",
    format: "PDF",
    date: "Jul 2026",
  },
  {
    title: "Point-of-Use Water operating benchmark",
    description:
      "Two-page brief with metric rationales and supporting business profiles for AquaVenture Holdings / Quench and Primo Water.",
    href: "/one-off-requests/operating-benchmark-two-pagers/02-point-of-use-water-two-page-brief.pdf",
    format: "PDF",
    date: "Jul 2026",
  },
  {
    title: "Submetering operating benchmark",
    description:
      "Two-page brief covering benchmark economics and six building-submetering, billing, and meter-asset businesses.",
    href: "/one-off-requests/operating-benchmark-two-pagers/03-submetering-two-page-brief.pdf",
    format: "PDF",
    date: "Jul 2026",
  },
  {
    title: "Liquid Environmental Services operating benchmark",
    description:
      "Two-page brief preserving separate onsite-system and route-processing archetypes across four businesses.",
    href: "/one-off-requests/operating-benchmark-two-pagers/04-liquid-environmental-services-two-page-brief.pdf",
    format: "PDF",
    date: "Jul 2026",
  },
  {
    title: "Transportation Solutions operating benchmark",
    description:
      "Two-page brief covering railcar, locomotive, airport ground-support equipment, and yard-logistics archetypes.",
    href: "/one-off-requests/operating-benchmark-two-pagers/05-transportation-solutions-two-page-brief.pdf",
    format: "PDF",
    date: "Jul 2026",
  },
  {
    title: "Comparable sector assessment",
    description:
      "Plain Arial comparability analysis covering six customer-site equipment and infrastructure-services sectors.",
    href: "/one-off-requests/comparable-sector-assessment-outlook.html",
    format: "Outlook HTML",
    date: "Jul 2026",
  },
  {
    title: "Waste and asset-intensive rental transaction multiples",
    description:
      "Plain Arial sector list with selected transaction multiples and one-click Outlook copying.",
    href: "/one-off-requests/waste-transaction-multiples-outlook.html",
    format: "Outlook HTML",
    date: "Jul 2026",
  },
  {
    title: "Waste & ES and rental infrastructure manager tiers",
    description:
      "Plain Arial bullet list of tiered infrastructure-manager transaction experience with one-click Outlook copying.",
    href: "/one-off-requests/waste-es-rental-infrastructure-manager-tiers-outlook.html",
    format: "Outlook HTML",
    date: "Jul 2026",
  },
  {
    title: "Customer-site equipment comp universe email table",
    description:
      "Outlook-friendly HTML table using the Guggenheim purple and gold email palette.",
    href: "/one-off-requests/customer-site-equipment-comp-universe-email-table.html",
    format: "Outlook HTML",
    date: "Jul 2026",
  },
  {
    title: "Q1 2026 Infrastructure Quarterly Email",
    description:
      "Professional Guggenheim infrastructure quarterly formatted for direct Chrome-to-Outlook pasting.",
    href: "/email-format/2026-q2-infrastructure-quarterly.html",
    format: "Outlook HTML",
    date: "Apr 2026",
  },
];

export default function OneOffRequestsPage() {
  return (
    <div className="mx-auto max-w-[900px] px-4 sm:px-6 py-8 sm:py-10">
      <DatabaseIntelligenceHeader
        eyebrow="Reusable outputs"
        title="Custom requests"
        summary="Presentations, research briefs, and reference tables prepared for custom requests."
        metrics={[
          {
            label: "Items",
            value: ONE_OFF_REQUESTS.length.toLocaleString(),
            detail: "Available now",
            color: "var(--accent)",
          },
          {
            label: "Primary format",
            value: "Word + PPT + PDF + HTML",
            detail: "Editable, review, and Outlook",
            color: "#442142",
          },
          {
            label: "Latest",
            value: ONE_OFF_REQUESTS[0].date,
            detail: "Most recent request",
            color: "#B4A87D",
          },
        ]}
      />

      <div className="space-y-2">
        {ONE_OFF_REQUESTS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            download={item.download ? item.href.split("/").pop() : undefined}
            className="block surface px-4 py-3 transition-colors hover:bg-[var(--bg-subtle)] group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)]"
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 type-micro font-medium text-[var(--text-secondary)]">
                <FileText className="h-3 w-3 text-[#442142]" />
                {item.format}
              </span>
              <span className="type-micro">· {item.date}</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="type-row-title transition-colors group-hover:text-[var(--accent)]">
                  {item.title}
                </h2>
                <p className="type-meta mt-1">{item.description}</p>
              </div>
              {item.download ? (
                <Download className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)] transition-colors group-hover:text-[var(--accent)]" />
              ) : (
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)] transition-colors group-hover:text-[var(--accent)]" />
              )}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
