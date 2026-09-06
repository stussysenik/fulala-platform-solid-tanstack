// ============================================================================
// SQLite — connection, schema, repository. Single file, single restaurant.
// Ported 1:1 from the reference Nuxt service.
// ============================================================================

import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { SQLInputValue, SQLOutputValue } from 'node:sqlite'
import type { Category, GameProfile, LedgerEvent, MenuItem, Order, Role } from './types.ts'
import { resolveUser } from './auth.ts'
import { GENESIS_HASH } from './domain.ts'

// --- connection ----------------------------------------------------------

function dbPath(): string {
  if (process.env.DATA_DIR) return resolve(process.env.DATA_DIR, 'fulala.db')
  if (process.env.VERCEL) return resolve('/tmp/data', 'fulala.db')
  return resolve(process.cwd(), 'data/fulala.db')
}

let _db: DatabaseSync | null = null

export function getDb(): DatabaseSync {
  if (_db) return _db
  const p = dbPath()
  mkdirSync(dirname(p), { recursive: true })
  _db = new DatabaseSync(p)
  _db.exec('PRAGMA journal_mode = WAL')
  _db.exec('PRAGMA foreign_keys = ON')
  _db.exec(SCHEMA)
  migrateColumns(_db)
  return _db
}

function migrateColumns(db: DatabaseSync): void {
  const ensureColumn = (table: string, column: string, definition: string): void => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
    if (!cols.some(c => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
    }
  }
  ensureColumn('menu_items', 'nameGerman', 'TEXT')
  ensureColumn('menu_items', 'portionGrams', 'INTEGER')
  ensureColumn('menu_items', 'servingSize', 'TEXT')
  ensureColumn('menu_items', 'priceTiers', 'TEXT')
  ensureColumn('menu_items', 'itemCode', 'TEXT')
  ensureColumn('tv_screens', 'season', 'TEXT')
  ensureColumn('categories', 'storeId', 'TEXT REFERENCES stores(id)')
  ensureColumn('menu_items', 'storeId', 'TEXT REFERENCES stores(id)')
  ensureColumn('orders', 'storeId', 'TEXT REFERENCES stores(id)')
  ensureColumn('floor_plans', 'storeId', 'TEXT REFERENCES stores(id)')
  ensureColumn('dining_tables', 'storeId', 'TEXT REFERENCES stores(id)')
  ensureColumn('reservations', 'storeId', 'TEXT REFERENCES stores(id)')
  ensureColumn('tv_screens', 'storeId', 'TEXT REFERENCES stores(id)')
  ensureColumn('canvas_docs', 'storeId', 'TEXT REFERENCES stores(id)')
  ensureColumn('users', 'storeId', 'TEXT REFERENCES stores(id)')
}

export function closeDb(): void {
  if (_db) {
    _db.close()
    _db = null
  }
}

// --- schema --------------------------------------------------------------

