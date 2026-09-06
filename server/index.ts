// ============================================================================
// FULALA Hono backend — REST API + QR scan redirect + static food assets.
// Ported 1:1 from the reference Nuxt service (~100 routes).
// SPA: no SSR, no hydration. Cache-by-key TanStack Query on the client kills
// the refetch loop class of bugs that plagued the Nuxt version.
// ============================================================================

import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import type { Context } from 'hono'
import type { SQLInputValue } from 'node:sqlite'
import { setCookie, deleteCookie } from 'hono/cookie'

// Hono's default Context types c.req.param(key) as string | undefined.
// Path params are guaranteed present once a route matches, so this typed
// accessor keeps call sites honest without scattering `!` everywhere.
const param = (c: Context, key: string) => c.req.param(key)!
import { appendEvent, computeTotals, lineUnitPrice, promisedAt, urgencyOf, summariseDay } from './lib/domain.ts'
import { getInitialStatus } from './lib/order-state-machine.ts'
import { handle, HttpError, unauthorized, notFound, conflict, unprocessable } from './lib/handle.ts'
import { authContext, guardRoutes } from './middleware/auth.ts'
import { login, logout, register } from './lib/auth.ts'
import { parseLoginInput, parseRegisterInput, parseOrderInput, parseTransitionInput, parseCustomizerPatch, parseCreateMenuItem, parseCreateCategory } from './lib/validate.ts'
import { levelForXp, xpForOrder, evaluateAchievements } from './lib/game.ts'
import { openSessionFromScan, resolveTableSession, provisionQr, rotateQr } from './lib/qr.ts'
import * as db from './lib/db.ts'

const app = new Hono()

// --- middleware -----------------------------------------------------------
app.use('*', logger())
app.use('*', cors({ origin: process.env.SITE_URL ?? 'http://localhost:3000', credentials: true }))
app.use('*', authContext)
app.use('*', guardRoutes)

const SITE_URL = process.env.SITE_URL ?? 'http://localhost:3000'
const LEAD_MINUTES = Number(process.env.KDS_LEAD_MINUTES ?? 15)

// Global error handler — maps our HttpError (thrown in middleware or handlers)
// to a JSON response with the right status. Without this, middleware-thrown
// HttpErrors fall through to Hono's default 500.
app.onError((err, c) => {
  if (err instanceof HttpError) {
    return c.json({ error: err.message, code: err.code }, err.statusCode as Parameters<typeof c.json>[1])
  }
  console.error('[server] unhandled error:', err)
  const message = err instanceof Error ? err.message : 'internal error'
  return c.json({ error: message, code: 'internal' }, 500)
})

function isSecure(c: { req: { header: (k: string) => string | undefined } }): boolean {
  return c.req.header('x-forwarded-proto') === 'https'
}

// ============================================================================
// AUTH
// ============================================================================

app.post('/api/auth/login', handle(async c => {
  const input = parseLoginInput(await c.req.json())
  const result = login(input.email, input.password)
  setCookie(c, 'fulala_token', result.sessionToken, {
    httpOnly: true, sameSite: 'lax', secure: isSecure(c),
    maxAge: 60 * 60 * 24 * 7, path: '/',
  })
  return { user: result.user, token: result.sessionToken }
}))

app.post('/api/auth/register', handle(async c => {
  const input = parseRegisterInput(await c.req.json())
  const result = register(input)
  return { user: result.user, token: result.sessionToken }
}))

app.post('/api/auth/logout', handle(c => {
  const cookieHeader = c.req.header('cookie')
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)fulala_token=([^;]+)/)
    if (match) logout(decodeURIComponent(match[1]!))
  }
  deleteCookie(c, 'fulala_token', { path: '/' })
  return { ok: true }
}))

app.get('/api/auth/me', handle(c => {
  const user = c.get('user')
  if (!user) throw unauthorized()
  return { user }
}))

// ============================================================================
// MENU
// ============================================================================

app.get('/api/menu', handle(c => {
  const q = c.req.query()
  const includeUnavailable = q.all === '1' || q.all === 'true'
  return db.listMenuByCategory(includeUnavailable)
}))

app.get('/api/menu/search', handle(c => {
  const q = c.req.query()
  const term = (q.q ?? '').trim().toLowerCase()
  const all = db.listMenuByCategory(true)
  if (!term) return { results: [] }
  const results: { categoryId: string; item: ReturnType<typeof db.getMenuItem> }[] = []
  for (const cat of all) {
    for (const it of cat.items) {
      if (it.name.toLowerCase().includes(term) || it.nameChinese?.toLowerCase().includes(term) || it.nameLocal?.toLowerCase().includes(term)) {
        results.push({ categoryId: cat.category.id, item: it })
      }
    }
  }
  return { results }
}))

app.get('/api/menu/audit', handle(c => {
  const q = c.req.query()
  return { entries: db.listMenuAudit({ limit: Number(q.limit ?? 200), ...(q.entityType ? { entityType: q.entityType as 'item' | 'category' } : {}), ...(q.entityId ? { entityId: q.entityId } : {}) }) }
}))

app.get('/api/menu/categories/all', handle(() => {
  return { categories: db.listCategoriesIncludingInactive() }
}))

app.post('/api/menu', handle(async c => {
  const actor = await db.getCurrentActor({ node: { req: { headers: c.req.header() as Record<string, unknown> } } })
  const input = parseCreateMenuItem(await c.req.json())
  const item = db.createMenuItem({
    id: crypto.randomUUID(), name: input.name, price: input.price, categoryId: input.categoryId,
    isAvailable: input.isAvailable ?? true, sortOrder: input.sortOrder ?? 0,
    description: input.description, imageUrl: input.imageUrl, nameLocal: input.nameLocal,
    nameChinese: input.nameChinese, signatureEmoji: input.signatureEmoji, quantity: input.quantity,
    isSweet: input.isSweet, isFeatured: input.isFeatured, isGlutenFree: input.isGlutenFree,
    allergens: input.allergens, dietaryTags: input.dietaryTags as Parameters<typeof db.createMenuItem>[0]['dietaryTags'], portionGrams: input.portionGrams,
    servingSize: input.servingSize, nameGerman: input.nameGerman,
  })
  await db.recordMenuAudit({ actor, entityType: 'item', entityId: item.id, action: 'create', after: item })
  return { ok: true, item }
}))

app.post('/api/menu/categories', handle(async c => {
  const actor = await db.getCurrentActor({ node: { req: { headers: c.req.header() as Record<string, unknown> } } })
  const input = parseCreateCategory(await c.req.json())
  const cat = db.createCategory({ id: crypto.randomUUID(), name: input.name, displayName: input.displayName, displayNameLocal: input.displayNameLocal, subtitle: input.subtitle, sortOrder: input.sortOrder ?? 0 })
  await db.recordMenuAudit({ actor, entityType: 'category', entityId: cat.id, action: 'create', after: cat })
  return { ok: true, category: cat }
}))

app.patch('/api/menu/categories/:id', handle(async c => {
  const id = param(c, 'id')
  const patch = parseCustomizerPatch(await c.req.json())
  if (!db.getCategoryById(id)) throw notFound('category not found')
  // category-specific fields only
  const catPatch: Record<string, unknown> = {}
  if (patch.name != null) catPatch.name = patch.name
  if (patch.description != null) catPatch.displayName = patch.description
  db.updateCategory(id, catPatch as never)
  return { ok: true }
}))

