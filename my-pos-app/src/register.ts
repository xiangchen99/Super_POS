import { invoke } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import type { Action, Cents, Line, Mutation, Order, Register } from './contracts'

export const registerView = (): Promise<Register> => invoke('register_view')
export const registerIsDemo = (): Promise<boolean> => invoke('register_is_demo')
export const registerPath = (): Promise<string> => invoke('register_path')
export const appVersion = (): Promise<string> => invoke('app_version')
export const backupBeforeUpdate = (): Promise<string> => invoke('backup_before_update')
export const applyAction = (action: Action): Promise<Mutation> => invoke('register_apply', { action })
export const orderHistory = (before: number | null): Promise<Order[]> => invoke('order_history', { before })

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