const SCHEMA = `
CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  address TEXT, phone TEXT, timezone TEXT NOT NULL DEFAULT 'Europe/Prague',
  currency TEXT NOT NULL DEFAULT 'CZK', isActive INTEGER NOT NULL DEFAULT 1,
  settings TEXT NOT NULL DEFAULT '{}', createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY, cardUid TEXT NOT NULL UNIQUE, storeId TEXT REFERENCES stores(id),
  name TEXT, email TEXT, phone TEXT, avatarEmoji TEXT DEFAULT '🥟',
  points INTEGER NOT NULL DEFAULT 0, lifetimePoints INTEGER NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT 'dough', visits INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0, lastVisit INTEGER,
  achievements TEXT NOT NULL DEFAULT '[]', preferences TEXT NOT NULL DEFAULT '{}',
  paymentMethodId TEXT, nfcToken TEXT, isActive INTEGER NOT NULL DEFAULT 1,
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_members_card ON members(cardUid);
CREATE INDEX IF NOT EXISTS idx_members_store ON members(storeId);
CREATE TABLE IF NOT EXISTS member_transactions (
  id TEXT PRIMARY KEY, memberId TEXT NOT NULL REFERENCES members(id),
  storeId TEXT REFERENCES stores(id), type TEXT NOT NULL,
  pointsDelta INTEGER NOT NULL DEFAULT 0, amount INTEGER, orderId TEXT,
  description TEXT, actor TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_member ON member_transactions(memberId);
CREATE INDEX IF NOT EXISTS idx_tx_at ON member_transactions(at);
CREATE TABLE IF NOT EXISTS achievements (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
  icon TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'ordering',
  threshold INTEGER NOT NULL, metric TEXT NOT NULL,
  pointsReward INTEGER NOT NULL DEFAULT 0, isActive INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, displayName TEXT NOT NULL,
  displayNameLocal TEXT, subtitle TEXT, sortOrder INTEGER NOT NULL DEFAULT 0,
  isActive INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, price INTEGER NOT NULL,
  categoryId TEXT NOT NULL REFERENCES categories(id), isAvailable INTEGER NOT NULL DEFAULT 1,
  archivedAt INTEGER, sortOrder INTEGER NOT NULL DEFAULT 0, imageUrl TEXT,
  allergens TEXT, nameLocal TEXT, nameChinese TEXT, nameGerman TEXT, signatureEmoji TEXT,
  quantity TEXT, isSweet INTEGER, isFeatured INTEGER, isGlutenFree INTEGER,
  portionGrams INTEGER, servingSize TEXT, priceTiers TEXT, itemCode TEXT,
  optionGroups TEXT, dietaryTags TEXT, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_menu_category ON menu_items(categoryId);
CREATE INDEX IF NOT EXISTS idx_menu_available ON menu_items(isAvailable, archivedAt);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, orderType TEXT NOT NULL, fulfilment TEXT, status TEXT NOT NULL DEFAULT 'pending',
  channel TEXT NOT NULL DEFAULT 'main', tableToken TEXT, tableSessionId TEXT REFERENCES table_sessions(id),
  dayKey TEXT, dailyNumber INTEGER,
  customerName TEXT, customerPhone TEXT, deliveryAddress TEXT,
  fulfilAt INTEGER, subtotal INTEGER NOT NULL DEFAULT 0, tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0, note TEXT, createdBy TEXT NOT NULL, createdAt INTEGER NOT NULL, dueAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_due ON orders(dueAt);
CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(tableSessionId);
CREATE INDEX IF NOT EXISTS idx_orders_day ON orders(dayKey, dailyNumber);
CREATE INDEX IF NOT EXISTS idx_orders_type_due ON orders(orderType, dueAt);
CREATE TABLE IF NOT EXISTS order_lines (
  id TEXT PRIMARY KEY, orderId TEXT NOT NULL REFERENCES orders(id), menuItemId TEXT NOT NULL,
  name TEXT NOT NULL, unitPrice INTEGER NOT NULL, quantity INTEGER NOT NULL,
  options TEXT NOT NULL DEFAULT '[]', note TEXT, sortOrder INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY, orderId TEXT NOT NULL REFERENCES orders(id), tender TEXT NOT NULL,
  amount INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', externalRef TEXT, createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS order_ledger (
  id TEXT PRIMARY KEY, orderId TEXT NOT NULL REFERENCES orders(id), type TEXT NOT NULL,
  status TEXT, tender TEXT, amount INTEGER, note TEXT, actor TEXT NOT NULL,
  at INTEGER NOT NULL, prevHash TEXT NOT NULL, hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ledger_order ON order_ledger(orderId);
CREATE TABLE IF NOT EXISTS game_profiles (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1, streak INTEGER NOT NULL DEFAULT 0,
  ordersPlaced INTEGER NOT NULL DEFAULT 0, achievements TEXT NOT NULL DEFAULT '[]',
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  passwordHash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'waiter',
  isActive INTEGER NOT NULL DEFAULT 1, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role, isActive);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id),
  token TEXT NOT NULL UNIQUE, expiresAt INTEGER NOT NULL, createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(userId);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expiresAt);

CREATE TABLE IF NOT EXISTS login_attempts (
  id TEXT PRIMARY KEY, email TEXT, ip TEXT, success INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_email ON login_attempts(email, createdAt);

CREATE TABLE IF NOT EXISTS floor_plans (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, level TEXT,
  sortOrder INTEGER NOT NULL DEFAULT 0, isActive INTEGER NOT NULL DEFAULT 1, createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_floor_active ON floor_plans(isActive);

CREATE TABLE IF NOT EXISTS dining_tables (
  id TEXT PRIMARY KEY, floorId TEXT REFERENCES floor_plans(id),
  label TEXT NOT NULL, seats INTEGER NOT NULL DEFAULT 2, status TEXT NOT NULL DEFAULT 'free',
  posX REAL, posY REAL, sortOrder INTEGER NOT NULL DEFAULT 0, isActive INTEGER NOT NULL DEFAULT 1, createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tables_floor ON dining_tables(floorId, label);
CREATE INDEX IF NOT EXISTS idx_tables_status ON dining_tables(status);
CREATE INDEX IF NOT EXISTS idx_tables_active ON dining_tables(isActive);

CREATE TABLE IF NOT EXISTS qr_codes (
  id TEXT PRIMARY KEY, tableId TEXT REFERENCES dining_tables(id),
  token TEXT NOT NULL UNIQUE, url TEXT, isActive INTEGER NOT NULL DEFAULT 1,
  createdAt INTEGER NOT NULL, rotatedAt INTEGER
);
CREATE INDEX IF NOT EXISTS idx_qr_token ON qr_codes(token);
CREATE INDEX IF NOT EXISTS idx_qr_table ON qr_codes(tableId, isActive);

CREATE TABLE IF NOT EXISTS table_sessions (
  id TEXT PRIMARY KEY, tableId TEXT REFERENCES dining_tables(id),
  token TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'open',
  dayKey TEXT, openedAt INTEGER NOT NULL, closedAt INTEGER
);
CREATE INDEX IF NOT EXISTS idx_tbsession_table ON table_sessions(tableId, status);
CREATE INDEX IF NOT EXISTS idx_tbsession_day ON table_sessions(dayKey);

CREATE TABLE IF NOT EXISTS order_counters (
  id TEXT PRIMARY KEY, dayKey TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'main',
  counter INTEGER NOT NULL DEFAULT 0, UNIQUE(dayKey, channel)
);
CREATE INDEX IF NOT EXISTS idx_counter_day_channel ON order_counters(dayKey, channel);

CREATE TABLE IF NOT EXISTS print_jobs (
  id TEXT PRIMARY KEY, orderId TEXT REFERENCES orders(id),
  jobType TEXT NOT NULL DEFAULT 'receipt', status TEXT NOT NULL DEFAULT 'pending',
  payload TEXT, attempts INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL, completedAt INTEGER
);
CREATE INDEX IF NOT EXISTS idx_print_status ON print_jobs(status, createdAt);
CREATE INDEX IF NOT EXISTS idx_print_order ON print_jobs(orderId);

CREATE TABLE IF NOT EXISTS ledger_head (
  orderId TEXT PRIMARY KEY REFERENCES orders(id), hash TEXT NOT NULL, updatedAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS menu_audit (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  actorId TEXT NOT NULL,
  actorRole TEXT NOT NULL,
  actorName TEXT,
  entityType TEXT NOT NULL,
  entityId TEXT NOT NULL,
  action TEXT NOT NULL,
  beforeJson TEXT,
  afterJson TEXT,
  prevHash TEXT NOT NULL,
  hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_menu_audit_entity ON menu_audit(entityType, entityId);
CREATE INDEX IF NOT EXISTS idx_menu_audit_actor ON menu_audit(actorId);
CREATE INDEX IF NOT EXISTS idx_menu_audit_at ON menu_audit(at);

CREATE TABLE IF NOT EXISTS menu_audit_head (
  singleton INTEGER PRIMARY KEY DEFAULT 1 CHECK (singleton = 1),
  hash TEXT NOT NULL,
  updatedAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY, reservationType TEXT NOT NULL DEFAULT 'table',
  guestName TEXT NOT NULL, phone TEXT NOT NULL, email TEXT,
  partySize INTEGER NOT NULL DEFAULT 2, date TEXT NOT NULL, timeSlot TEXT NOT NULL,
  endTime TEXT, eventType TEXT, specialRequests TEXT,
  status TEXT NOT NULL DEFAULT 'pending', tableId TEXT,
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_res_date ON reservations(date, status);
CREATE INDEX IF NOT EXISTS idx_res_phone ON reservations(phone);

CREATE TABLE IF NOT EXISTS gallery_images (
  id TEXT PRIMARY KEY, title TEXT, category TEXT NOT NULL DEFAULT 'food',
  url TEXT NOT NULL, sortOrder INTEGER NOT NULL DEFAULT 0,
  createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gallery_cat ON gallery_images(category);

CREATE TABLE IF NOT EXISTS tv_screens (
  slug TEXT PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT,
  defaultCategory TEXT, isTvScreen INTEGER NOT NULL DEFAULT 1,
  archived INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS display_sections (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL, sortOrder INTEGER NOT NULL DEFAULT 0,
  config TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_disp_sections_slug ON display_sections(slug, sortOrder);

CREATE TABLE IF NOT EXISTS canvas_docs (
  slug TEXT PRIMARY KEY, doc TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0,
  updatedAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_packages (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
  minGuests INTEGER NOT NULL DEFAULT 10, maxGuests INTEGER NOT NULL DEFAULT 50,
  pricePerPerson INTEGER NOT NULL DEFAULT 0, depositRequired INTEGER NOT NULL DEFAULT 0,
  includedItems TEXT NOT NULL DEFAULT '[]', isActive INTEGER NOT NULL DEFAULT 1,
  createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS catering_menus (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
  minOrderAmount INTEGER NOT NULL DEFAULT 0, deliveryRadius INTEGER,
  items TEXT NOT NULL DEFAULT '[]', isActive INTEGER NOT NULL DEFAULT 1,
  createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS school_meals (
  id TEXT PRIMARY KEY, weekNumber INTEGER NOT NULL, year INTEGER NOT NULL,
  dayOfWeek TEXT NOT NULL, items TEXT NOT NULL DEFAULT '[]',
  pricePerMeal INTEGER NOT NULL DEFAULT 0, isActive INTEGER NOT NULL DEFAULT 1,
  createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_school_meals_week ON school_meals(year, weekNumber);

CREATE TABLE IF NOT EXISTS layouts (
  id TEXT PRIMARY KEY, pageType TEXT NOT NULL DEFAULT 'display',
  layoutType TEXT NOT NULL DEFAULT 'standard-list',
  config TEXT NOT NULL DEFAULT '{}', isActive INTEGER NOT NULL DEFAULT 0,
  createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_layouts_page_type ON layouts(pageType);
`

