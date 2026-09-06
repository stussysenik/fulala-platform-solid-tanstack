// ============================================================================
// Re-export shared domain types so client code never imports from server/.
// Source of truth: server/lib/types.ts
// ============================================================================

export type {
  Category,
  DietaryTag,
  Fulfilment,
  GameProfile,
  LayoutRow,
  LayoutsResponse,
  LedgerEvent,
  LedgerEventType,
  Locale,
  MenuItem,
  OptionGroup,
  Order,
  OrderLine,
  OrderLineOption,
  OrderStatus,
  OrderType,
  Payment,
  PaymentStatus,
  PriceTier,
  Role,
  SessionUser,
  Tender,
} from '../server/lib/types.js'

export type { TvScreen } from '../server/lib/db.js'

export {
  DIETARY_TAGS,
  LOCALES,
  ORDER_STATUSES,
  ORDER_TYPES,
  ROLES,
  TENDERS,
} from '../server/lib/types.js'
