// ============================================================================
// Cart store — the order-under-construction. Pure client state; the server
// recomputes and validates every line's price on POST /api/order, so the
// numbers here are display hints, not the bill.
// ============================================================================

import { createMemo, createSignal } from 'solid-js'
import type { MenuItem, OrderLine, OrderLineOption } from '../types.ts'
import { computeTotals, lineUnitPrice } from '../lib/pricing.ts'

export interface CartLine {
  id: string
  menuItemId: string
  name: string
  unitPrice: number
  quantity: number
  options: OrderLineOption[]
  note?: string
}

const [lines, setLines] = createSignal<CartLine[]>([])

const totals = createMemo(() => computeTotals(lines()))
const count = createMemo(() => lines().reduce((n, l) => n + l.quantity, 0))
const isEmpty = createMemo(() => lines().length === 0)

function lineIdentity(menuItemId: string, options: OrderLineOption[]): string {
  // Lines with the same item + same option selection are merged, not stacked.
  const sig = options.map(o => `${o.groupKey}:${o.value}`).sort().join('|')
  return `${menuItemId}::${sig}`
}

interface AddInput {
  options?: OrderLineOption[]
  quantity?: number
  note?: string
}

function addItem(item: MenuItem, input: AddInput = {}): void {
  const options = input.options ?? []
  const quantity = Math.max(1, input.quantity ?? 1)
  const id = lineIdentity(item.id, options)

  setLines(prev => {
    const existing = prev.find(l => lineIdentity(l.menuItemId, l.options) === id)
    if (existing) {
      return prev.map(l =>
        l.id === existing.id
          ? { ...l, quantity: l.quantity + quantity, unitPrice: lineUnitPrice(item, l.quantity + quantity) }
          : l,
      )
    }
    return [
      ...prev,
      {
        id: crypto.randomUUID(),
        menuItemId: item.id,
        name: item.name,
        unitPrice: lineUnitPrice(item, quantity),
        quantity,
        options,
        note: input.note,
      },
    ]
  })
}

function setQuantity(lineId: string, quantity: number): void {
  if (quantity <= 0) return remove(lineId)
  setLines(prev => prev.map(l => (l.id === lineId ? { ...l, quantity } : l)))
}

function remove(lineId: string): void {
  setLines(prev => prev.filter(l => l.id !== lineId))
}

function clear(): void {
  setLines([])
}

/** Snapshot for the POST /api/order body. The server re-prices everything. */
function toOrderLines(): OrderLine[] {
  return lines().map(l => ({
    id: l.id,
    menuItemId: l.menuItemId,
    name: l.name,
    unitPrice: l.unitPrice,
    quantity: l.quantity,
    options: l.options,
    note: l.note,
  }))
}

export const cartStore = {
  lines,
  totals,
  count,
  isEmpty,
  addItem,
  setQuantity,
  remove,
  clear,
  toOrderLines,
}