// --- mappers -------------------------------------------------------------

const j = (v: unknown) => (v == null ? [] : JSON.parse(v as string))

function rowToCategory(r: Record<string, unknown>): Category {
  return {
    id: r.id as string,
    name: r.name as string,
    displayName: r.displayName as string,
    displayNameLocal: r.displayNameLocal as string | undefined,
    subtitle: r.subtitle as string | undefined,
    sortOrder: r.sortOrder as number,
    isActive: Boolean(r.isActive),
  }
}

function rowToMenuItem(r: Record<string, unknown>): MenuItem {
  return {
    id: r.id as string,
    name: r.name as string,
    description: r.description as string | undefined,
    price: r.price as number,
    categoryId: r.categoryId as string,
    isAvailable: Boolean(r.isAvailable),
    archivedAt: r.archivedAt as number | undefined,
    sortOrder: r.sortOrder as number,
    imageUrl: r.imageUrl as string | undefined,
    allergens: j(r.allergens) as string[],
    nameLocal: r.nameLocal as string | undefined,
    nameChinese: r.nameChinese as string | undefined,
    nameGerman: r.nameGerman as string | undefined,
    signatureEmoji: r.signatureEmoji as string | undefined,
    quantity: r.quantity as string | undefined,
    isSweet: Boolean(r.isSweet),
    isFeatured: Boolean(r.isFeatured),
    isGlutenFree: Boolean(r.isGlutenFree),
    portionGrams: r.portionGrams as number | undefined,
    servingSize: r.servingSize as string | undefined,
    priceTiers: j(r.priceTiers) as MenuItem['priceTiers'],
    itemCode: r.itemCode as string | undefined,
    optionGroups: j(r.optionGroups) as MenuItem['optionGroups'],
    dietaryTags: j(r.dietaryTags) as MenuItem['dietaryTags'],
  }
}

// --- menu repo -----------------------------------------------------------

export function listCategories(): Category[] {
  return getDb()
    .prepare('SELECT * FROM categories WHERE isActive = 1 ORDER BY sortOrder')
    .all()
    .map(rowToCategory)
}

export function getCategoryById(id: string): Category | undefined {
  const row = getDb().prepare('SELECT * FROM categories WHERE id = ?').get(id)
  return row ? rowToCategory(row as Record<string, unknown>) : undefined
}

export function listMenuItems(activeOnly = true): MenuItem[] {
  const where = activeOnly ? 'WHERE isAvailable = 1 AND archivedAt IS NULL' : ''
  return getDb()
    .prepare(`SELECT * FROM menu_items ${where} ORDER BY categoryId, sortOrder`)
    .all()
    .map(rowToMenuItem)
}

export function getMenuItem(id: string): MenuItem | undefined {
  const row = getDb().prepare('SELECT * FROM menu_items WHERE id = ?').get(id)
  return row ? rowToMenuItem(row as Record<string, unknown>) : undefined
}

export function listMenuByCategory(
  includeUnavailable = false,
): { category: Category; items: MenuItem[] }[] {
  const categories = listCategories()
  const items = listMenuItems(!includeUnavailable)
  const byCat = new Map<string, MenuItem[]>()
  for (const it of items) {
    const arr = byCat.get(it.categoryId) ?? []
    arr.push(it)
    byCat.set(it.categoryId, arr)
  }
  return categories.map(c => ({ category: c, items: byCat.get(c.id) ?? [] }))
}

export function updateMenuItem(id: string, patch: Partial<MenuItem>): void {
  const sets: string[] = []
  const vals: SQLInputValue[] = []
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue
    sets.push(`${k} = ?`)
    if (Array.isArray(v)) vals.push(JSON.stringify(v))
    else if (typeof v === 'boolean') vals.push(v ? 1 : 0)
    else vals.push(v as SQLInputValue)
  }
  if (sets.length === 0) return
  vals.push(Date.now(), id)
  getDb()
    .prepare(`UPDATE menu_items SET ${sets.join(', ')}, updatedAt = ? WHERE id = ?`)
    .run(...vals)
}

export function createMenuItem(item: Omit<MenuItem, 'createdAt' | 'updatedAt'>): MenuItem {
  const now = Date.now()
  const full: MenuItem = { ...item, createdAt: now, updatedAt: now }
  getDb()
    .prepare(
      `INSERT INTO menu_items (id, name, description, price, categoryId, isAvailable, archivedAt, sortOrder, imageUrl, allergens, nameLocal, nameChinese, nameGerman, signatureEmoji, quantity, isSweet, isFeatured, isGlutenFree, portionGrams, servingSize, priceTiers, itemCode, optionGroups, dietaryTags, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      full.id, full.name, full.description ?? null, full.price, full.categoryId,
      full.isAvailable ? 1 : 0, full.archivedAt ?? null, full.sortOrder, full.imageUrl ?? null,
      full.allergens ? JSON.stringify(full.allergens) : null, full.nameLocal ?? null,
      full.nameChinese ?? null, full.nameGerman ?? null, full.signatureEmoji ?? null,
      full.quantity ?? null, full.isSweet ? 1 : 0, full.isFeatured ? 1 : 0,
      full.isGlutenFree ? 1 : 0, full.portionGrams ?? null, full.servingSize ?? null,
      full.priceTiers ? JSON.stringify(full.priceTiers) : null, full.itemCode ?? null,
      full.optionGroups ? JSON.stringify(full.optionGroups) : null,
      full.dietaryTags ? JSON.stringify(full.dietaryTags) : null, full.createdAt ?? null, full.updatedAt ?? null,
    )
  return full
}

export function archiveMenuItem(id: string): void {
  getDb()
    .prepare('UPDATE menu_items SET archivedAt = ?, updatedAt = ? WHERE id = ?')
    .run(Date.now(), Date.now(), id)
}

export function createCategory(cat: Omit<Category, 'isActive'> & { isActive?: boolean }): Category {
  const full: Category = { ...cat, isActive: cat.isActive ?? true }
  getDb()
    .prepare(
      `INSERT INTO categories (id, name, displayName, displayNameLocal, subtitle, sortOrder, isActive)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(full.id, full.name, full.displayName, full.displayNameLocal ?? null,
      full.subtitle ?? null, full.sortOrder, full.isActive ? 1 : 0)
  return full
}

export function updateCategory(id: string, patch: Partial<Category>): void {
  const sets: string[] = []
  const vals: SQLInputValue[] = []
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue
    sets.push(`${k} = ?`)
    vals.push(typeof v === 'boolean' ? (v ? 1 : 0) : (v as SQLInputValue))
  }
  if (sets.length === 0) return
  vals.push(id)
  getDb()
    .prepare(`UPDATE categories SET ${sets.join(', ')} WHERE id = ?`)
    .run(...vals)
}

export function listCategoriesIncludingInactive(): Category[] {
  return getDb().prepare('SELECT * FROM categories ORDER BY sortOrder').all().map(rowToCategory)
}

export function reorderItems(orderedIds: string[]): void {
  const stmt = getDb().prepare('UPDATE menu_items SET sortOrder = ? WHERE id = ?')
  for (let i = 0; i < orderedIds.length; i++) stmt.run(i, orderedIds[i]!)
}

