/**
 * Area report numbers. "Typical" means median, so one mansion can't skew it.
 */
export interface Sale { soldPrice: number; listPrice: number; originalListPrice?: number; daysOnMarket: number; sqft?: number }
export interface PeriodData { sales: Sale[]; newListings: number; activeNow: number; priceCuts: number }

export function median(xs: number[]): number | undefined {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const pct = (now?: number, before?: number) =>
  now === undefined || before === undefined || before === 0 ? undefined : (now - before) / before;

export interface AreaReportStats {
  medianPrice?: number; medianPriceChange?: number;
  medianDom?: number; domChangeDays?: number;
  pricePerSqft?: number;
  soldOverAsking?: number;
  activeNow: number; activeChange?: number;
  newListings: number; newListingsChange?: number;
  priceCuts: number; priceCutsChange?: number;
  salesCount: number;
  /** True when there are too few sales to show a typical price. */
  thin: boolean;
}

export const MIN_SALES = 5;

export function areaStats(now: PeriodData, prior: PeriodData): AreaReportStats {
  const prices = now.sales.map((s) => s.soldPrice);
  const thin = prices.length < MIN_SALES;
  const mp = thin ? undefined : median(prices);
  const mpPrior = prior.sales.length >= MIN_SALES ? median(prior.sales.map((s) => s.soldPrice)) : undefined;
  const dom = median(now.sales.map((s) => s.daysOnMarket));
  const domPrior = median(prior.sales.map((s) => s.daysOnMarket));
  const psf = median(now.sales.filter((s) => s.sqft).map((s) => s.soldPrice / (s.sqft as number)));
  return {
    medianPrice: mp, medianPriceChange: pct(mp, mpPrior),
    medianDom: dom, domChangeDays: dom !== undefined && domPrior !== undefined ? dom - domPrior : undefined,
    pricePerSqft: psf === undefined ? undefined : Math.round(psf),
    soldOverAsking: now.sales.length ? now.sales.filter((s) => s.soldPrice > s.listPrice).length / now.sales.length : undefined,
    activeNow: now.activeNow, activeChange: pct(now.activeNow, prior.activeNow),
    newListings: now.newListings, newListingsChange: pct(now.newListings, prior.newListings),
    priceCuts: now.priceCuts, priceCutsChange: pct(now.priceCuts, prior.priceCuts),
    salesCount: now.sales.length, thin,
  };
}

/** One plain sentence for the top of the report. Never claims more than the numbers show. */
export function areaStory(s: AreaReportStats): string {
  const moreSupply = (s.activeChange ?? 0) > 0.05;
  const moreCuts = (s.priceCutsChange ?? 0) > 0.1;
  const slower = (s.domChangeDays ?? 0) >= 3;
  const p = s.medianPriceChange;
  const priceWord = p === undefined ? 'Prices are hard to read with so few sales.'
    : Math.abs(p) < 0.02 ? 'Prices are about where they were.'
    : p > 0 ? 'Prices are up a little.' : 'Prices are down a little.';
  if (moreSupply && (moreCuts || slower)) return `Buyers have a little more room this month. More homes for sale${moreCuts ? ' and more price cuts' : ''}. ${priceWord}`;
  if ((s.activeChange ?? 0) < -0.05 && (s.domChangeDays ?? 0) < 0) return `Sellers have the edge this month. Fewer homes for sale and they're selling faster. ${priceWord}`;
  return `A steady month. ${priceWord}`;
}
