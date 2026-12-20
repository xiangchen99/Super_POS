import { invoke } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import type { Action, Cents, CustomerAddress, CustomerRecord, Line, Mutation, Order, Register, SalesReport } from './contracts'

const useDevMock = import.meta.env.DEV && typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window)

async function callIpc<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (useDevMock) {
    const { devInvoke } = await import('./devMock')
    return devInvoke<T>(cmd, args)
  }
  return invoke<T>(cmd, args)
}

export const registerView = (): Promise<Register> => callIpc('register_view')
export const registerIsDemo = (): Promise<boolean> => callIpc('register_is_demo')
export const registerPath = (): Promise<string> => callIpc('register_path')
export const appVersion = (): Promise<string> => callIpc('app_version')
export const backupBeforeUpdate = (): Promise<string> => callIpc('backup_before_update')
export const applyAction = (action: Action): Promise<Mutation> => callIpc('register_apply', { action })
export const orderHistory = (before: number | null): Promise<Order[]> => callIpc('order_history', { before })
export const lookupCustomers = (query: string): Promise<CustomerRecord[]> => callIpc('lookup_customers', { query })
export const ordersInRange = (start: string, end: string): Promise<Order[]> => callIpc('orders_in_range', { start, end })
export const salesReport = (start: string, end: string): Promise<SalesReport> => callIpc('sales_report', { start, end })
export const openMap = (address: string): Promise<void> => callIpc('open_map', { address })
export const openCashDrawer = (): Promise<void> => callIpc('open_cash_drawer')
export const printEscposOrder = (id: string, kind: 'receipt' | 'kitchen', deltaOnly: boolean, openDrawer: boolean): Promise<boolean> =>
  callIpc('print_escpos_order', { id, kind, deltaOnly, openDrawer })
export const printEscposReport = (start: string, end: string, label: string): Promise<boolean> =>
  callIpc('print_escpos_report', { start, end, label })
export const testPrinter = (target: string): Promise<void> => callIpc('test_printer', { target })
export const listPrinters = (): Promise<string[]> => callIpc('list_printers')

export function offsetLocalDate(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export const todayLocalDate = (): string => offsetLocalDate(0)

export function localDateRange(fromDate: string, toDate: string): { start: string; end: string } {
  const [fy, fm, fd] = fromDate.split('-').map(Number)
  const [ty, tm, td] = toDate.split('-').map(Number)
  const start = new Date(fy, fm - 1, fd, 0, 0, 0, 0)
  const end = new Date(ty, tm - 1, td + 1, 0, 0, 0, 0)
  return { start: start.toISOString(), end: end.toISOString() }
}

export function formatAddress(address: CustomerAddress): string {
  const street = [address.number.trim(), address.street.trim()].filter(Boolean).join(' ')
  const withApt = address.apt.trim() ? `${street} #${address.apt.trim()}` : street
  const cityZip = [address.city.trim(), address.zip.trim()].filter(Boolean).join(' ')
  return [withApt, cityZip].filter(Boolean).join(', ')
}

export async function backUp(): Promise<boolean> {
  const path = await save({
    title: 'Save register backup',
    defaultPath: 'golden-dragon-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite3',
    filters: [{ name: 'SQLite database', extensions: ['sqlite3'] }]
  })
  if (!path) return false
  await invoke('save_backup', { path })
  return true
}

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const dateTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })

export const money = (cents: Cents): string => currency.format(cents / 100)
export const orderDate = (iso: string): string => dateTime.format(new Date(iso))
export const lineAmount = (line: Line): Cents =>
  (line.unitPrice + line.modifiers.reduce((sum, option) => sum + option.price, 0)) * line.quantity

export const parseMoney = (amount: string): Cents | null => parseDecimal(amount, 2)
export const parseTaxPercent = (amount: string): number | null => parseDecimal(amount, 3)

function parseDecimal(amount: string, decimals: number): number | null {
  const input = amount.trim()
  if (!/^\d*(?:\.\d*)?$/.test(input) || !/\d/.test(input)) return null
  const [whole, fraction = ''] = input.split('.')
  if (fraction.length > decimals) return null
  const scaled = Number(whole) * 10 ** decimals + Number(fraction.padEnd(decimals, '0'))
  return Number.isSafeInteger(scaled) ? scaled : null
}

export function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function nextId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function messageFor(error: unknown): string {
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  return 'The register could not complete the operation.'
}