export function reorderCategories(orderedIds: string[]): void {
  const stmt = getDb().prepare('UPDATE categories SET sortOrder = ? WHERE id = ?')
  for (let i = 0; i < orderedIds.length; i++) stmt.run(i, orderedIds[i]!)
}

export function setCategoryActive(id: string, isActive: boolean): void {
  getDb()
    .prepare('UPDATE categories SET isActive = ? WHERE id = ?')
    .run(isActive ? 1 : 0, id)
}

// --- orders repo ----------------------------------------------------------

export function getOrder(id: string): Order | undefined {
  const row = getDb().prepare('SELECT * FROM orders WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined
  if (!row) return undefined
  const lines = getDb()
    .prepare('SELECT * FROM order_lines WHERE orderId = ? ORDER BY sortOrder')
    .all(id) as Record<string, unknown>[]
  const payments = getDb().prepare('SELECT * FROM payments WHERE orderId = ?').all(id) as Record<
    string,
    unknown
  >[]
  return {
    ...row,
    lines: lines.map(l => ({ ...l, options: JSON.parse(l.options as string) })),
    payments,
  } as unknown as Order
}

export function listOrdersByStatus(status: string): Order[] {
  const rows = getDb()
    .prepare('SELECT * FROM orders WHERE status = ? ORDER BY dueAt')
    .all(status) as Record<string, unknown>[]
  return rows.map(r => getOrder(r.id as string)!).filter(Boolean)
}

export function listOpenOrders(): Order[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM orders WHERE status IN ('confirmed','preparing','ready') ORDER BY dueAt",
    )
    .all() as Record<string, unknown>[]
  return rows.map(r => getOrder(r.id as string)!).filter(Boolean)
}

export type PaymentStatusOf = 'paid' | 'unpaid' | 'partial' | 'refunded'

export function paymentStatusOf(orderId: string, terminal: boolean): PaymentStatusOf {
  const rows = getDb()
    .prepare('SELECT amount, status FROM payments WHERE orderId = ?')
    .all(orderId) as { amount: number; status: string }[]
  if (rows.length === 0) return terminal ? 'paid' : 'unpaid'
  const totalPaid = rows.filter(p => p.status === 'captured').reduce((s, p) => s + p.amount, 0)
  const order = getOrder(orderId)
  const total = order?.total ?? 0
  if (totalPaid >= total) return 'paid'
  if (totalPaid > 0) return 'partial'
  if (rows.some(p => p.status === 'refunded')) return 'refunded'
  return 'unpaid'
}

export function insertOrder(order: Order): void {
  const db = getDb()
  db.prepare(
    `INSERT INTO orders (id, orderType, fulfilment, status, channel, tableToken, tableSessionId, customerName, customerPhone, deliveryAddress, fulfilAt, dayKey, dailyNumber, subtotal, tax, total, note, createdBy, createdAt, dueAt)
     VALUES ($id, $orderType, $fulfilment, $status, $channel, $tableToken, $tableSessionId, $customerName, $customerPhone, $deliveryAddress, $fulfilAt, $dayKey, $dailyNumber, $subtotal, $tax, $total, $note, $createdBy, $createdAt, $dueAt)`,
  ).run({
    $id: order.id,
    $orderType: order.orderType,
    $fulfilment: order.fulfilment ?? null,
    $status: order.status,
    $channel: order.channel,
    $tableToken: order.tableToken ?? null,
    $tableSessionId: order.tableSessionId ?? null,
    $customerName: order.customerName ?? null,
    $customerPhone: order.customerPhone ?? null,
    $deliveryAddress: order.deliveryAddress ?? null,
    $fulfilAt: order.fulfilAt ?? null,
    $dayKey: order.dayKey ?? null,
    $dailyNumber: order.dailyNumber ?? null,
    $subtotal: order.subtotal,
    $tax: order.tax,
    $total: order.total,
    $note: order.note ?? null,
    $createdBy: order.createdBy,
    $createdAt: order.createdAt,
    $dueAt: order.dueAt,
  })
  const lineStmt = db.prepare(
    `INSERT INTO order_lines (id, orderId, menuItemId, name, unitPrice, quantity, options, note, sortOrder)
     VALUES ($id, $orderId, $menuItemId, $name, $unitPrice, $quantity, $options, $note, $sortOrder)`,
  )
  order.lines.forEach((l, i) => {
    lineStmt.run({
      $id: l.id,
      $orderId: order.id,
      $menuItemId: l.menuItemId,
      $name: l.name,
      $unitPrice: l.unitPrice,
      $quantity: l.quantity,
      $options: JSON.stringify(l.options),
      $note: l.note ?? null,
      $sortOrder: i,
    })
  })
}

export function updateOrderStatus(id: string, status: string): void {
  getDb().prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id)
}

// --- ledger repo ----------------------------------------------------------

export function appendLedger(event: LedgerEvent): void {
  getDb()
    .prepare(
      `INSERT INTO order_ledger (id, orderId, type, status, tender, amount, note, actor, at, prevHash, hash)
     VALUES ($id, $orderId, $type, $status, $tender, $amount, $note, $actor, $at, $prevHash, $hash)`,
    )
    .run({
      $id: event.id,
      $orderId: event.orderId,
      $type: event.type,
      $status: event.status ?? null,
      $tender: event.tender ?? null,
      $amount: event.amount ?? null,
      $note: event.note ?? null,
      $actor: event.actor,
      $at: event.at,
      $prevHash: event.prevHash,
      $hash: event.hash,
    })
}

export function ledgerHead(orderId: string): string | undefined {
  const row = getDb()
    .prepare('SELECT hash FROM order_ledger WHERE orderId = ? ORDER BY at DESC LIMIT 1')
    .get(orderId) as { hash: string } | undefined
  return row?.hash
}

// --- game repo ------------------------------------------------------------

