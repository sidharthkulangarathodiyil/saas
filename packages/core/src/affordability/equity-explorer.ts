/**
 * Equity Explorer (Homebot-style), Canadian rules:
 * - Refinance (cash-out): total mortgage up to 80% of value.
 * - HELOC: combined mortgage + HELOC up to 80% of value, and the revolving
 *   HELOC portion itself capped at 65% of value (OSFI Guideline B-20).
 * - Move-up: net proceeds after selling costs become the next down payment;
 *   purchasing power then sets the next price range.
 * - Penalties: selling or switching at maturity is normally penalty-free;
 *   before maturity a prepayment penalty applies (amount unknown without
 *   the lender's figures, so we flag it rather than guess).
 *
 * Informational only; routes to the agent and a licensed mortgage professional.
 */

import { maxPurchasePrice, ontarioLandTransferTax, type AffordabilityInput, type AffordabilityResult } from './purchasing-power.js';

export interface EquityOptionsInput {
  value: number;
  mortgageBalance: number;
  /** Months until maturity (negative or 0 = at/after maturity). */
  monthsToMaturity: number | null;
  sellingCostRate?: number;     // commission + taxes, as share of price
  legalAndMoving?: number;
}

export interface EquityOptions {
  cashOutRefinanceMax: number;
  helocLimit: number;
  netSaleProceeds: number;
  penaltyFreeNow: boolean;
  penaltyNote: string;
}

export function equityOptions(i: EquityOptionsInput): EquityOptions {
  const sellingCostRate = i.sellingCostRate ?? 0.05;
  const legalAndMoving = i.legalAndMoving ?? 4_000;
  const penaltyFreeNow = i.monthsToMaturity != null && i.monthsToMaturity <= 0;
  return {
    cashOutRefinanceMax: Math.max(0, 0.8 * i.value - i.mortgageBalance),
    helocLimit: Math.max(0, Math.min(0.65 * i.value, 0.8 * i.value - i.mortgageBalance)),
    netSaleProceeds: Math.max(0, i.value - i.mortgageBalance - i.value * sellingCostRate - legalAndMoving),
    penaltyFreeNow,
    penaltyNote: penaltyFreeNow
      ? 'At maturity: selling or switching is normally penalty-free.'
      : i.monthsToMaturity == null
        ? 'Maturity unknown; a prepayment penalty may apply before maturity.'
        : `About ${i.monthsToMaturity} months to maturity; selling earlier usually means a prepayment penalty (ask the lender for the exact figure).`,
  };
}

export interface MoveUpInput extends Omit<AffordabilityInput, 'cashAvailable' | 'closingCosts'> {
  equity: EquityOptionsInput;
  extraSavings?: number;
  province: string;
  /** Other buying costs (legal, inspection, adjustments). */
  otherClosingCosts?: number;
}

export interface MoveUpResult extends AffordabilityResult {
  cashFromSale: number;
  landTransferTaxIncluded: boolean;
  note: string;
}

export function moveUpPower(i: MoveUpInput): MoveUpResult | null {
  const opts = equityOptions(i.equity);
  const cash = opts.netSaleProceeds + (i.extraSavings ?? 0);
  const other = i.otherClosingCosts ?? 2_500;
  const isOntario = i.province.toUpperCase() === 'ON';
  const { equity: _e, extraSavings: _s, province: _p, otherClosingCosts: _o, ...rest } = i;
  const r = maxPurchasePrice({
    ...rest,
    cashAvailable: cash,
    closingCosts: (p) => other + (isOntario ? ontarioLandTransferTax(p) : 0),
  });
  if (!r) return null;
  return {
    ...r,
    cashFromSale: opts.netSaleProceeds,
    landTransferTaxIncluded: isOntario,
    note: isOntario
      ? 'Includes Ontario land transfer tax; excludes the Toronto municipal tax (add for Toronto purchases).'
      : 'Provincial land transfer tax not included for this province yet.',
  };
}
