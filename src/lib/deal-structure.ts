import type { DealListView } from "@/modules/shared/types";

export const STRUCTURE_PREFIX = "Transaction structure · ";

// Some disclosed structures have no equivalent in DealCategory. Keep them
// searchable without inventing a stake or changing activity attribution.
export function reportedStructure(highlights: readonly string[] = []) {
  return highlights.find(h => h.startsWith(STRUCTURE_PREFIX))?.slice(STRUCTURE_PREFIX.length).trim() || undefined;
}

export function dealTypeLabels(deal: Pick<DealListView, "category" | "transactionStructure">) {
  return !deal.category.length && deal.transactionStructure ? [deal.transactionStructure] : deal.category;
}

export function dealTypeOptions(categories: readonly string[], deals: DealListView[]) {
  const structures = new Set(deals.flatMap(d => d.transactionStructure ? [d.transactionStructure] : []));
  return [...new Set([...categories, ...[...structures].sort()])];
}