export function getGameProfile(id: string): GameProfile | undefined {
  const row = getDb().prepare('SELECT * FROM game_profiles WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined
  if (!row) return undefined
  return {
    ...row,
    achievements: JSON.parse(row.achievements as string),
    kind: row.kind as GameProfile['kind'],
  } as GameProfile
}

export function upsertGameProfile(p: GameProfile): void {
  getDb()
    .prepare(
      `INSERT INTO game_profiles (id, kind, xp, level, streak, ordersPlaced, achievements, createdAt, updatedAt)
     VALUES ($id, $kind, $xp, $level, $streak, $ordersPlaced, $achievements, $createdAt, $updatedAt)
     ON CONFLICT(id) DO UPDATE SET xp=$xp, level=$level, streak=$streak, ordersPlaced=$ordersPlaced, achievements=$achievements, updatedAt=$updatedAt`,
    )
    .run({
      $id: p.id,
      $kind: p.kind,
      $xp: p.xp,
      $level: p.level,
      $streak: p.streak,
      $ordersPlaced: p.ordersPlaced,
      $achievements: JSON.stringify(p.achievements),
      $createdAt: p.createdAt,
      $updatedAt: p.updatedAt,
    } as never)
}

// --- auth repo -----------------------------------------------------------

export interface User {
  id: string
  email: string
  name: string
  passwordHash: string
  role: Role
  isActive: boolean
  createdAt: number
  updatedAt: number
}
export interface Session {
  id: string
  userId: string
  token: string
  expiresAt: number
  createdAt: number
}

function rowToUser(r: Record<string, unknown>): User {
  return {
    id: r.id as string,
    email: r.email as string,
    name: r.name as string,
    passwordHash: r.passwordHash as string,
    role: r.role as Role,
    isActive: Boolean(r.isActive),
    createdAt: r.createdAt as number,
    updatedAt: r.updatedAt as number,
  }
}

export function getUserByEmail(email: string): User | undefined {
  const row = getDb().prepare('SELECT * FROM users WHERE email = ?').get(email)
  return row ? rowToUser(row as Record<string, unknown>) : undefined
}

export function getUserById(id: string): User | undefined {
  const row = getDb().prepare('SELECT * FROM users WHERE id = ?').get(id)
  return row ? rowToUser(row as Record<string, unknown>) : undefined
}

export function createUser(u: User): void {
  getDb()
    .prepare(
      `INSERT INTO users (id, email, name, passwordHash, role, isActive, createdAt, updatedAt)
     VALUES ($id, $email, $name, $passwordHash, $role, $isActive, $createdAt, $updatedAt)`,
    )
    .run({
      $id: u.id,
      $email: u.email,
      $name: u.name,
      $passwordHash: u.passwordHash,
      $role: u.role,
      $isActive: u.isActive ? 1 : 0,
      $createdAt: u.createdAt,
      $updatedAt: u.updatedAt,
    } as never)
}

export function createSession(s: Session): void {
  getDb()
    .prepare(
      `INSERT INTO sessions (id, userId, token, expiresAt, createdAt) VALUES ($id, $userId, $token, $expiresAt, $createdAt)`,
    )
    .run({
      $id: s.id,
      $userId: s.userId,
      $token: s.token,
      $expiresAt: s.expiresAt,
      $createdAt: s.createdAt,
    } as never)
}

export function getSessionByToken(token: string): Session | undefined {
  const row = getDb().prepare('SELECT * FROM sessions WHERE token = ?').get(token)
  return row
    ? {
        id: row.id as string,
        userId: row.userId as string,
        token: row.token as string,
        expiresAt: row.expiresAt as number,
        createdAt: row.createdAt as number,
      }
    : undefined
}

export function deleteSession(token: string): void {
  getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token)
}

export function purgeExpiredSessions(): void {
  getDb().prepare('DELETE FROM sessions WHERE expiresAt < ?').run(Date.now())
}

// --- floor + tables + QR repo -------------------------------------------

export interface FloorPlan {
  id: string
  name: string
  level?: string
  sortOrder: number
  isActive: boolean
  createdAt: number
}
export interface DiningTable {
  id: string
  floorId?: string
  label: string
  seats: number
  status: string
  posX?: number
  posY?: number
  sortOrder: number
  isActive: boolean
  createdAt: number
}
export interface QrCode {
  id: string
  tableId?: string
  token: string
  url?: string
  isActive: boolean
  createdAt: number
  rotatedAt?: number
}

export function listFloorPlans(activeOnly = true): FloorPlan[] {
  const where = activeOnly ? 'WHERE isActive = 1' : ''
  return getDb()
    .prepare(`SELECT * FROM floor_plans ${where} ORDER BY sortOrder`)
    .all()
    .map(r => {
      const row = r as unknown as FloorPlan
      return { id: row.id, name: row.name, level: row.level, sortOrder: row.sortOrder, isActive: row.isActive, createdAt: row.createdAt }
    })
}

export function listDiningTables(activeOnly = true): DiningTable[] {
  const where = activeOnly ? 'WHERE isActive = 1' : ''
  return getDb()
    .prepare(`SELECT * FROM dining_tables ${where} ORDER BY sortOrder`)
    .all()
    .map(r => {
      const row = r as unknown as DiningTable
      return { id: row.id, floorId: row.floorId, label: row.label, seats: row.seats, status: row.status, posX: row.posX, posY: row.posY, sortOrder: row.sortOrder, isActive: row.isActive, createdAt: row.createdAt }
    })
}

export function getDiningTableByToken(token: string): DiningTable | undefined {
  const row = getDb()
    .prepare(
      'SELECT t.* FROM dining_tables t JOIN qr_codes q ON q.tableId = t.id WHERE q.token = ? AND q.isActive = 1',
    )
    .get(token) as Record<string, unknown> | undefined
  return row
    ? {
        id: row.id as string,
        floorId: row.floorId as string | undefined,
        label: row.label as string,
        seats: row.seats as number,
        status: row.status as string,
        posX: row.posX as number | undefined,
        posY: row.posY as number | undefined,
        sortOrder: row.sortOrder as number,
        isActive: Boolean(row.isActive),
        createdAt: row.createdAt as number,
      }
    : undefined
}

export function createQrCode(q: QrCode): void {
  getDb()
    .prepare(
      `INSERT INTO qr_codes (id, tableId, token, url, isActive, createdAt, rotatedAt) VALUES ($id, $tableId, $token, $url, $isActive, $createdAt, $rotatedAt)`,
    )
    .run({
      $id: q.id,
      $tableId: q.tableId ?? null,
      $token: q.token,
      $url: q.url ?? null,
      $isActive: q.isActive ? 1 : 0,
      $createdAt: q.createdAt,
      $rotatedAt: q.rotatedAt ?? null,
    } as never)
}

export function rotateQrCode(tableId: string, token: string, url: string): void {
  const now = Date.now()
  getDb()
    .prepare('UPDATE qr_codes SET isActive = 0, rotatedAt = ? WHERE tableId = ? AND isActive = 1')
    .run(now, tableId)
  createQrCode({ id: crypto.randomUUID(), tableId, token, url, isActive: true, createdAt: now })
}

// --- table sessions + numbering repo ------------------------------------

export interface TableSession {
  id: string
  tableId?: string
  token: string
  status: string
  dayKey?: string
  openedAt: number
  closedAt?: number
}

export function openTableSession(tableId: string): TableSession {
  const existing = getDb()
    .prepare("SELECT * FROM table_sessions WHERE tableId = ? AND status = 'open'")
    .get(tableId) as Record<string, unknown> | undefined
  if (existing)
    return {
      id: existing.id as string,
      tableId: existing.tableId as string | undefined,
      token: existing.token as string,
      status: existing.status as string,
      dayKey: existing.dayKey as string | undefined,
      openedAt: existing.openedAt as number,
      closedAt: existing.closedAt as number | undefined,
    }
  const s: TableSession = {
    id: crypto.randomUUID(),
    tableId,
    token: crypto.randomUUID(),
    status: 'open',
    dayKey: dayKeyNow(),
    openedAt: Date.now(),
  }
  getDb()
    .prepare(
      `INSERT INTO table_sessions (id, tableId, token, status, dayKey, openedAt) VALUES ($id, $tableId, $token, $status, $dayKey, $openedAt)`,
    )
    .run({
      $id: s.id,
      $tableId: s.tableId ?? null,
      $token: s.token,
      $status: s.status,
      $dayKey: s.dayKey ?? null,
      $openedAt: s.openedAt,
    } as never)
  return s
}

