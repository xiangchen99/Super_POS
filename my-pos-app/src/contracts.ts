export type OrderId = string
export type Cents = number

export interface Category {
  id: string
  name: string
  nameZh?: string
}

export interface ModifierOption {
  id: string
  name: string
  nameZh?: string
  price: Cents
}

export interface ModifierGroup {
  id: string
  name: string
  nameZh?: string
  required: boolean
  options: ModifierOption[]
}

export interface MenuItem {
  id: string
  categoryId: string
  name: string
  nameZh?: string
  price: Cents
  taxable: boolean
  soldOut: boolean
  groups: ModifierGroup[]
}

export interface Catalog {
  taxMilliPercent: number | null
  categories: Category[]
  items: MenuItem[]
}

export type OrderDetails =
  | { kind: 'walkIn' }
  | { kind: 'phonePickup'; name: string; phone: string; promisedAt: string | null }

export type PickupDetails = Extract<OrderDetails, { kind: 'phonePickup' }>

export interface Line {
  id: string
  itemId: string
  name: string
  nameZh?: string
  unitPrice: Cents
  taxable: boolean
  modifiers: { name: string; nameZh?: string; price: Cents }[]
  quantity: number
}

export interface Totals {
  subtotal: Cents
  tax: Cents
  total: Cents
}

export interface Ticket {
  details: OrderDetails
  lines: Line[]
  taxMilliPercent: number
  totals: Totals
}

export interface Draft {
  id: OrderId
  details: OrderDetails
  lines: Line[]
}

export interface Order {
  id: OrderId
  number: number
  ticket: Ticket
  status: OrderStatus
  createdAt: string
}

export type Payment =
  | { kind: 'cash'; received: Cents; change: Cents }
  | { kind: 'card'; attemptId: string }

export type OrderStatus =
  | { kind: 'unpaid' }
  | { kind: 'cardPending'; attemptId: string }
  | { kind: 'paid'; at: string; payment: Payment }
  | { kind: 'cancelled'; at: string }

export interface Register {
  catalog: Catalog
  draft: Draft
  draftTotals: Totals
  openOrders: Order[]
}

export type DraftEdit =
  | { kind: 'walkIn' }
  | { kind: 'phonePickup' }
  | ({ kind: 'pickupDetails' } & Omit<PickupDetails, 'kind'>)
  | { kind: 'add'; itemId: string; options: string[] }
  | { kind: 'increase' | 'decrease' | 'remove'; lineId: string }

export type Action =
  | { kind: 'editDraft'; id: OrderId; edit: DraftEdit }
  | { kind: 'resetDraft' | 'submitPickup' | 'cancelOrder'; id: OrderId }
  | { kind: 'saveCatalog'; catalog: Catalog }
  | { kind: 'takeCash'; id: OrderId; expectedTotal: Cents; received: Cents }
  | { kind: 'beginCard'; id: OrderId; expectedTotal: Cents; attemptId: string }
  | { kind: 'resolveCard'; id: OrderId; attemptId: string; approved: boolean }

export interface Mutation {
  register: Register
  order: Order | null
}
