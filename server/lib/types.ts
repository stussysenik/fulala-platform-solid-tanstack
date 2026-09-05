// ============================================================================
// Shared domain types — used by both client and server.
// Ported 1:1 from the reference Nuxt service.
// ============================================================================

export const ORDER_TYPES = ['dine_in', 'preorder', 'delivery', 'retail'] as const
export type OrderType = (typeof ORDER_TYPES)[number]

export const TENDERS = ['stripe', 'qerko', 'cash'] as const
export type Tender = (typeof TENDERS)[number]

export const FULFILMENTS = ['eat_in', 'takeaway'] as const
export type Fulfilment = (typeof FULFILMENTS)[number]

export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'served',
  'collected',
  'cancelled',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const ROLES = ['owner', 'manager', 'waiter', 'kitchen'] as const
export type Role = (typeof ROLES)[number]

export const DIETARY_TAGS = [
  'vegetarian',
  'vegan',
  'contains-seafood',
  'contains-pork',
  'contains-beef',
  'contains-chicken',
  'contains-nuts',
  'gluten-free',
  'dairy-free',
  'halal',
  'kosher',
] as const
export type DietaryTag = (typeof DIETARY_TAGS)[number]

export const LOCALES = ['en', 'cs', 'zh', 'de'] as const
export type Locale = (typeof LOCALES)[number]

export interface PriceTier {
  quantity: string
  price: number
}
export interface OptionGroup {
  key: string
  label?: string
  values: string[]
  required: boolean
  multi?: boolean
}
export interface Category {
  id: string
  name: string
  displayName: string
  displayNameLocal?: string
  subtitle?: string
  sortOrder: number
  isActive: boolean
}
export interface MenuItem {
  id: string
  name: string
  description?: string
  price: number
  categoryId: string
  isAvailable: boolean
  archivedAt?: number
  sortOrder: number
  imageUrl?: string
  allergens?: string[]
  nameLocal?: string
  nameChinese?: string
  nameGerman?: string
  signatureEmoji?: string
  quantity?: string
  isSweet?: boolean
  isFeatured?: boolean
  isGlutenFree?: boolean
  portionGrams?: number
  servingSize?: string
  priceTiers?: PriceTier[]
  itemCode?: string
  optionGroups?: OptionGroup[]
  dietaryTags?: DietaryTag[]
  createdAt?: number
  updatedAt?: number
}

export interface OrderLineOption {
  groupKey: string
  value: string
}
export interface OrderLine {
  id: string
  menuItemId: string
  name: string
  unitPrice: number
  quantity: number
  options: OrderLineOption[]
  note?: string
}
export type PaymentStatus = 'pending' | 'authorized' | 'captured' | 'refunded' | 'failed'
export interface Payment {
  id: string
  tender: Tender
  amount: number
  status: PaymentStatus
  createdAt: number
  externalRef?: string
}
export interface Order {
  id: string
  orderType: OrderType
  fulfilment?: Fulfilment
  status: OrderStatus
  channel: 'qr' | 'preorder' | 'walkin'
  tableToken?: string
  tableSessionId?: string
  customerName?: string
  customerPhone?: string
  deliveryAddress?: string
  fulfilAt?: number
  dayKey?: string
  dailyNumber?: number
  lines: OrderLine[]
  payments: Payment[]
  subtotal: number
  tax: number
  total: number
  note?: string
  createdBy: Role
  createdAt: number
  dueAt: number
}

export type LedgerEventType =
  | 'order_created'
  | 'status_changed'
  | 'payment_added'
  | 'payment_refunded'
  | 'line_added'
  | 'line_removed'
  | 'note_added'
  | 'cancelled'

export interface LedgerEvent {
  id: string
  orderId: string
  type: LedgerEventType
  status?: OrderStatus
  tender?: Tender
  amount?: number
  note?: string
  actor: Role
  at: number
  prevHash: string
  hash: string
}

export interface GameProfile {
  id: string
  kind: 'guest' | 'staff'
  xp: number
  level: number
  streak: number
  ordersPlaced: number
  achievements: string[]
  createdAt: number
  updatedAt: number
}
export interface Achievement {
  id: string
  name: string
  description: string
  icon: string
  xp: number
  metric:
    | 'ordersPlaced'
    | 'streak'
    | 'itemsTried'
    | 'spiceLevel'
    | 'spendTotal'
    | 'categoryExplored'
  threshold: number
}
export interface GameEvent {
  type: 'order_placed' | 'item_tried' | 'level_up' | 'achievement_unlocked' | 'streak_extended'
  profileId: string
  xpDelta?: number
  orderId?: string
  spendTotal?: number
  categoriesTried?: number
  meta?: Record<string, string | number>
  at: number
}

// --- Layout configuration (admin display/order layout editor) ---
export type LayoutPageType = 'display' | 'order'
export type LayoutType = 'standard-list' | 'dim-sum-grid' | 'card-grid' | 'traditional-chinese'
export type CategoryStyle = 'header' | 'tabs' | 'colored'
export type LayoutColorScheme = 'classic-red' | 'jade-green' | 'gold'
export interface LayoutConfig {
  columnsPerRow?: number
  showCheckboxes?: boolean
  showItemNumbers?: boolean
  showImages?: boolean
  categoryStyle?: CategoryStyle
  showQuantityInput?: boolean
  colorScheme?: LayoutColorScheme
}
export interface LayoutRow {
  id: string
  pageType: LayoutPageType
  layoutType: LayoutType
  config: LayoutConfig
  isActive: boolean
  createdAt: number
}
export interface LayoutsResponse {
  layouts: LayoutRow[]
  activeDisplay?: LayoutRow
  activeOrder?: LayoutRow
}

export interface SlotAvailability {
  time: string
  available: boolean
  tablesAvailable: number
}
export interface SpaceBlockAvailability {
  id: string
  label: string
  start: string
  end: string
  available: boolean
}

// --- Session user (client-facing, no password hash) ---
export interface SessionUser {
  id: string
  email: string
  name: string
  role: Role
  isActive: boolean
  createdAt: number
  updatedAt: number
}