export function getTableSession(token: string): TableSession | undefined {
  const row = getDb().prepare('SELECT * FROM table_sessions WHERE token = ?').get(token)
  return row
    ? {
        id: row.id as string,
        tableId: row.tableId as string | undefined,
        token: row.token as string,
        status: row.status as string,
        dayKey: row.dayKey as string | undefined,
        openedAt: row.openedAt as number,
        closedAt: row.closedAt as number | undefined,
      }
    : undefined
}

export function getOpenTableSession(tableId: string): TableSession | undefined {
  const row = getDb()
    .prepare(
      "SELECT * FROM table_sessions WHERE tableId = ? AND status = 'open' ORDER BY openedAt DESC LIMIT 1",
    )
    .get(tableId)
  return row
    ? {
        id: row.id as string,
        tableId: row.tableId as string | undefined,
        token: row.token as string,
        status: row.status as string,
        dayKey: row.dayKey as string | undefined,
        openedAt: row.openedAt as number,
        closedAt: row.closedAt as number | undefined,
      }
    : undefined
}

export function closeTableSession(token: string): void {
  getDb()
    .prepare("UPDATE table_sessions SET status = 'closed', closedAt = ? WHERE token = ?")
    .run(Date.now(), token)
}

export function nextOrderNumber(dayKey: string, channel: string): number {
  const row = getDb()
    .prepare('SELECT counter FROM order_counters WHERE dayKey = ? AND channel = ?')
    .get(dayKey, channel) as { counter: number } | undefined
  const next = (row?.counter ?? 0) + 1
  getDb()
    .prepare(
      `INSERT INTO order_counters (id, dayKey, channel, counter) VALUES ($id, $dayKey, $channel, $counter)
     ON CONFLICT(dayKey, channel) DO UPDATE SET counter = $counter`,
    )
    .run({
      $id: `${dayKey}:${channel}`,
      $dayKey: dayKey,
      $channel: channel,
      $counter: next,
    } as never)
  return next
}

export function dayKeyNow(): string {
  return new Date().toISOString().slice(0, 10)
}

// --- ledger head repo -----------------------------------------------------

export function getLedgerHead(orderId: string): string {
  const row = getDb().prepare('SELECT hash FROM ledger_head WHERE orderId = ?').get(orderId) as
    | { hash: string }
    | undefined
  return row?.hash ?? GENESIS_HASH
}

export function setLedgerHead(orderId: string, hash: string): void {
  getDb()
    .prepare(
      `INSERT INTO ledger_head (orderId, hash, updatedAt) VALUES ($orderId, $hash, $updatedAt)
     ON CONFLICT(orderId) DO UPDATE SET hash = $hash, updatedAt = $updatedAt`,
    )
    .run({ $orderId: orderId, $hash: hash, $updatedAt: Date.now() } as never)
}

// --- current actor resolution ------------------------------------------

export interface MenuAuditActor {
  id: string
  role: string
  name?: string
}

export async function getCurrentActor(event: {
  node?: { req?: { headers?: Record<string, unknown> } }
}): Promise<MenuAuditActor> {
  let token: string | null = null
  const headers = event?.node?.req?.headers ?? {}
  const auth = headers.authorization
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    token = auth.slice(7)
  } else {
    const cookie = headers.cookie
    if (typeof cookie === 'string') {
      const match = cookie.match(/(?:^|;\s*)fulala_token=([^;]+)/)
      if (match) token = decodeURIComponent(match[1]!)
    }
  }
  if (token) {
    const user = resolveUser(token)
    if (user) return { id: user.id, role: user.role, name: user.name }
  }
  return { id: 'system', role: 'system', name: 'system' }
}

// --- menu audit repo ----------------------------------------------------

export interface MenuAuditInput {
  actor: MenuAuditActor
  entityType: 'item' | 'category'
  entityId: string
  action: 'create' | 'update' | 'delete' | 'toggle' | 'reorder'
  before?: unknown
  after?: unknown
}

function auditHead(): string {
  const row = getDb().prepare('SELECT hash FROM menu_audit_head WHERE singleton = 1').get() as
    | { hash: string }
    | undefined
  return row?.hash ?? GENESIS_HASH
}