app.patch('/api/menu/categories/:id/toggle', handle(c => {
  const id = param(c, 'id')
  const cat = db.getCategoryById(id)
  if (!cat) throw notFound('category not found')
  db.setCategoryActive(id, !cat.isActive)
  return { ok: true, isActive: !cat.isActive }
}))

app.post('/api/menu/categories/reorder', handle(async c => {
  const body = (await c.req.json()) as { orderedIds?: string[] }
  if (!Array.isArray(body.orderedIds)) throw unprocessable('orderedIds required')
  db.reorderCategories(body.orderedIds)
  return { ok: true }
}))

// ============================================================================
// ORDERS
// ============================================================================

app.post('/api/order', handle(async c => {
  const body = await c.req.json()
  const input = parseOrderInput(body)
  const now = Date.now()

  // 1. Resolve every line's price from the live menu (never trust client).
  const orderLines = input.lines.map(l => {
    const item = db.getMenuItem(l.menuItemId)
    if (!item || !item.isAvailable || item.archivedAt) {
      throw unprocessable(`Item unavailable: ${item?.name ?? l.menuItemId}`)
    }
    return {
      id: crypto.randomUUID(), menuItemId: item.id, name: item.name,
      unitPrice: lineUnitPrice(item, l.quantity), quantity: l.quantity,
      options: l.options ?? [], note: l.note,
    }
  })

  const totals = computeTotals(orderLines)

  // 2. Resolve table session (optional) → daily number.
  let dailyNumber: number | undefined
  let dayKey: string | undefined
  if (input.tableToken) {
    const session = resolveTableSession(input.tableToken)
    if (session) {
      dayKey = db.dayKeyNow()
      dailyNumber = db.nextOrderNumber(dayKey, 'main')
    }
  }

  // 3. Initial status from state machine based on channel.
  const initialStatus = getInitialStatus(input.channel)

  const order = {
    id: crypto.randomUUID(), orderType: input.orderType, fulfilment: input.fulfilment,
    status: initialStatus, channel: input.channel, tableToken: input.tableToken,
    customerName: input.customerName, lines: orderLines, payments: [],
    note: input.note, ...totals, createdBy: 'waiter' as const, createdAt: now, dueAt: now,
    dailyNumber, dayKey,
  }

  // 4. Persist order (payments array stored separately).
  db.insertOrder(order as never)

  // 5. Genesis ledger event.
  const head = db.getLedgerHead(order.id)
  const ev = await appendEvent({ orderId: order.id, type: 'order_created', actor: 'waiter', at: now, prevHash: head })
  db.appendLedger(ev)
  db.setLedgerHead(order.id, ev.hash)

  // 6. Auto-confirm for walk-in / pre-order.
  if (initialStatus === 'confirmed') {
    const head2 = db.getLedgerHead(order.id)
    const ev2 = await appendEvent({ orderId: order.id, type: 'status_changed', status: 'confirmed', actor: 'waiter', at: now + 1, prevHash: head2 })
    db.appendLedger(ev2)
    db.setLedgerHead(order.id, ev2.hash)
  }

  // 7. Award game XP.
  const user = c.get('user')
  const profileId = user?.id ?? 'guest_anon'
  const profileKind = user ? 'staff' : 'guest'
  const existing = db.getGameProfile(profileId)
  const xp = xpForOrder(orderLines.length)
  db.upsertGameProfile({
    id: profileId, kind: profileKind,
    xp: (existing?.xp ?? 0) + xp,
    level: levelForXp((existing?.xp ?? 0) + xp),
    streak: (existing?.streak ?? 0) + 1,
    ordersPlaced: (existing?.ordersPlaced ?? 0) + 1,
    achievements: existing?.achievements ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  })

  return { orderId: order.id, total: totals.total, xp, status: initialStatus }
}))

app.get('/api/orders', handle(c => {
  const status = c.req.query().status ?? 'confirmed'
  return db.listOrdersByStatus(status)
}))

app.get('/api/orders/:id', handle(c => {
  const order = db.getOrder(param(c, 'id'))
  if (!order) throw notFound('order not found')
  return order
}))

app.get('/api/order/:id/ledger', handle(c => {
  const id = param(c, 'id')
  const head = db.getLedgerHead(id)
  return { head, orderId: id }
}))

app.patch('/api/order/:id', handle(async c => {
  const id = param(c, 'id')
  const order = db.getOrder(id)
  if (!order) throw notFound('order not found')
  const input = parseTransitionInput(await c.req.json())
  const from = order.status
  const to = input.status

  // Validate via state machine (staff actor).
  const { canTransition } = await import('./lib/order-state-machine.ts')
  if (!canTransition(from, to, order.channel, 'staff')) {
    throw conflict(`Illegal transition: ${from} → ${to} for ${order.channel} order`)
  }
  if (to === 'cancelled' && !input.reason) {
    throw unprocessable('a reason is required when cancelling')
  }

  db.updateOrderStatus(id, to)
  const head = db.getLedgerHead(id)
  const ev = await appendEvent({
    orderId: id, type: to === 'cancelled' ? 'cancelled' : 'status_changed',
    status: to, note: input.reason, actor: order.createdBy, at: Date.now(), prevHash: head,
  })
  db.appendLedger(ev)
  db.setLedgerHead(id, ev.hash)

  return { id, status: to, hash: ev.hash }
}))

// ============================================================================
// BOARD (kitchen display)
// ============================================================================

