// ============================================================================
// Pure pricing math — mirrors server/lib/domain.ts so the cart can display
// the same numbers the server will later recompute (and charge) on POST.
// ============================================================================

import type { OrderLine, PriceTier } from '../types.ts'

export const TAX_RATE = 0.15

export function tierPrice(tiers: PriceTier[], quantity: number): number {
  const eligible = tiers.filter(
    t => !Number.isNaN(Number(t.quantity)) && quantity >= Number(t.quantity),
  )
  if (eligible.length === 0) return tiers[0]?.price ?? 0
  return eligible.reduce((best, t) => (t.price < best ? t.price : best), eligible[0]!.price)
}

export function lineUnitPrice(item: { price: number; priceTiers?: PriceTier[] }, quantity: number): number {
  return item.priceTiers?.length ? tierPrice(item.priceTiers, quantity) : item.price
}

export function lineTotal(line: Pick<OrderLine, 'unitPrice' | 'quantity'>): number {
  return line.unitPrice * line.quantity
}

export interface Totals {
  subtotal: number
  tax: number
  total: number
}

export function computeTotals(lines: Pick<OrderLine, 'unitPrice' | 'quantity'>[]): Totals {
  const subtotal = lines.reduce((s, l) => s + lineTotal(l), 0)
  const tax = Math.round(subtotal * TAX_RATE)
  return { subtotal, tax, total: subtotal + tax }
}