async function sha256(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function recordMenuAudit(input: MenuAuditInput) {
  const at = Date.now()
  const prevHash = auditHead()
  const beforeJson = input.before === undefined ? null : JSON.stringify(input.before)
  const afterJson = input.after === undefined ? null : JSON.stringify(input.after)
  const body = JSON.stringify({
    at,
    actorId: input.actor.id,
    actorRole: input.actor.role,
    actorName: input.actor.name ?? null,
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    beforeJson,
    afterJson,
    prevHash,
  })
  const hash = await sha256(prevHash + body)
  const id = hash.slice(0, 16)
  getDb()
    .prepare(
      `INSERT INTO menu_audit
         (id, at, actorId, actorRole, actorName, entityType, entityId, action, beforeJson, afterJson, prevHash, hash)
       VALUES
         ($id, $at, $actorId, $actorRole, $actorName, $entityType, $entityId, $action, $beforeJson, $afterJson, $prevHash, $hash)`,
    )
    .run({
      $id: id,
      $at: at,
      $actorId: input.actor.id,
      $actorRole: input.actor.role,
      $actorName: input.actor.name ?? null,
      $entityType: input.entityType,
      $entityId: input.entityId,
      $action: input.action,
      $beforeJson: beforeJson,
      $afterJson: afterJson,
      $prevHash: prevHash,
      $hash: hash,
    })
  getDb()
    .prepare(
      `INSERT INTO menu_audit_head (singleton, hash, updatedAt) VALUES (1, $hash, $updatedAt)
       ON CONFLICT(singleton) DO UPDATE SET hash = $hash, updatedAt = $updatedAt`,
    )
    .run({ $hash: hash, $updatedAt: at } as never)
  return { id, at, hash }
}

export interface MenuAuditQuery {
  entityType?: 'item' | 'category'
  entityId?: string
  actorId?: string
  action?: string
  since?: number
  limit?: number
}

export function listMenuAudit(q: MenuAuditQuery = {}) {
  const where: string[] = []
  const params: Record<string, SQLInputValue> = {}
  if (q.entityType) {
    where.push('entityType = $entityType')
    params.$entityType = q.entityType
  }
  if (q.entityId) {
    where.push('entityId = $entityId')
    params.$entityId = q.entityId
  }
  if (q.actorId) {
    where.push('actorId = $actorId')
    params.$actorId = q.actorId
  }
  if (q.action) {
    where.push('action = $action')
    params.$action = q.action
  }
  if (q.since) {
    where.push('at >= $since')
    params.$since = q.since
  }
  const sql = `SELECT * FROM menu_audit ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY at DESC LIMIT $limit`
  params.$limit = q.limit ?? 200
  return getDb().prepare(sql).all(params) as unknown as Record<string, SQLOutputValue>[]
}

// --- reservations repo --------------------------------------------------

export interface Reservation {
  id: string
  reservationType: string
  guestName: string
  phone: string
  email: string | null
  partySize: number
  date: string
  timeSlot: string
  endTime: string | null
  eventType: string | null
  specialRequests: string | null
  status: string
  tableId: string | null
  createdAt: number
  updatedAt: number
}

export function insertReservation(r: Reservation): void {
  getDb()
    .prepare(
      `INSERT INTO reservations (id, reservationType, guestName, phone, email, partySize, date, timeSlot, endTime, eventType, specialRequests, status, tableId, createdAt, updatedAt)
     VALUES ($id, $reservationType, $guestName, $phone, $email, $partySize, $date, $timeSlot, $endTime, $eventType, $specialRequests, $status, $tableId, $createdAt, $updatedAt)`,
    )
    .run({
      $id: r.id,
      $reservationType: r.reservationType,
      $guestName: r.guestName,
      $phone: r.phone,
      $email: r.email ?? null,
      $partySize: r.partySize,
      $date: r.date,
      $timeSlot: r.timeSlot,
      $endTime: r.endTime ?? null,
      $eventType: r.eventType ?? null,
      $specialRequests: r.specialRequests ?? null,
      $status: r.status,
      $tableId: r.tableId ?? null,
      $createdAt: r.createdAt,
      $updatedAt: r.updatedAt,
    } as unknown as Record<string, SQLInputValue>)
}

export function listReservations(
  by: { date?: string; phone?: string; status?: string } = {},
): Reservation[] {
  const clauses: string[] = []
  const vals: SQLInputValue[] = []
  if (by.date) {
    clauses.push('date = ?')
    vals.push(by.date)
  }
  if (by.phone) {
    clauses.push('phone = ?')
    vals.push(by.phone)
  }
  if (by.status) {
    clauses.push('status = ?')
    vals.push(by.status)
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
  const rows = getDb()
    .prepare(`SELECT * FROM reservations ${where} ORDER BY date, timeSlot`)
    .all(...vals) as unknown as Record<string, SQLOutputValue>[]
  return rows.map(r => ({
    id: r.id as string,
    reservationType: r.reservationType as string,
    guestName: r.guestName as string,
    phone: r.phone as string,
    email: r.email as string | null,
    partySize: r.partySize as number,
    date: r.date as string,
    timeSlot: r.timeSlot as string,
    endTime: r.endTime as string | null,
    eventType: r.eventType as string | null,
    specialRequests: r.specialRequests as string | null,
    status: r.status as string,
    tableId: r.tableId as string | null,
    createdAt: r.createdAt as number,
    updatedAt: r.updatedAt as number,
  }))
}

export function updateReservationStatus(id: string, status: string): void {
  getDb()
    .prepare('UPDATE reservations SET status = ?, updatedAt = ? WHERE id = ?')
    .run(status, Date.now(), id)
}

export function getReservation(id: string): Reservation | undefined {
  const row = getDb().prepare('SELECT * FROM reservations WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined
  if (!row) return undefined
  return {
    id: row.id as string,
    reservationType: row.reservationType as string,
    guestName: row.guestName as string,
    phone: row.phone as string,
    email: row.email as string | null,
    partySize: row.partySize as number,
    date: row.date as string,
    timeSlot: row.timeSlot as string,
    endTime: row.endTime as string | null,
    eventType: row.eventType as string | null,
    specialRequests: row.specialRequests as string | null,
    status: row.status as string,
    tableId: row.tableId as string | null,
    createdAt: row.createdAt as number,
    updatedAt: row.updatedAt as number,
  }
}

export function listFreeTables(date: string, timeSlot: string, partySize: number): DiningTable[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM dining_tables WHERE isActive = 1 AND seats >= ? AND id NOT IN (
       SELECT tableId FROM reservations WHERE date = ? AND timeSlot = ? AND tableId IS NOT NULL
         AND status NOT IN ('cancelled', 'no_show')
     ) ORDER BY seats`,
    )
    .all(partySize, date, timeSlot) as Record<string, unknown>[]
  return rows.map(r => ({
    id: r.id as string,
    floorId: r.floorId as string | undefined,
    label: r.label as string,
    seats: r.seats as number,
    status: r.status as string,
    posX: r.posX as number | undefined,
    posY: r.posY as number | undefined,
    sortOrder: r.sortOrder as number,
    isActive: Boolean(r.isActive),
    createdAt: r.createdAt as number,
  }))
}

export function findFreeTable(date: string, timeSlot: string, partySize: number): string | null {
  const rows = listFreeTables(date, timeSlot, partySize)
  return rows[0]?.id ?? null
}

export function assignTable(reservationId: string, tableId: string): void {
  const r = getReservation(reservationId)
  if (!r) throw new Error('Reservation not found')
  const conflict = getDb()
    .prepare(
      `SELECT id FROM reservations WHERE tableId = ? AND date = ? AND timeSlot = ?
       AND status NOT IN ('cancelled', 'no_show') AND id <> ?`,
    )
    .get(tableId, r.date, r.timeSlot, reservationId)
  if (conflict) throw new Error('Table already reserved for this time slot')
  if (r.tableId && r.tableId !== tableId) {
    getDb()
      .prepare('UPDATE reservations SET tableId = ?, updatedAt = ? WHERE id = ?')
      .run(null, Date.now(), reservationId)
  }
  getDb()
    .prepare('UPDATE reservations SET tableId = ?, updatedAt = ? WHERE id = ?')
    .run(tableId, Date.now(), reservationId)
}

export function getReservationStats(date?: string): {
  total: number
  confirmed: number
  pending: number
  seated: number
  cancelled: number
} {
  const d = date ?? dayKeyNow()
  const rows = getDb()
    .prepare('SELECT status, COUNT(*) AS n FROM reservations WHERE date = ? GROUP BY status')
    .all(d) as { status: string; n: number }[]
  const stat = { total: 0, confirmed: 0, pending: 0, seated: 0, cancelled: 0 }
  for (const r of rows) {
    stat.total += r.n
    if (r.status in stat) stat[r.status as keyof typeof stat] = r.n
  }
  return stat
}

// --- gallery repo -------------------------------------------------------

export function listGalleryImages(): { id: string; title: string | null; category: string; url: string; sortOrder: number }[] {
  return getDb()
    .prepare('SELECT id, title, category, url, sortOrder FROM gallery_images ORDER BY sortOrder')
    .all() as { id: string; title: string | null; category: string; url: string; sortOrder: number }[]
}

export function getGalleryCategories(): string[] {
  return (getDb()
    .prepare('SELECT DISTINCT category FROM gallery_images ORDER BY category')
    .all() as { category: string }[]).map(r => r.category)
}

// --- TV screens + canvas repo ------------------------------------------

export function listTvScreens(): { slug: string; title: string; subtitle: string | null; defaultCategory: string | null; isTvScreen: boolean; archived: boolean; season?: string }[] {
  return getDb()
    .prepare('SELECT slug, title, subtitle, defaultCategory, isTvScreen, archived, season FROM tv_screens ORDER BY title')
    .all() as unknown as { slug: string; title: string; subtitle: string | null; defaultCategory: string | null; isTvScreen: boolean; archived: boolean; season?: string }[]
}

export function getCanvasDoc(slug: string): { slug: string; doc: string; published: boolean; updatedAt: number } | undefined {
  const row = getDb().prepare('SELECT slug, doc, published, updatedAt FROM canvas_docs WHERE slug = ?').get(slug) as Record<string, unknown> | undefined
  return row
    ? { slug: row.slug as string, doc: row.doc as string, published: Boolean(row.published), updatedAt: row.updatedAt as number }
    : undefined
}

export function getDisplaySections(slug: string): { id: string; slug: string; sortOrder: number; config: unknown }[] {
  return getDb()
    .prepare('SELECT id, slug, sortOrder, config FROM display_sections WHERE slug = ? ORDER BY sortOrder')
    .all(slug) as unknown as { id: string; slug: string; sortOrder: number; config: unknown }[]
}

// --- settings repo ------------------------------------------------------

export function getSetting(key: string): string | undefined {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  return row?.value
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare('INSERT INTO settings (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = $value')
    .run({ $key: key, $value: value } as never)
}

// --- events repo -------------------------------------------------------

export function listEventPackages(): unknown[] {
  return getDb().prepare('SELECT * FROM event_packages ORDER BY name').all() as unknown[]
}
export function listCateringMenus(): unknown[] {
  return getDb().prepare('SELECT * FROM catering_menus ORDER BY name').all() as unknown[]
}
export function listSchoolMeals(): unknown[] {
  return getDb().prepare('SELECT * FROM school_meals ORDER BY year, weekNumber').all() as unknown[]
}

// --- TV screen helpers --------------------------------------------------

export interface TvScreen {
  slug: string
  title: string
  subtitle: string | null
  defaultCategory: string | null
  isTvScreen: boolean
  archived: boolean
  season: string | null
  createdAt: number
}

export function getTvScreen(slug: string): TvScreen | undefined {
  const row = getDb().prepare('SELECT * FROM tv_screens WHERE slug = ?').get(slug) as
    | Record<string, unknown>
    | undefined
  if (!row) return undefined
  return {
    slug: row.slug as string,
    title: row.title as string,
    subtitle: row.subtitle as string | null,
    defaultCategory: row.defaultCategory as string | null,
    isTvScreen: Boolean(row.isTvScreen),
    archived: Boolean(row.archived),
    season: row.season as string | null,
    createdAt: row.createdAt as number,
  }
}

// --- layouts repo --------------------------------------------------------

export interface LayoutRow {
  id: string
  pageType: 'display' | 'order'
  layoutType: 'standard-list' | 'dim-sum-grid' | 'card-grid' | 'traditional-chinese'
  config: Record<string, unknown>
  isActive: boolean
  createdAt: number
}

function rowToLayout(r: Record<string, unknown>): LayoutRow {
  return {
    id: r.id as string,
    pageType: r.pageType as LayoutRow['pageType'],
    layoutType: r.layoutType as LayoutRow['layoutType'],
    config: JSON.parse((r.config as string) ?? '{}'),
    isActive: Boolean(r.isActive),
    createdAt: r.createdAt as number,
  }
}

export function listLayouts(): LayoutRow[] {
  return getDb().prepare('SELECT * FROM layouts ORDER BY pageType, createdAt').all().map(rowToLayout)
}

export function getActiveLayout(pageType: 'display' | 'order'): LayoutRow | undefined {
  const row = getDb()
    .prepare('SELECT * FROM layouts WHERE pageType = ? AND isActive = 1 LIMIT 1')
    .get(pageType)
  return row ? rowToLayout(row as Record<string, unknown>) : undefined
}

export function createLayout(
  pageType: 'display' | 'order',
  layoutType: 'standard-list' | 'dim-sum-grid' | 'card-grid' | 'traditional-chinese',
): LayoutRow {
  const row: LayoutRow = {
    id: `layout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    pageType,
    layoutType,
    config: {},
    isActive: false,
    createdAt: Date.now(),
  }
  getDb()
    .prepare(
      `INSERT INTO layouts (id, pageType, layoutType, config, isActive, createdAt) VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(row.id, row.pageType, row.layoutType, JSON.stringify(row.config), 0, row.createdAt)
  return row
}

// --- members repo (NFC cards) -------------------------------------------

export interface MemberRow {
  id: string
  cardUid: string
  storeId: string
  name: string | null
  email: string | null
  phone: string | null
  avatarEmoji: string
  points: number
  lifetimePoints: number
  tier: string
  visits: number
  streak: number
  lastVisit: number | null
  achievements: string
  preferences: string
  paymentMethodId: string | null
  nfcToken: string | null
  isActive: boolean
  createdAt: number
  updatedAt: number
}

function rowToMember(r: Record<string, unknown>): MemberRow {
  return {
    id: r.id as string,
    cardUid: r.cardUid as string,
    storeId: r.storeId as string,
    name: r.name as string | null,
    email: r.email as string | null,
    phone: r.phone as string | null,
    avatarEmoji: (r.avatarEmoji as string) ?? '🥟',
    points: r.points as number,
    lifetimePoints: r.lifetimePoints as number,
    tier: r.tier as string,
    visits: r.visits as number,
    streak: r.streak as number,
    lastVisit: r.lastVisit as number | null,
    achievements: (r.achievements as string) ?? '[]',
    preferences: (r.preferences as string) ?? '{}',
    paymentMethodId: r.paymentMethodId as string | null,
    nfcToken: r.nfcToken as string | null,
    isActive: Boolean(r.isActive),
    createdAt: r.createdAt as number,
    updatedAt: r.updatedAt as number,
  }
}

export function getMemberByCard(cardUid: string): MemberRow | undefined {
  const row = getDb().prepare('SELECT * FROM members WHERE cardUid = ? AND isActive = 1').get(cardUid)
  return row ? rowToMember(row as Record<string, unknown>) : undefined
}

export function createMember(
  cardUid: string,
  storeId: string,
  opts: { name?: string; email?: string; phone?: string; avatarEmoji?: string } = {},
): MemberRow {
  const now = Date.now()
  const m: MemberRow = {
    id: `mbr-${crypto.randomUUID().slice(0, 8)}`,
    cardUid,
    storeId,
    name: opts.name ?? null,
    email: opts.email ?? null,
    phone: opts.phone ?? null,
    avatarEmoji: opts.avatarEmoji ?? '🥟',
    points: 0,
    lifetimePoints: 0,
    tier: 'dough',
    visits: 0,
    streak: 0,
    lastVisit: null,
    achievements: '[]',
    preferences: '{}',
    paymentMethodId: null,
    nfcToken: null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }
  getDb()
    .prepare(
      `INSERT INTO members (id, cardUid, storeId, name, email, phone, avatarEmoji, points, lifetimePoints, tier, visits, streak, lastVisit, achievements, preferences, paymentMethodId, nfcToken, isActive, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      m.id, m.cardUid, m.storeId, m.name, m.email, m.phone, m.avatarEmoji, m.points,
      m.lifetimePoints, m.tier, m.visits, m.streak, m.lastVisit, m.achievements, m.preferences,
      m.paymentMethodId, m.nfcToken, 1, m.createdAt, m.updatedAt,
    )
  return m
}

// --- store helpers -------------------------------------------------------

export interface StoreRow {
  id: string
  name: string
  slug: string
}

export function ensureDefaultStore(): StoreRow {
  const row = getDb().prepare('SELECT * FROM stores WHERE slug = ? LIMIT 1').get('main') as
    | Record<string, unknown>
    | undefined
  if (row) return { id: row.id as string, name: row.name as string, slug: row.slug as string }
  const now = Date.now()
  const id = 'store-main'
  getDb()
    .prepare(
      `INSERT INTO stores (id, name, slug, address, phone, timezone, currency, isActive, settings, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id, 'FULALA — Old Soul New Soul', 'main', 'Kostečná 121/3, Prague', '+420 123 456 789',
      'Europe/Prague', 'CZK', 1, '{}', now, now,
    )
  return { id, name: 'FULALA — Old Soul New Soul', slug: 'main' }
}
