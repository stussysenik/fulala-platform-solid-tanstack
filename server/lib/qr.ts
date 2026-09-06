// ============================================================================
// QR + table-session service — the "scan a code at the table" flow.
// Idempotent: scanning an already-open session returns it, never duplicates.
// Ported 1:1 from the Nuxt reference.
// ============================================================================

import {
  closeTableSession,
  createQrCode,
  dayKeyNow,
  getDiningTableByToken,
  getOpenTableSession,
  getTableSession,
  listDiningTables,
  nextOrderNumber,
  openTableSession,
  rotateQrCode,
  type QrCode,
  type TableSession,
} from './db.ts'
import { ValidationError } from './validate.ts'

function newToken(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 24)
}

// --- QR provisioning ------------------------------------------------------

export function provisionQr(tableId: string, baseUrl: string): QrCode {
  const existing = listDiningTables(true).find(t => t.id === tableId)
  if (!existing) throw new Error(`Unknown table: ${tableId}`)
  const token = newToken()
  const url = `${baseUrl}/t/${token}?t=${encodeURIComponent(existing.label)}&s=${existing.seats}`
  const code: QrCode = {
    id: crypto.randomUUID(),
    tableId,
    token,
    url,
    isActive: true,
    createdAt: Date.now(),
  }
  createQrCode(code)
  return code
}

export function rotateQr(tableId: string, baseUrl: string): QrCode {
  const table = listDiningTables(true).find(t => t.id === tableId)
  if (!table) throw new Error(`Unknown table: ${tableId}`)
  const token = newToken()
  const url = `${baseUrl}/t/${token}?t=${encodeURIComponent(table.label)}&s=${table.seats}`
  rotateQrCode(tableId, token, url)
  return { id: crypto.randomUUID(), tableId, token, url, isActive: true, createdAt: Date.now() }
}

// --- scan → open session (idempotent) ------------------------------------

export interface ScanResult {
  table: { id: string; label: string; seats: number; status: string }
  session: TableSession
  isNew: boolean
}

export function openSessionFromScan(token: string): ScanResult {
  const table = getDiningTableByToken(token)
  if (!table) throw new ValidationError('Invalid or inactive QR code')
  const existing = getOpenTableSession(table.id)
  const isNew = !existing
  const session = openTableSession(table.id)
  return {
    table: { id: table.id, label: table.label, seats: table.seats, status: table.status },
    session,
    isNew,
  }
}

export function resolveTableSession(token: string): TableSession | null {
  return getTableSession(token) ?? null
}

export function endTableSession(token: string): void {
  closeTableSession(token)
}

// --- order numbering ------------------------------------------------------

export function issueOrderNumber(channel = 'main'): { dayKey: string; dailyNumber: number } {
  const dayKey = dayKeyNow()
  return { dayKey, dailyNumber: nextOrderNumber(dayKey, channel) }
}
