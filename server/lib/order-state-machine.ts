// ============================================================================
// Order State Machine — the atomic foundation of the entire platform.
//
// Every order, regardless of channel (QR / pre-order / walk-in), flows through
// states defined here. Channels differ in:
//   - which transitions are valid (walk-in skips "pending")
//   - who can trigger them (customer vs staff vs system)
//   - side effects (print ticket, send SMS, notify kitchen)
//
// This module defines states, transitions, guards, and effects. API routes
// and UI components consume it — nowhere else should hardcode status strings.
// ============================================================================

export type OrderChannel = 'qr' | 'preorder' | 'walkin'

export type OrderStatus =
  | 'pending' // Awaiting confirmation (QR orders from customer)
  | 'confirmed' // Accepted by staff or auto-confirmed
  | 'preparing' // Kitchen is working on it
  | 'ready' // Ready for service / pickup
  | 'served' // Delivered to table (dine-in)
  | 'collected' // Picked up (pre-order / takeaway)
  | 'cancelled' // Voided — no longer active

export type OrderActor =
  | 'customer' // The person who ordered (via QR)
  | 'staff' // Any staff member (waiter, counter)
  | 'kitchen' // Kitchen staff
  | 'manager' // Manager override
  | 'system' // Automated (timeout, auto-confirm)

export interface Transition {
  from: OrderStatus
  to: OrderStatus
  /** Who is allowed to make this transition. */
  actors: OrderActor[]
  /** Which channels allow this transition. */
  channels: OrderChannel[]
  /** Side effect label — consumed by API routes to trigger actions. */
  effect?: TransitionEffect
  /** Human-readable label for UI buttons. */
  label: string
}

export type TransitionEffect =
  | 'print_kitchen_ticket' // Send to kitchen printer / display
  | 'notify_kitchen' // Bump on kitchen display
  | 'notify_customer' // Push to customer (order status change)
  | 'release_table' // Free up the table session
  | 'refund_payment' // Trigger refund if paid
  | 'close_order' // Finalize ledger entry
  | 'none' // No side effect, just state change

// ─────────────────────────────────────────────────────────────────────────────
// STATE DEFINITIONS
// ─────────────────────────────────────────────────────────────────────────────

export const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'served',
  'collected',
  'cancelled',
]

export const ACTIVE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready']

export const TERMINAL_STATUSES: OrderStatus[] = ['served', 'collected', 'cancelled']

export function isActive(status: OrderStatus): boolean {
  return ACTIVE_STATUSES.includes(status)
}

export function isTerminal(status: OrderStatus): boolean {
  return TERMINAL_STATUSES.includes(status)
}

// ─────────────────────────────────────────────────────────────────────────────
// TRANSITION TABLE — the single source of truth
// ─────────────────────────────────────────────────────────────────────────────

const TRANSITIONS: Transition[] = [
  // ── PENDING → CONFIRMED ──────────────────────────────────────────────────
  // Customer QR orders start here. Walk-in/pre-order skip this (staff confirms on creation).
  {
    from: 'pending',
    to: 'confirmed',
    actors: ['staff', 'manager', 'system'],
    channels: ['qr'],
    effect: 'notify_kitchen',
    label: 'Confirm',
  },
  // Customers can cancel their own pending order.
  {
    from: 'pending',
    to: 'cancelled',
    actors: ['customer', 'staff', 'manager'],
    channels: ['qr'],
    effect: 'refund_payment',
    label: 'Cancel',
  },

  // ── CONFIRMED → PREPARING ───────────────────────────────────────────────
  // Kitchen accepts the order. Happens for all channels.
  {
    from: 'confirmed',
    to: 'preparing',
    actors: ['kitchen', 'staff', 'manager'],
    channels: ['qr', 'preorder', 'walkin'],
    effect: 'print_kitchen_ticket',
    label: 'Start Preparing',
  },
  // Staff can cancel a confirmed order (before kitchen starts).
  {
    from: 'confirmed',
    to: 'cancelled',
    actors: ['staff', 'manager'],
    channels: ['qr', 'preorder', 'walkin'],
    effect: 'refund_payment',
    label: 'Cancel',
  },

  // ── PREPARING → READY ───────────────────────────────────────────────────
  // Kitchen marks it done. All channels.
  {
    from: 'preparing',
    to: 'ready',
    actors: ['kitchen', 'staff', 'manager'],
    channels: ['qr', 'preorder', 'walkin'],
    effect: 'notify_customer',
    label: 'Ready',
  },
  // Kitchen or manager can cancel while preparing.
  {
    from: 'preparing',
    to: 'cancelled',
    actors: ['kitchen', 'manager'],
    channels: ['qr', 'preorder', 'walkin'],
    effect: 'refund_payment',
    label: 'Cancel',
  },

  // ── READY → SERVED (dine-in: QR + walk-in eat-in) ───────────────────────
  // Waiter delivers to table.
  {
    from: 'ready',
    to: 'served',
    actors: ['staff', 'manager'],
    channels: ['qr', 'walkin'],
    effect: 'release_table',
    label: 'Served',
  },
  // ── READY → COLLECTED (pre-order + walk-in takeaway) ─────────────────────
  // Customer picks up, or food leaves the counter.
  {
    from: 'ready',
    to: 'collected',
    actors: ['staff', 'manager', 'customer'],
    channels: ['preorder', 'walkin'],
    effect: 'close_order',
    label: 'Collected',
  },
]

