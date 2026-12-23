import { describe, expect, it } from "vitest";
import type { DealListView } from "@/modules/shared/types";
import { deriveFundRanking } from "./DynamicInsightsHero";

function deal(buyer: string, seller = "N/A", category = ["Acquisition (Bolt-On)"]) {
  return {
    buyer, seller, category,
    participants: [
      ...buyer.split(" / ").map(name => ({ role: "BUYER", name })),
      ...seller.split(" / ").map(name => ({ role: "SELLER", name })),
    ],
  } as DealListView;
}

describe("weekly participant roles", () => {
  it("keeps operating companies, joint venture partners and lenders off the fund ranking", () => {
    expect(deriveFundRanking([
      deal("Elgin"), deal("Altus Power", "Arevon"), deal("Sandaya"),
      deal("Revera Energy / Macquarie Capital", "N/A", ["Joint Venture"]),
      deal("U.S. Bank", "N/A", []),
      deal("Undisclosed Buyer", "Buzzard Midstream", ["Sale (Minority Stake)"]),
    ])).toEqual([]);
  });
  it("credits eligible parties only once per activity even when labels and aliases overlap", () => {
    const rows = deriveFundRanking([
      deal("KKR / Diamondback Energy", "Five Point Infrastructure", ["Acquisition (Majority Stake)", "Sale (Majority Stake)"]),
      deal("HarbourVest / HarbourVest Partners / CNP Assurances", "Existing investors", ["Acquisition (Majority Stake)"]),
      deal("Hellenic Innovation & Infrastructure Fund", "Undisclosed Seller", ["Acquisition (Minority Stake)"]),
      deal("CDP Equity", "Asterion / F2i", ["Sale (Minority Stake)"]),
    ]);
    const activities = Object.fromEntries(rows.map(({ name, breakdown }) => [name, breakdown]));
    expect(activities.KKR).toEqual([{ activity: "Acquisition", count: 1 }]);
    expect(activities["Five Point Infrastructure"]).toEqual([{ activity: "Sale", count: 1 }]);
    expect(activities["HarbourVest Partners"]).toEqual([{ activity: "Acquisition", count: 1 }]);
    expect(activities["Hellenic Innovation & Infrastructure Fund"]).toEqual([{ activity: "Acquisition", count: 1 }]);
    expect(activities["Asterion Industrial Partners"]).toEqual([{ activity: "Sale", count: 1 }]);
  });
});
