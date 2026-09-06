// ============================================================================
// Server-only domain logic — pricing, order lifecycle, ledger.
// Types imported from shared types.js.
// ============================================================================

import type {
  LedgerEvent,
  LedgerEventType,
  OrderLine,
  OrderStatus,
  OrderType,
  PriceTier,
  Role,
  Tender,
} from './types.js'

export const TAX_RATE = 0.15

export function tierPrice(tiers: PriceTier[], quantity: number): number {
  const eligible = tiers.filter(
    t => !Number.isNaN(Number(t.quantity)) && quantity >= Number(t.quantity),
  )
  if (eligible.length === 0) return tiers[0]?.price ?? 0
  return eligible.reduce((best, t) => (t.price < best ? t.price : best), eligible[0]?.price ?? 0)
}

export function lineUnitPrice(
  item: { price: number; priceTiers?: PriceTier[] },
  quantity: number,
): number {
  return item.priceTiers?.length ? tierPrice(item.priceTiers, quantity) : item.price
}

export function lineTotal(line: OrderLine): number {
  return line.unitPrice * line.quantity
}

export interface Totals {
  subtotal: number
  tax: number
  total: number
}

export function computeTotals(lines: OrderLine[]): Totals {
  const subtotal = lines.reduce((s, l) => s + lineTotal(l), 0)
  const tax = Math.round(subtotal * TAX_RATE)
  return { subtotal, tax, total: subtotal + tax }
}

// --- Order lifecycle (pure validation) -----------------------------------

const LIFECYCLE: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served', 'collected', 'cancelled'],
  served: [],
  collected: [],
  cancelled: [],
}

/** The live kitchen columns, in board order. */
export const BOARD_STATUSES = ['confirmed', 'preparing', 'ready'] as const

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return from !== to && LIFECYCLE[from].includes(to)
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) throw new Error(`Illegal order transition: ${from} → ${to}`)
}

export function isTerminal(status: OrderStatus): boolean {
  return LIFECYCLE[status].length === 0
}

// --- Per-type transition rules ------------------------------------------
// There is ONE lifecycle — a type may skip a state, never invent one. `retail`
// is stock-limited, not prep-limited: a pack of frozen dumplings is picked off
// a shelf, so it is `ready` the instant it is confirmed and never passes
// through `preparing`.

const SKIPPED_STATES: Record<OrderType, readonly OrderStatus[]> = {
  dine_in: [],
  preorder: [],
  delivery: [],
  retail: ['preparing'],
}

/** The next legal status for a type, skipping over any state it never occupies. */
export function nextStatus(orderType: OrderType, from: OrderStatus): OrderStatus | null {
  const skipped = SKIPPED_STATES[orderType]
  let candidate = LIFECYCLE[from].find(s => s !== 'cancelled') ?? null
  while (candidate && skipped.includes(candidate)) {
    candidate = LIFECYCLE[candidate].find(s => s !== 'cancelled') ?? null
  }
  return candidate
}

export function canTransitionForType(
  orderType: OrderType,
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  if (SKIPPED_STATES[orderType].includes(to)) return false
  if (to === 'cancelled') return canTransition(from, to)
  return nextStatus(orderType, from) === to
}

export function assertTransitionForType(
  orderType: OrderType,
  from: OrderStatus,
  to: OrderStatus,
): void {
  if (SKIPPED_STATES[orderType].includes(to)) {
    throw new Error(`Illegal order transition: ${orderType} orders never enter "${to}".`)
  }
  if (!canTransitionForType(orderType, from, to)) {
    throw new Error(
      `Illegal order transition: ${from} → ${to} for ${orderType}. Next from ${from}: ${nextStatus(orderType, from) ?? '(none — terminal)'}`,
    )
  }
}

/** Cancellations must carry a reason note; other moves don't. */
export function transitionRequiresNote(to: OrderStatus): boolean {
  return to === 'cancelled'
}

// --- Urgency bands --------------------------------------------------------
// The board sorts by when an order must be READY (dueAt). Urgency is that same
// number said in words. Bands are cut from the prep lead window:
//   overdue — past its promise (sorts first)
//   now     — second half of the window: should be in a pan or in a hand
//   soon    — first half of the window: it is coming
//   later   — outside the lead window

export type Urgency = 'later' | 'soon' | 'now' | 'overdue'

export const URGENCY_RANK: Record<Urgency, number> = {
  overdue: 0,
  now: 1,
  soon: 2,
  later: 3,
}

/**
 * When the guest actually expects it. A dine-in order is due the moment it is
 * typed (dueAt === createdAt) — read literally that makes every walk-in overdue
 * one second after arrival. The kitchen's own window is the promise for an
 * as-soon-as-possible order: it is late when it has taken longer than the lead
 * time, not when it was ordered. Timed orders (preorder/delivery/retail) name
 * their own promise and are returned untouched.
 */
export function promisedAt(dueAt: number, createdAt: number, leadMinutes: number): number {
  return dueAt <= createdAt ? createdAt + leadMinutes * 60_000 : dueAt
}

export function urgencyOf(dueAt: number, now: number, leadMinutes: number): Urgency {
  const remaining = dueAt - now
  if (remaining < 0) return 'overdue'
  const lead = leadMinutes * 60_000
  if (remaining > lead) return 'later'
  return remaining * 2 > lead ? 'soon' : 'now'
}

// --- Day summary (command-center strip) -----------------------------------

export interface OpenRow {
  dueAt: number
  urgency: Urgency
}
export interface MoneyRow {
  total: number
  paymentStatus: PaymentStatusSet
  cancelled: boolean
}
export interface DaySummary {
  open: number
  overdue: number
  dueWithinHour: number
  settledToday: number
  outstandingToday: number
}

type PaymentStatusSet = 'paid' | 'unpaid' | 'partial' | 'refunded'

export function summariseDay(open: OpenRow[], today: MoneyRow[], now: number): DaySummary {
  let overdue = 0
  let dueWithinHour = 0
  for (const o of open) {
    if (o.urgency === 'overdue') {
      overdue++
    } else if (o.dueAt - now <= 60 * 60_000) {
      dueWithinHour++
    }
  }
  let settledToday = 0
  let outstandingToday = 0
  for (const m of today) {
    if (m.cancelled || m.paymentStatus === 'refunded') continue // owes nothing
    if (m.paymentStatus === 'paid') settledToday += m.total
    else outstandingToday += m.total // unpaid or partial still owes the balance
  }
  return { open: open.length, overdue, dueWithinHour, settledToday, outstandingToday }
}

// --- Hash-chained ledger -------------------------------------------------

async function sha256(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export function canonicalize(input: {
  orderId: string
  type: LedgerEventType
  status?: OrderStatus
  tender?: Tender
  amount?: number
  note?: string
  actor: Role
  at: number
  prevHash: string
}): string {
  return JSON.stringify({
    orderId: input.orderId,
    type: input.type,
    status: input.status ?? null,
    tender: input.tender ?? null,
    amount: input.amount ?? null,
    note: input.note ?? null,
    actor: input.actor,
    at: input.at,
    prevHash: input.prevHash,
  })
}

export async function appendEvent(input: {
  orderId: string
  type: LedgerEventType
  status?: OrderStatus
  tender?: Tender
  amount?: number
  note?: string
  actor: Role
  at: number
  prevHash: string
}): Promise<LedgerEvent> {
  const body = canonicalize(input)
  const hash = await sha256(input.prevHash + body)
  return { id: hash.slice(0, 16), ...input, hash }
}

export const GENESIS_HASH = '0'.repeat(64)