// ─────────────────────────────────────────────────────────────────────────────
// QUERY API
// ─────────────────────────────────────────────────────────────────────────────

export function getAllowedTransitions(
  currentStatus: OrderStatus,
  channel: OrderChannel,
  actor: OrderActor,
): Transition[] {
  return TRANSITIONS.filter(
    t => t.from === currentStatus && t.channels.includes(channel) && t.actors.includes(actor),
  )
}

export function canTransition(
  currentStatus: OrderStatus,
  targetStatus: OrderStatus,
  channel: OrderChannel,
  actor: OrderActor,
): boolean {
  return TRANSITIONS.some(
    t =>
      t.from === currentStatus &&
      t.to === targetStatus &&
      t.channels.includes(channel) &&
      t.actors.includes(actor),
  )
}

export function getTransition(from: OrderStatus, to: OrderStatus): Transition | undefined {
  return TRANSITIONS.find(t => t.from === from && t.to === to)
}

/** Get the initial status for an order based on its channel. */
export function getInitialStatus(channel: OrderChannel): OrderStatus {
  switch (channel) {
    case 'qr':
      return 'pending' // Customer submits, waits for staff confirmation
    case 'preorder':
      return 'confirmed' // Staff creates it, already confirmed
    case 'walkin':
      return 'confirmed' // Staff creates it at counter, already confirmed
  }
}

/** Get the target "fulfilled" status for a channel. */
export function getFulfillmentStatus(channel: OrderChannel): OrderStatus {
  switch (channel) {
    case 'qr':
      return 'served' // Dine-in at table
    case 'preorder':
      return 'collected' // Picked up
    case 'walkin':
      return 'collected' // Handed over counter (or served if eat-in)
  }
}

/** Pretty label for a status. */
export function statusLabel(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'Pending'
    case 'confirmed':
      return 'Confirmed'
    case 'preparing':
      return 'Preparing'
    case 'ready':
      return 'Ready'
    case 'served':
      return 'Served'
    case 'collected':
      return 'Collected'
    case 'cancelled':
      return 'Cancelled'
  }
}

/** Short label for kitchen tickets (abbreviated). */
export function statusLabelShort(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'PND'
    case 'confirmed':
      return 'CNF'
    case 'preparing':
      return 'PRP'
    case 'ready':
      return 'RDY'
    case 'served':
      return 'SRV'
    case 'collected':
      return 'CLT'
    case 'cancelled':
      return 'CAN'
  }
}

/** Color for status indicators. */
export function statusColor(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return '#9ca3af'
    case 'confirmed':
      return '#2563eb'
    case 'preparing':
      return '#d97706'
    case 'ready':
      return '#16a34a'
    case 'served':
      return '#6B6B6B'
    case 'collected':
      return '#6B6B6B'
    case 'cancelled':
      return '#dc2626'
  }
}
