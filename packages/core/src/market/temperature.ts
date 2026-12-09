/**
 * Area market statistics from feed listings (Homebot's "market temperature").
 *
 * Sales-to-new-listings ratio (SNLR): CREA's recent releases describe readings
 * roughly between 45% and 65% as balanced; below = buyer's market, above =
 * seller's market. Older sources use 40-60%, so thresholds are configurable.
 */

import type { ListingRecord } from '../feeds/reso.js';

export type MarketTemperature = 'buyers' | 'balanced' | 'sellers';

export interface AreaStats {
  newListings: number;
  sales: number;
  snlr: number | null;
  temperature: MarketTemperature | null;
  activeListings: number;
  monthsOfInventory: number | null;
  medianSaleToList: number | null;
  medianSoldPrice: number | null;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export function classifySnlr(snlr: number, buyersBelow = 0.45, sellersAbove = 0.65): MarketTemperature {
  if (snlr < buyersBelow) return 'buyers';
  if (snlr > sellersAbove) return 'sellers';
  return 'balanced';
}

/**
 * @param listings sale listings (not leases) in the area, any status
 * @param from inclusive ISO date; @param to inclusive ISO date
 */
export function areaMarketStats(
  listings: ListingRecord[],
  from: string,
  to: string,
  thresholds: { buyersBelow?: number; sellersAbove?: number } = {},
): AreaStats {
  const inRange = (d: string | null) => !!d && d >= from && d <= to;
  const sale = listings.filter((l) => l.transactionType !== 'lease');
  const newListings = sale.filter((l) => inRange(l.listDate)).length;
  const sold = sale.filter((l) => l.status === 'sold' && inRange(l.closingDate));
  const active = sale.filter((l) => l.status === 'active').length;

  const months = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / (30.44 * 86_400_000)));
  const salesPerMonth = sold.length / months;
  const snlr = newListings > 0 ? sold.length / newListings : null;

  return {
    newListings,
    sales: sold.length,
    snlr,
    temperature: snlr == null ? null : classifySnlr(snlr, thresholds.buyersBelow, thresholds.sellersAbove),
    activeListings: active,
    monthsOfInventory: salesPerMonth > 0 ? active / salesPerMonth : null,
    medianSaleToList: median(sold.filter((l) => l.listPrice && l.soldPrice).map((l) => l.soldPrice! / l.listPrice!)),
    medianSoldPrice: median(sold.filter((l) => l.soldPrice).map((l) => l.soldPrice!)),
  };
}