app.get('/api/board', handle(() => {
  const now = Date.now()
  const open = db.listOpenOrders()
  type Urgency = 'later' | 'soon' | 'now' | 'overdue'
  const URGENCY_RANK: Record<Urgency, number> = { overdue: 0, now: 1, soon: 2, later: 3 }

  const rows = open.map(o => {
    const due = promisedAt(o.dueAt, o.createdAt, LEAD_MINUTES)
    const urgency = urgencyOf(due, now, LEAD_MINUTES)
    return {
      id: o.id, dailyNumber: o.dailyNumber ?? null, dayKey: o.dayKey ?? null,
      channel: o.channel, orderType: o.orderType, fulfilment: o.fulfilment ?? null,
      dueAt: o.dueAt, status: o.status, urgency,
      tableToken: o.tableToken ?? null, customerName: o.customerName ?? null,
      total: o.total, paymentStatus: db.paymentStatusOf(o.id, o.status === 'served' || o.status === 'collected'),
      itemCount: o.lines.reduce((n, l) => n + l.quantity, 0), createdAt: o.createdAt,
      lines: o.lines.map(l => ({ id: l.id, name: l.name, quantity: l.quantity, note: l.note })),
    }
  })
  rows.sort((a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || a.dueAt - b.dueAt)

  const summary = summariseDay(
    rows.map(r => ({ dueAt: r.dueAt, urgency: r.urgency })),
    rows.map(r => ({ total: r.total, paymentStatus: r.paymentStatus, cancelled: r.status === 'cancelled' })),
    now,
  )
  return { now, leadMinutes: LEAD_MINUTES, orders: rows, summary }
}))

// ============================================================================
// EVENTS (ledger activity feed)
// ============================================================================

app.get('/api/events', handle(c => {
  const since = c.req.query().since ? Number(c.req.query().since) : 0
  const LIMIT = 50
  const rawDb = db.getDb()
  const events = since
    ? rawDb.prepare('SELECT id, orderId, type, status, tender, amount, note, actor, at, hash FROM order_ledger WHERE at > ? ORDER BY at DESC LIMIT ?').all(since, LIMIT) as Record<string, unknown>[]
    : rawDb.prepare('SELECT id, orderId, type, status, tender, amount, note, actor, at, hash FROM order_ledger ORDER BY at DESC LIMIT ?').all(LIMIT) as Record<string, unknown>[]

  const enriched = events.map(e => {
    const order = rawDb.prepare(`SELECT o.dailyNumber, o.dayKey, o.customerName, t.label AS tableLabel FROM orders o LEFT JOIN table_sessions ts ON ts.id = o.tableSessionId LEFT JOIN dining_tables t ON t.id = ts.tableId WHERE o.id = ?`).get(e.orderId as string) as { dailyNumber: number | null; dayKey: string | null; customerName: string | null; tableLabel: string | null } | undefined
    return {
      id: e.id, orderId: e.orderId, type: e.type, status: e.status ?? null,
      tender: e.tender ?? null, amount: e.amount ?? null, note: e.note ?? null,
      actor: e.actor, at: e.at, hash: e.hash,
      orderNumber: order?.dailyNumber != null ? `#${order.dailyNumber}` : null,
      dayKey: order?.dayKey ?? null, tableLabel: order?.tableLabel ?? null,
      customerName: order?.customerName ?? null,
      description: describeEvent(e.type as string, e.status as string | undefined, e.tender as string | undefined, e.amount as number | undefined),
      icon: eventIcon(e.type as string),
    }
  })
  const latest = events[0]
  return { events: enriched, latestAt: latest ? latest.at as number : since }
}))

function describeEvent(type: string, status?: string, tender?: string, amount?: number): string {
  switch (type) {
    case 'order_created': return 'New order placed'
    case 'status_changed': return `Order → ${status}`
    case 'cancelled': return 'Order cancelled'
    case 'payment_added': return `Payment (${tender}) — ${amount} Kč`
    case 'payment_refunded': return `Refund (${tender}) — ${amount} Kč`
    default: return type
  }
}
function eventIcon(type: string): string {
  switch (type) {
    case 'order_created': return '📝'
    case 'status_changed': return '↪'
    case 'cancelled': return '✕'
    case 'payment_added': return '💳'
    case 'payment_refunded': return '↩'
    default: return '•'
  }
}

// ============================================================================
// QR + TABLE SESSIONS
// ============================================================================

app.post('/api/qr/scan', handle(async c => {
  const body = (await c.req.json()) as { token?: string }
  if (!body.token) throw unprocessable('token is required')
  const rawDb = db.getDb()
  const existing = rawDb.prepare('SELECT id, isActive FROM qr_codes WHERE token = ?').get(body.token) as { id: string; isActive: number } | undefined
  if (existing && !existing.isActive) {
    throw unprocessable('QR code inactive')
  }
  const result = openSessionFromScan(body.token)
  return result
}))

app.get('/api/qr/table', handle(c => {
  const token = c.req.query().token
  if (!token) throw unprocessable('token is required')
  const session = resolveTableSession(token)
  if (!session) throw notFound('session not found')
  return { session }
}))

app.get('/api/qr/tables', handle(() => {
  const tables = db.listDiningTables()
  const rawDb = db.getDb()
  return { tables: tables.map(t => { const s = rawDb.prepare("SELECT * FROM table_sessions WHERE tableId = ? AND status = 'open' ORDER BY openedAt DESC LIMIT 1").get(t.id) as Record<string, unknown> | undefined; return { ...t, session: s ?? null } }) }
}))

// ============================================================================
// TV SCREENS
// ============================================================================

app.get('/api/tv/screens', handle(() => ({ screens: db.listTvScreens() })))

app.get('/api/tv/accent', handle(c => {
  const slug = c.req.query().slug
  const screen = slug ? db.getTvScreen(slug) : db.listTvScreens()[0]
  return { accent: '#e83636', screen }
}))

app.get('/api/tv/:slug', handle(c => {
  const slug = param(c, 'slug')
  const screen = db.getTvScreen(slug)
  if (!screen) throw notFound('screen not found')
  const sections = db.getDisplaySections(slug)
  const menu = db.listMenuByCategory()
  const resolved = sections.map(s => {
    const cfg = (s.config as { type?: string; category?: string }) || {}
    if (cfg.type === 'menu-category') {
      const cat = menu.find(c => c.category.name === cfg.category)
      return { ...s, items: cat?.items ?? [] }
    }
    return { ...s, items: [] }
  })
  const canvasRow = db.getCanvasDoc(slug)
  const liveDoc = canvasRow?.published ? JSON.parse(canvasRow.doc) : null
  const displayActive = (db.getSetting(`display.active.${slug}`) ?? '1') !== '0'
  return { screen, sections: resolved, liveDoc, displayActive }
}))

// ============================================================================
// GALLERY
// ============================================================================

app.get('/api/gallery', handle(() => ({
  images: db.listGalleryImages(),
  categories: db.getGalleryCategories(),
})))

// ============================================================================
// RESERVATIONS
// ============================================================================

app.get('/api/reservations', handle(c => {
  const q = c.req.query()
  return { reservations: db.listReservations({ ...(q.date ? { date: q.date } : {}), ...(q.phone ? { phone: q.phone } : {}), ...(q.status ? { status: q.status } : {}) }) }
}))

app.post('/api/reservations', handle(async c => {
  const b = (await c.req.json()) as { date?: string; timeSlot?: string; partySize?: number; guestName?: string; phone?: string; email?: string; notes?: string; items?: { menuItemId: string; quantity: number }[] }
  const date = (b.date ?? '').trim()
  const timeSlot = (b.timeSlot ?? '').trim()
  const partySize = Number(b.partySize ?? 2)
  const guestName = (b.guestName ?? '').trim()
  const phone = (b.phone ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw unprocessable('date must be YYYY-MM-DD')
  if (!/^\d{2}:\d{2}$/.test(timeSlot)) throw unprocessable('timeSlot must be HH:MM')
  if (!guestName || !phone) throw unprocessable('guestName and phone are required')
  if (!(partySize >= 1)) throw unprocessable('partySize must be >= 1')

  const tableId = db.findFreeTable(date, timeSlot, partySize)
  if (!tableId) throw conflict('slot_full', 'slot_full')

  const now = Date.now()
  const reservationId = crypto.randomUUID()
  db.insertReservation({
    id: reservationId, reservationType: 'table', guestName, phone,
    email: b.email?.trim() || null, partySize, date, timeSlot,
    endTime: null, eventType: null, specialRequests: b.notes?.trim() || null,
    status: 'held', tableId, createdAt: now, updatedAt: now,
  })

  let orderId: string | null = null
  let total = 0
  const items = Array.isArray(b.items) ? b.items : []
  if (items.length > 0) {
    const lines = items.map(it => {
      const mi = db.getMenuItem(it.menuItemId)
      if (!mi) throw unprocessable(`unknown menu item: ${it.menuItemId}`)
      const quantity = Math.max(1, Math.round(it.quantity || 1))
      return { id: crypto.randomUUID(), menuItemId: mi.id, name: mi.name, unitPrice: mi.price, quantity, options: [], note: undefined }
    })
    total = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0)
    orderId = crypto.randomUUID()
    db.insertOrder({
      id: orderId, orderType: 'preorder', fulfilment: 'eat_in', status: 'active',
      channel: 'main', tableToken: null, customerName: guestName, customerPhone: phone,
      deliveryAddress: null, fulfilAt: null, lines, payments: [], subtotal: total,
      tax: 0, total, note: b.notes?.trim() || undefined, createdBy: 'waiter', createdAt: now, dueAt: now,
    } as never)
  }
  return { reservationId, orderId, total, tableId, status: 'held' }
}))

app.get('/api/reservations/availability', handle(c => {
  const q = c.req.query()
  const date = q.date ?? db.dayKeyNow()
  const timeSlot = q.timeSlot ?? '12:00'
  const partySize = Number(q.partySize ?? 2)
  return { freeTables: db.listFreeTables(date, timeSlot, partySize) }
}))

app.get('/api/reservations/space', handle(() => {
  return { spaces: [] }
}))

app.get('/api/reservations/calendar', handle(c => {
  const q = c.req.query()
  return { reservations: db.listReservations({ ...(q.date ? { date: q.date } : {}) }) }
}))

app.patch('/api/reservations/:id', handle(async c => {
  const id = param(c, 'id')
  const body = (await c.req.json()) as { status?: string; tableId?: string }
  const r = db.getReservation(id)
  if (!r) throw notFound('reservation not found')
  if (body.status) db.updateReservationStatus(id, body.status)
  if (body.tableId) db.assignTable(id, body.tableId)
  return { ok: true, reservation: db.getReservation(id) }
}))

app.post('/api/reservations/cancel.post', handle(c => {
  const id = param(c, 'id') ?? c.req.query().id
  if (!id) throw unprocessable('id required')
  db.updateReservationStatus(id, 'cancelled')
  return { ok: true }
}))

// ============================================================================
// ANALYTICS
// ============================================================================

app.get('/api/analytics', handle(() => {
  const rawDb = db.getDb()
  const popular = rawDb.prepare(`SELECT ol.menuItemId, ol.name AS name, SUM(ol.quantity) AS unitsSold, SUM(ol.unitPrice * ol.quantity) AS revenue FROM order_lines ol JOIN orders o ON o.id = ol.orderId WHERE o.status NOT IN ('cancelled') GROUP BY ol.menuItemId, ol.name ORDER BY unitsSold DESC LIMIT 10`).all() as { menuItemId: string; name: string; unitsSold: number; revenue: number }[]
  const stats = rawDb.prepare(`SELECT COUNT(DISTINCT orderId) AS totalOrders, COUNT(*) AS totalEvents, AVG(cnt) AS avgChainLength FROM (SELECT orderId, COUNT(*) AS cnt FROM order_ledger GROUP BY orderId)`).get() as { totalOrders: number; totalEvents: number; avgChainLength: number }
  return { popular, stats: { ...stats, avgChainLength: stats.avgChainLength ?? 0 } }
}))

app.get('/api/order-analytics', handle(() => {
  const rawDb = db.getDb()
  const dayKey = new Date().toISOString().slice(0, 10)
  const todayOrders = rawDb.prepare(`SELECT o.id, o.dailyNumber, o.createdAt, o.status, o.total, o.customerName, o.tableToken FROM orders o WHERE o.createdAt >= ? AND o.createdAt < ? AND o.status <> 'cancelled' ORDER BY o.createdAt DESC`).all(Date.parse(`${dayKey}T00:00:00Z`), Date.parse(`${dayKey}T23:59:59Z`)) as Record<string, unknown>[]
  const orderCount = todayOrders.length
  const totalRevenue = todayOrders.reduce((s, o) => s + ((o.total as number) ?? 0), 0)
  const byHourMap = new Map<number, number>()
  for (const o of todayOrders) { const h = new Date(o.createdAt as number).getHours(); byHourMap.set(h, (byHourMap.get(h) ?? 0) + 1) }
  const byHour = [...byHourMap.entries()].map(([hour, count]) => ({ hour, count }))
  const peakHour = byHour.length ? byHour.reduce((a, b) => (b.count > a.count ? b : a)).hour : null
  const topItems = rawDb.prepare(`SELECT ol.name, SUM(ol.quantity) AS quantity FROM order_lines ol JOIN orders o ON o.id = ol.orderId WHERE o.createdAt >= ? AND o.createdAt < ? AND o.status <> 'cancelled' GROUP BY ol.name ORDER BY quantity DESC LIMIT 5`).all(Date.parse(`${dayKey}T00:00:00Z`), Date.parse(`${dayKey}T23:59:59Z`)) as { name: string; quantity: number }[]
  const prepTimes = todayOrders.map(o => {
    const events = rawDb.prepare('SELECT status, at FROM order_ledger WHERE orderId = ? ORDER BY at').all(o.id as string) as { status: string; at: number }[]
    const confirmed = events.find(e => e.status === 'preparing') ?? events[0]
    const ready = events.find(e => e.status === 'ready')
    return { o, prepMs: confirmed && ready ? ready.at - confirmed.at : null }
  }).filter((r): r is { o: typeof r.o; prepMs: number } => r.prepMs != null)
  const samples = prepTimes.map(r => r.prepMs)
  const avgMs = samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : null
  const p90Ms = samples.length ? [...samples].sort((a, b) => a - b)[Math.floor(samples.length * 0.9) | 0] : null
  const slowest = [...prepTimes].sort((a, b) => b.prepMs - a.prepMs).slice(0, 5).map(r => ({ orderNumber: r.o.dailyNumber ? `#${r.o.dailyNumber}` : '—', prepMs: r.prepMs }))
  const rows = rawDb.prepare(`SELECT o.id, o.dailyNumber, o.createdAt, o.status, o.total, o.customerName, o.orderType FROM orders o WHERE o.status <> 'cancelled' ORDER BY o.createdAt DESC LIMIT 100`).all() as Record<string, unknown>[]
  const history = rows.map(o => {
    const lineCount = (rawDb.prepare('SELECT COALESCE(SUM(quantity),0) AS n FROM order_lines WHERE orderId = ?').get(o.id as string) as { n: number }).n
    return { id: o.id as string, dayKey: o.createdAt ? new Date(o.createdAt as number).toISOString().slice(0, 10) : '—', orderNumber: o.dailyNumber != null ? `#${o.dailyNumber}` : '—', createdAt: o.createdAt as number, itemCount: lineCount, tableNumber: null, source: (o.orderType as string) ?? 'staff', total: (o.total as number) ?? 0, status: o.status as string, kdsStatus: o.status as string }
  })
  return { summary: { orderCount, totalRevenue, peakHour, byHour, topItems, prep: { avgMs, p90Ms }, handoff: { avgMs: null, p90Ms: null }, slowest }, history }
}))

// ============================================================================
// GAME
// ============================================================================

app.get('/api/game/profile', handle(c => {
  const user = c.get('user')
  if (!user) throw unauthorized()
  return { profile: db.getGameProfile(user.id) }
}))

app.post('/api/game/award', handle(async c => {
  const user = c.get('user')
  if (!user) throw unauthorized()
  const body = (await c.req.json()) as { lineCount?: number; spendTotal?: number; categoriesTried?: number }
  const lineCount = Math.max(1, Math.min(20, body?.lineCount ?? 1))
  const spendTotal = body?.spendTotal ?? 0
  const categoriesTried = body?.categoriesTried ?? 1
  const now = Date.now()
  const prev = db.getGameProfile(user.id)
  if (!prev) {
    db.upsertGameProfile({ id: user.id, kind: 'staff', xp: xpForOrder(lineCount), level: levelForXp(xpForOrder(lineCount)), streak: 1, ordersPlaced: 1, achievements: [], createdAt: now, updatedAt: now })
    const profile = db.getGameProfile(user.id)
    return { profile, leveledUp: levelForXp(xpForOrder(lineCount)) > 1, newAchievements: [] }
  }
  const xpDelta = xpForOrder(lineCount)
  const xp = prev.xp + xpDelta
  const level = levelForXp(xp)
  const leveledUp = level > prev.level
  const next = { ...prev, xp, level, streak: prev.streak + 1, ordersPlaced: prev.ordersPlaced + 1, updatedAt: now }
  const unlocked = evaluateAchievements(next, { type: 'order_placed', profileId: user.id, xpDelta, at: now, spendTotal, categoriesTried })
  next.achievements = [...new Set([...next.achievements, ...unlocked.map(a => a.id)])]
  db.upsertGameProfile(next)
  const profile = db.getGameProfile(user.id)
  return { profile, leveledUp, newAchievements: unlocked.map(a => ({ id: a.id, name: a.name, icon: a.icon })) }
}))

// ============================================================================
// MEMBERS (NFC)
// ============================================================================

app.post('/api/members/register', handle(async c => {
  const body = (await c.req.json()) as { cardUid?: string; name?: string; email?: string; phone?: string; avatarEmoji?: string; storeId?: string }
  if (!body.cardUid) throw unprocessable('cardUid required')
  if (!body.name) throw unprocessable('name required')
  const existing = db.getMemberByCard(body.cardUid)
  if (existing) {
    return { member: { id: existing.id, cardUid: existing.cardUid, name: existing.name, tier: existing.tier, points: existing.points } }
  }
  const member = db.createMember(body.cardUid, body.storeId ?? 'store-main', { name: body.name, email: body.email, phone: body.phone, avatarEmoji: body.avatarEmoji })
  return { member: { id: member.id, cardUid: member.cardUid, name: member.name, email: member.email, avatarEmoji: member.avatarEmoji, points: member.points, tier: member.tier, visits: member.visits, streak: member.streak, createdAt: member.createdAt, storeId: member.storeId } }
}))

app.post('/api/members/resolve', handle(async c => {
  const body = (await c.req.json()) as { cardUid?: string }
  if (!body.cardUid) throw unprocessable('cardUid required')
  const member = db.getMemberByCard(body.cardUid)
  return { member }
}))

// ============================================================================
// PAYMENTS (stub — no Stripe key in dev)
// ============================================================================

app.get('/api/payments/config', handle(() => ({
  stripePublicKey: process.env.STRIPE_PUBLIC_KEY ?? null,
  currency: 'CZK',
})))

app.post('/api/payments/intent', handle(async c => {
  const body = (await c.req.json()) as { orderId?: string }
  if (!body.orderId) throw unprocessable('orderId required')
  const order = db.getOrder(body.orderId)
  if (!order) throw notFound('order not found')
  // Stub payment intent (no Stripe in dev).
  const id = `pi_${crypto.randomUUID().slice(0, 24)}`
  return { clientSecret: `${id}_secret_stub`, paymentIntentId: id, amount: order.total, provider: 'stripe' }
}))

app.post('/api/payments/webhook', handle(async () => {
  // Stub webhook — accept and 200.
  return { received: true }
}))

// ============================================================================
// ADMIN — seating / tables / QR
// ============================================================================

app.get('/api/admin/seating', handle(() => {
  const floors = db.getDb().prepare('SELECT * FROM floor_plans WHERE isActive = 1 ORDER BY sortOrder').all() as { id: string; name: string; level: string | null; sortOrder: number }[]
  const tables = db.getDb().prepare('SELECT * FROM dining_tables WHERE isActive = 1 ORDER BY sortOrder').all() as { id: string; floorId: string | null; label: string; seats: number; status: string; posX: number | null; posY: number | null; sortOrder: number }[]
  const codes = db.getDb().prepare('SELECT id, tableId, token, url, createdAt, rotatedAt FROM qr_codes WHERE isActive = 1').all() as { id: string; tableId: string; token: string; url: string | null; createdAt: number; rotatedAt: number | null }[]
  const qrByTable = new Map(codes.map(c => [c.tableId, c]))
  type TableRow = (typeof tables)[number]
  type TableWithQr = TableRow & { qr: (typeof codes)[number] | null }
  const tablesByFloor = new Map<string, TableWithQr[]>()
  for (const t of tables) {
    const key = t.floorId ?? 'unassigned'
    const arr = tablesByFloor.get(key) ?? []
    arr.push({ ...t, qr: qrByTable.get(t.id) ?? null })
    tablesByFloor.set(key, arr)
  }
  const result: { id: string; name: string; level: string | null; sortOrder: number; tables: TableWithQr[] }[] = floors.map(f => ({ ...f, tables: tablesByFloor.get(f.id) ?? [] }))
  const unassigned = tablesByFloor.get('unassigned')
  if (unassigned) result.push({ id: 'unassigned', name: 'Unassigned', level: null, sortOrder: 999, tables: unassigned })
  return result
}))

app.post('/api/admin/seating/seed', handle(() => {
  // Ensure floor + table baseline exists.
  db.ensureDefaultStore()
  return { ok: true }
}))

app.get('/api/admin/tables', handle(() => {
  return { tables: db.listDiningTables(), floors: db.listFloorPlans() }
}))

app.get('/api/admin/qr/dashboard', handle(() => {
  const rawDb = db.getDb()
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0)
  const floors = rawDb.prepare('SELECT * FROM floor_plans WHERE isActive = 1 ORDER BY sortOrder').all() as { id: string; name: string; level: string | null; sortOrder: number }[]
  const tables = rawDb.prepare('SELECT * FROM dining_tables WHERE isActive = 1 ORDER BY sortOrder').all() as { id: string; floorId: string | null; label: string; seats: number; status: string; sortOrder: number }[]
  const codes = rawDb.prepare('SELECT id, tableId, token, url FROM qr_codes WHERE isActive = 1').all() as { id: string; tableId: string; token: string; url: string | null }[]
  const qrByTable = new Map(codes.map(c => [c.tableId, c]))
  const activeOrders = rawDb.prepare(`SELECT o.id, o.dailyNumber, o.status, o.total, o.createdAt, o.dueAt, t.label AS tableLabel, (SELECT COALESCE(SUM(quantity),0) FROM order_lines WHERE orderId = o.id) AS itemCount FROM orders o LEFT JOIN qr_codes q ON q.token = o.tableToken LEFT JOIN dining_tables t ON t.id = q.tableId WHERE o.status IN ('confirmed','preparing','ready') ORDER BY o.dueAt ASC`).all() as Record<string, unknown>[]
  const pastOrders = rawDb.prepare(`SELECT o.id, o.dailyNumber, o.status, o.total, o.createdAt, o.dueAt, t.label AS tableLabel, (SELECT COALESCE(SUM(quantity),0) FROM order_lines WHERE orderId = o.id) AS itemCount FROM orders o LEFT JOIN qr_codes q ON q.token = o.tableToken LEFT JOIN dining_tables t ON t.id = q.tableId WHERE o.status IN ('served','collected') AND o.createdAt >= ? ORDER BY o.createdAt DESC LIMIT 50`).all(dayStart.getTime()) as Record<string, unknown>[]
  const mapOrder = (r: Record<string, unknown>) => ({ id: r.id as string, dailyNumber: r.dailyNumber as number | null, status: r.status as string, total: r.total as number, createdAt: r.createdAt as number, dueAt: r.dueAt as number, itemCount: r.itemCount as number, tableLabel: (r.tableLabel as string) ?? '—' })
  const activeByFloor = new Map<string, ReturnType<typeof mapOrder>[]>()
  const pastByFloor = new Map<string, ReturnType<typeof mapOrder>[]>()
  for (const o of activeOrders) { const table = tables.find(t => t.label === o.tableLabel); const floorId = table?.floorId ?? 'unassigned'; const arr = activeByFloor.get(floorId) ?? []; arr.push(mapOrder(o)); activeByFloor.set(floorId, arr) }
  for (const o of pastOrders) { const table = tables.find(t => t.label === o.tableLabel); const floorId = table?.floorId ?? 'unassigned'; const arr = pastByFloor.get(floorId) ?? []; arr.push(mapOrder(o)); pastByFloor.set(floorId, arr) }
  const result = floors.map(f => {
    const floorTables = tables.filter(t => t.floorId === f.id)
    const tbls = floorTables.map(t => { const qr = qrByTable.get(t.id); return { id: t.id, label: t.label, seats: t.seats, status: t.status, token: qr?.token ?? null, url: qr?.url ?? null } })
    const active = activeByFloor.get(f.id) ?? []; const past = pastByFloor.get(f.id) ?? []
    return { id: f.id, name: f.name, level: f.level, sortOrder: f.sortOrder, tables: tbls, activeOrders: active, pastOrders: past, stats: { tableCount: tbls.length, activeCount: active.length, pastCount: past.length, revenueToday: past.reduce((s, o) => s + o.total, 0), seats: tbls.reduce((s, t) => s + t.seats, 0) } }
  })
  const unassignedTables = tables.filter(t => !t.floorId)
  if (unassignedTables.length > 0) {
    const tbls = unassignedTables.map(t => { const qr = qrByTable.get(t.id); return { id: t.id, label: t.label, seats: t.seats, status: t.status, token: qr?.token ?? null, url: qr?.url ?? null } })
    const active = activeByFloor.get('unassigned') ?? []; const past = pastByFloor.get('unassigned') ?? []
    result.push({ id: 'unassigned', name: 'Unassigned', level: null, sortOrder: 999, tables: tbls, activeOrders: active, pastOrders: past, stats: { tableCount: tbls.length, activeCount: active.length, pastCount: past.length, revenueToday: past.reduce((s, o) => s + o.total, 0), seats: tbls.reduce((s, t) => s + t.seats, 0) } })
  }
  return result
}))

app.get('/api/admin/qr/all-images', handle(() => {
  const codes = db.getDb().prepare('SELECT q.id, q.tableId, q.token, q.url, t.label FROM qr_codes q JOIN dining_tables t ON t.id = q.tableId WHERE q.isActive = 1').all() as { id: string; tableId: string; token: string; url: string | null; label: string }[]
  return { codes: codes.map(c => ({ ...c, qrDataUrl: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent((c.url ?? `/t/${c.token}`).startsWith('http') ? (c.url ?? `/t/${c.token}`) : `${SITE_URL}${c.url ?? `/t/${c.token}`}`)}` })) }
}))

app.get('/api/admin/qr/image', handle(c => {
  const token = c.req.query().token
  const url = c.req.query().url ?? (token ? `${SITE_URL}/t/${token}` : null)
  if (!url) throw unprocessable('token or url required')
  return { qrDataUrl: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(url)}` }
}))

app.post('/api/admin/qr/index', handle(async c => {
  const body = (await c.req.json()) as { tableId?: string }
  if (!body.tableId) throw unprocessable('tableId required')
  const code = provisionQr(body.tableId, SITE_URL)
  return { ok: true, code }
}))

app.patch('/api/admin/qr/:tableId', handle(async c => {
  const tableId = param(c, 'tableId')
  const code = rotateQr(tableId, SITE_URL)
  return { ok: true, code }
}))

app.patch('/api/admin/qr/:tableId/deactivate', handle(async c => {
  const tableId = param(c, 'tableId')
  db.getDb().prepare('UPDATE qr_codes SET isActive = 0, rotatedAt = ? WHERE tableId = ? AND isActive = 1').run(Date.now(), tableId)
  return { ok: true }
}))

app.post('/api/admin/tables/:id/session.post', handle(c => {
  const tableId = param(c, 'id')
  const session = db.openTableSession(tableId)
  return { ok: true, session }
}))

// ============================================================================
// ADMIN — reservations
// ============================================================================

app.get('/api/admin/reservations/stats', handle(c => {
  const q = c.req.query()
  return db.getReservationStats(q.date)
}))

app.get('/api/admin/reservations/free-tables', handle(c => {
  const q = c.req.query()
  return { freeTables: db.listFreeTables(q.date ?? db.dayKeyNow(), q.timeSlot ?? '12:00', Number(q.partySize ?? 2)) }
}))

app.post('/api/admin/reservations/:id/assign', handle(async c => {
  const id = param(c, 'id')
  const body = (await c.req.json()) as { tableId?: string }
  if (!body.tableId) throw unprocessable('tableId required')
  db.assignTable(id, body.tableId)
  return { ok: true, reservation: db.getReservation(id) }
}))

// ============================================================================
// ADMIN — layouts
// ============================================================================

app.get('/api/admin/layouts', handle(() => ({
  layouts: db.listLayouts(),
  activeDisplay: db.getActiveLayout('display'),
  activeOrder: db.getActiveLayout('order'),
})))

app.post('/api/admin/layouts', handle(async c => {
  const body = (await c.req.json()) as { pageType?: string; layoutType?: string }
  const VALID_TYPES = ['standard-list', 'dim-sum-grid', 'card-grid', 'traditional-chinese']
  const pageType = (body?.pageType === 'order' ? 'order' : 'display') as 'display' | 'order'
  const layoutType = (VALID_TYPES.includes(body?.layoutType ?? '') ? body!.layoutType : 'standard-list') as 'standard-list' | 'dim-sum-grid' | 'card-grid' | 'traditional-chinese'
  return db.createLayout(pageType, layoutType)
}))

app.post('/api/admin/layouts/init', handle(async c => {
  const body = (await c.req.json()) as { pageType?: string }
  return { ok: true, pageType: body?.pageType ?? 'display' }
}))

app.post('/api/admin/layouts/migrate', handle(() => ({ ok: true })))

app.put('/api/admin/layouts/:id', handle(async c => {
  const id = param(c, 'id')
  const body = (await c.req.json()) as Record<string, unknown>
  db.getDb().prepare('UPDATE layouts SET config = ? WHERE id = ?').run(JSON.stringify(body), id)
  return { ok: true }
}))

app.delete('/api/admin/layouts/:id', handle(c => {
  db.getDb().prepare('DELETE FROM layouts WHERE id = ?').run(param(c, 'id'))
  return { ok: true }
}))

app.post('/api/admin/layouts/:id/activate', handle(c => {
  const id = param(c, 'id')
  const layout = db.getDb().prepare('SELECT pageType FROM layouts WHERE id = ?').get(id) as { pageType: string } | undefined
  if (layout) {
    db.getDb().prepare('UPDATE layouts SET isActive = 0 WHERE pageType = ?').run(layout.pageType)
    db.getDb().prepare('UPDATE layouts SET isActive = 1 WHERE id = ?').run(id)
  }
  return { ok: true }
}))

// ============================================================================
// ADMIN — displays / TV
// ============================================================================

app.get('/api/admin/displays', handle(c => {
  const slug = c.req.query().slug
  if (slug) {
    const screen = db.getTvScreen(slug)
    if (!screen) throw notFound('screen not found')
    return { screen, sections: db.getDisplaySections(slug) }
  }
  return { screens: db.listTvScreens() }
}))

app.post('/api/admin/displays', handle(async c => {
  const body = (await c.req.json()) as { slug?: string; title?: string; subtitle?: string; defaultCategory?: string }
  if (!body.slug || !body.title) throw unprocessable('slug and title required')
  const rawDb = db.getDb()
  rawDb.prepare(`INSERT INTO tv_screens (slug, title, subtitle, defaultCategory, isTvScreen, archived, createdAt) VALUES (?, ?, ?, ?, 1, 0, ?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title, subtitle=excluded.subtitle, defaultCategory=excluded.defaultCategory`).run(body.slug, body.title, body.subtitle ?? null, body.defaultCategory ?? null, Date.now())
  return { ok: true, slug: body.slug }
}))

app.patch('/api/admin/displays/:slug', handle(async c => {
  const slug = param(c, 'slug')
  const body = (await c.req.json()) as { title?: string; subtitle?: string; defaultCategory?: string; archived?: boolean }
  const rawDb = db.getDb()
  rawDb.prepare('UPDATE tv_screens SET title = COALESCE(?, title), subtitle = COALESCE(?, subtitle), defaultCategory = COALESCE(?, defaultCategory), archived = COALESCE(?, archived) WHERE slug = ?').run(body.title ?? null, body.subtitle ?? null, body.defaultCategory ?? null, body.archived == null ? null : (body.archived ? 1 : 0), slug)
  return { ok: true }
}))

app.get('/api/admin/displays/states', handle(() => {
  const screens = db.listTvScreens()
  return { states: screens.map(s => ({ slug: s.slug, active: (db.getSetting(`display.active.${s.slug}`) ?? '1') !== '0' })) }
}))

app.post('/api/admin/displays/toggle', handle(async c => {
  const body = (await c.req.json()) as { slug?: string }
  if (!body.slug) throw unprocessable('slug required')
  const current = db.getSetting(`display.active.${body.slug}`) ?? '1'
  db.setSetting(`display.active.${body.slug}`, current === '1' ? '0' : '1')
  return { ok: true, active: current !== '1' }
}))

app.post('/api/admin/displays/:slug/toggle-active', handle(c => {
  const slug = param(c, 'slug')
  const current = db.getSetting(`display.active.${slug}`) ?? '1'
  db.setSetting(`display.active.${slug}`, current === '1' ? '0' : '1')
  return { ok: true, active: current !== '1' }
}))

app.get('/api/admin/displays/:slug/sections', handle(c => {
  return { sections: db.getDisplaySections(param(c, 'slug')) }
}))

app.put('/api/admin/displays/:slug/sections', handle(async c => {
  const slug = param(c, 'slug')
  const body = (await c.req.json()) as { sections?: { id?: string; sortOrder?: number; config?: unknown }[] }
  const rawDb = db.getDb()
  rawDb.prepare('DELETE FROM display_sections WHERE slug = ?').run(slug)
  const stmt = rawDb.prepare('INSERT INTO display_sections (id, slug, sortOrder, config) VALUES (?, ?, ?, ?)')
  for (const s of body.sections ?? []) {
    stmt.run(s.id ?? crypto.randomUUID(), slug, s.sortOrder ?? 0, JSON.stringify(s.config ?? {}))
  }
  return { ok: true }
}))

// ============================================================================
// ADMIN — canvas
// ============================================================================

app.get('/api/canvas/:slug', handle(c => {
  const doc = db.getCanvasDoc(param(c, 'slug'))
  if (!doc) throw notFound('canvas not found')
  return doc
}))

app.put('/api/canvas/:slug', handle(async c => {
  const slug = param(c, 'slug')
  const body = (await c.req.json()) as { doc?: string }
  if (!body.doc) throw unprocessable('doc required')
  db.getDb().prepare('INSERT INTO canvas_docs (slug, doc, published, updatedAt) VALUES (?, ?, 0, ?) ON CONFLICT(slug) DO UPDATE SET doc = excluded.doc, updatedAt = excluded.updatedAt').run(slug, body.doc, Date.now())
  return { ok: true }
}))

app.post('/api/canvas/:slug/publish', handle(c => {
  const slug = param(c, 'slug')
  const canvas = db.getCanvasDoc(slug)
  if (!canvas) throw notFound('canvas not found')
  db.getDb().prepare('UPDATE canvas_docs SET published = 1, updatedAt = ? WHERE slug = ?').run(Date.now(), slug)
  return { ok: true, published: true }
}))

// ============================================================================
// ADMIN — events / catering / school meals
// ============================================================================

app.get('/api/admin/events', handle(() => ({
  packages: db.listEventPackages(),
  catering: db.listCateringMenus(),
  schoolMeals: db.listSchoolMeals(),
})))

function adminCrud(prefix: string, table: string) {
  app.get(`/api/admin/events/${prefix}`, handle(() => ({ items: db.getDb().prepare(`SELECT * FROM ${table} ORDER BY name`).all() })))
  app.post(`/api/admin/events/${prefix}`, handle(async c => {
    const body = (await c.req.json()) as Record<string, unknown>
    const id = crypto.randomUUID()
    // Minimal insert — store the whole payload as JSON in the name/description columns via dynamic insert.
    const rawDb = db.getDb()
    type ColInfo = { name: string; notnull: number; dflt_value: string | null }
    const cols = rawDb.prepare(`PRAGMA table_info(${table})`).all() as ColInfo[]
    const colNames = cols.map(c => c.name)
    const useCols = colNames.filter(c => c !== 'id' && c !== 'createdAt')
    const values = new Map<string, SQLInputValue>([['id', id], ['createdAt', Date.now()]])
    for (const col of useCols) { values.set(col, (body[col] ?? null) as SQLInputValue) }
    const insertCols = ['id', ...useCols, 'createdAt']
    const insertParams: SQLInputValue[] = insertCols.map(k => values.get(k)!)
    rawDb.prepare(`INSERT INTO ${table} (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`).run(...insertParams)
    return { ok: true, id }
  }))
  app.put(`/api/admin/events/${prefix}/:id`, handle(async c => {
    const id = param(c, 'id')
    const body = (await c.req.json()) as Record<string, unknown>
    const sets: string[] = []
    const vals: SQLInputValue[] = []
    for (const [k, v] of Object.entries(body)) { sets.push(`${k} = ?`); vals.push(typeof v === 'object' ? JSON.stringify(v) : (v as SQLInputValue)) }
    if (sets.length) { vals.push(id); db.getDb().prepare(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`).run(...vals) }
    return { ok: true }
  }))
  app.delete(`/api/admin/events/${prefix}/:id`, handle(c => {
    db.getDb().prepare(`DELETE FROM ${table} WHERE id = ?`).run(param(c, 'id'))
    return { ok: true }
  }))
}
adminCrud('packages', 'event_packages')
adminCrud('catering', 'catering_menus')
adminCrud('schools', 'school_meals')

// ============================================================================
// ADMIN — gallery
// ============================================================================

app.get('/api/admin/media', handle(() => ({ images: db.listGalleryImages() })))

app.post('/api/admin/gallery/index', handle(async c => {
  const body = (await c.req.json()) as { title?: string; category?: string; url?: string; sortOrder?: number }
  if (!body.url) throw unprocessable('url required')
  const id = crypto.randomUUID()
  db.getDb().prepare('INSERT INTO gallery_images (id, title, category, url, sortOrder, createdAt) VALUES (?, ?, ?, ?, ?, ?)').run(id, body.title ?? null, body.category ?? 'food', body.url, body.sortOrder ?? 0, Date.now())
  return { ok: true, id }
}))

app.delete('/api/admin/gallery/:id', handle(c => {
  db.getDb().prepare('DELETE FROM gallery_images WHERE id = ?').run(param(c, 'id'))
  return { ok: true }
}))

// ============================================================================
// ADMIN — settings / branding / theme / schedule / stores
// ============================================================================

app.get('/api/admin/settings/theme', handle(() => {
  return { theme: JSON.parse(db.getSetting('theme') ?? '{}') }
}))
app.put('/api/admin/settings/theme', handle(async c => {
  const body = await c.req.json()
  db.setSetting('theme', JSON.stringify(body))
  return { ok: true }
}))
app.delete('/api/admin/settings/theme', handle(() => {
  db.setSetting('theme', '{}')
  return { ok: true }
}))

app.get('/api/admin/settings/presets', handle(() => ({
  presets: [{ name: 'classic', label: 'Classic Red' }, { name: 'jade', label: 'Jade Green' }, { name: 'gold', label: 'Royal Gold' }],
})))
app.get('/api/admin/settings/presets/:name', handle(c => {
  const presets: Record<string, { primary: string; accent: string }> = { classic: { primary: '#e83636', accent: '#1a1a1a' }, jade: { primary: '#0f766e', accent: '#1a1a1a' }, gold: { primary: '#d4a017', accent: '#1a1a1a' } }
  return { preset: presets[param(c, 'name')] ?? presets.classic }
}))
app.post('/api/admin/settings/presets', handle(async c => {
  const body = (await c.req.json()) as { name?: string }
  if (!body.name) throw unprocessable('name required')
  db.setSetting(`preset.${body.name}`, JSON.stringify(body))
  return { ok: true }
}))

app.get('/api/admin/branding', handle(() => ({ branding: JSON.parse(db.getSetting('branding') ?? '{}') })))
app.put('/api/admin/branding', handle(async c => { db.setSetting('branding', JSON.stringify(await c.req.json())); return { ok: true } }))

app.get('/api/admin/settings/schedule', handle(() => ({ schedule: JSON.parse(db.getSetting('schedule') ?? '{}') })))
app.put('/api/admin/settings/schedule', handle(async c => { db.setSetting('schedule', JSON.stringify(await c.req.json())); return { ok: true } }))

app.get('/api/admin/stores', handle(() => {
  const rows = db.getDb().prepare('SELECT id, name, slug, address, phone, isActive FROM stores ORDER BY name').all() as { id: string; name: string; slug: string; address: string | null; phone: string | null; isActive: number }[]
  return { stores: rows }
}))
app.post('/api/admin/stores', handle(async c => {
  const body = (await c.req.json()) as { name?: string; slug?: string; address?: string; phone?: string }
  if (!body.name || !body.slug) throw unprocessable('name and slug required')
  const now = Date.now()
  db.getDb().prepare('INSERT INTO stores (id, name, slug, address, phone, timezone, currency, isActive, settings, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)').run(crypto.randomUUID(), body.name, body.slug, body.address ?? null, body.phone ?? null, 'Europe/Prague', 'CZK', '{}', now, now)
  return { ok: true }
}))
app.patch('/api/admin/stores/:id', handle(async c => {
  const id = param(c, 'id')
  const body = (await c.req.json()) as Record<string, unknown>
  const sets: string[] = []; const vals: SQLInputValue[] = []
  for (const [k, v] of Object.entries(body)) { sets.push(`${k} = ?`); vals.push(typeof v === 'object' ? JSON.stringify(v) : (v as SQLInputValue)) }
  if (sets.length) { vals.push(id); db.getDb().prepare(`UPDATE stores SET ${sets.join(', ')} WHERE id = ?`).run(...vals) }
  return { ok: true }
}))

// ============================================================================
// QR SCAN REDIRECT  /t/:token
// ============================================================================

app.get('/t/:token', handle(c => {
  const token = param(c, 'token')
  const q = c.req.query()
  const rawDb = db.getDb()
  const existing = rawDb.prepare('SELECT id, isActive FROM qr_codes WHERE token = ?').get(token) as { id: string; isActive: number } | undefined
  if (!existing) return c.redirect('/order?scan=invalid', 302)
  if (!existing.isActive) return c.redirect('/order?scan=inactive', 302)
  const { session, table } = openSessionFromScan(token)
  const displayLabel = q.t ?? table.label
  setCookie(c, 'table_session', session.token, { httpOnly: true, sameSite: 'lax', secure: isSecure(c), maxAge: 60 * 60 * 12, path: '/' })
  setCookie(c, 'table_label', `${displayLabel}${q.s ? ` · ${q.s} seats` : ''}`, { httpOnly: false, sameSite: 'lax', secure: isSecure(c), maxAge: 60 * 60 * 12, path: '/' })
  return c.redirect('/order', 302)
}))

// ============================================================================
// HEALTH
// ============================================================================

app.get('/api/health', handle(() => ({ ok: true, ts: Date.now() })))

// --- Node bootstrap (Bun auto-serves the default export; Node needs this) ---
declare const Bun: { serve: unknown } | undefined
if (typeof Bun === 'undefined') {
  const { serve } = await import('@hono/node-server')
  const PORT = Number(process.env.PORT ?? 3001)
  serve({ fetch: app.fetch, port: PORT }, () => {
    console.log(`[fulala] API listening on http://localhost:${PORT}`)
  })
}

export default app
