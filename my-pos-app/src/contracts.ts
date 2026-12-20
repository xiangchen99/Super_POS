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

export interface PrinterSettings {
  receiptPrinter: string
  kitchenPrinter: string
  autoOpenDrawerOnCash: boolean
}

export interface Catalog {
  taxMilliPercent: number | null
  categories: Category[]
  items: MenuItem[]
  printers?: PrinterSettings
}

export interface CustomerAddress {
  number: string
  street: string
  apt: string
  city: string
  zip: string
}

export interface CustomerRecord {
  phoneDigits: string
  phone: string
  name: string
  addresses: CustomerAddress[]
  note: string
  updatedAt: string
}

export type OrderDetails =
  | { kind: 'walkIn' }
  | { kind: 'phonePickup'; name: string; phone: string; promisedAt: string | null; note?: string }
  | {
      kind: 'delivery'
      name: string
      phone: string
      address: CustomerAddress
      note: string
      deliveryFee: Cents
      driver?: string
      promisedAt: string | null
    }
  | { kind: 'dineIn'; table: string; guests: number }

export type PickupDetails = Extract<OrderDetails, { kind: 'phonePickup' }>
export type DeliveryDetails = Extract<OrderDetails, { kind: 'delivery' }>
export type DineInDetails = Extract<OrderDetails, { kind: 'dineIn' }>

export type Discount =
  | { kind: 'percent'; basisPoints: number }
  | { kind: 'fixed'; amount: Cents }

export interface Line {
  id: string
  itemId: string
  name: string
  nameZh?: string
  unitPrice: Cents
  taxable: boolean
  modifiers: { name: string; nameZh?: string; price: Cents }[]
  quantity: number
  sentQuantity?: number
  isCustom?: boolean
}

export interface Totals {
  subtotal: Cents
  discount?: Cents
  tax: Cents
  deliveryFee?: Cents
  tip?: Cents
  total: Cents
}

export interface Ticket {
  details: OrderDetails
  lines: Line[]
  taxMilliPercent: number
  discount?: Discount | null
  tip?: Cents
  totals: Totals
}

export interface Draft {
  id: OrderId
  details: OrderDetails
  lines: Line[]
  discount?: Discount | null
  tip?: Cents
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
  | { kind: 'delivery' }
  | ({ kind: 'pickupDetails' } & Omit<PickupDetails, 'kind'>)
  | ({ kind: 'deliveryDetails' } & Omit<DeliveryDetails, 'kind' | 'driver'>)
  | { kind: 'setDeliveryFee'; fee: Cents }
  | { kind: 'dineIn'; table: string; guests: number }
  | { kind: 'setGuests'; guests: number }
  | { kind: 'add'; itemId: string; options: string[] }
  | { kind: 'addCondiment'; lineId: string; name: string; nameZh?: string; price: Cents }
  | { kind: 'addCustom'; name: string; nameZh?: string; price: Cents; taxable: boolean }
  | { kind: 'setLinePrice'; lineId: string; price: Cents }
  | { kind: 'setDiscount'; discount: Discount | null }
  | { kind: 'setTip'; tip: Cents }
  | { kind: 'increase' | 'decrease' | 'remove'; lineId: string }

export interface ActiveTicket {
  id: OrderId
  number: number | null
  details: OrderDetails
  lines: Line[]
  discount?: Discount | null
  tip?: Cents
  totals: Totals
}

export interface ChannelSummary {
  count: number
  total: Cents
}

export interface SalesReport {
  paidCount: number
  subtotal: Cents
  discounts: Cents
  tax: Cents
  deliveryFees: Cents
  tips: Cents
  grandTotal: Cents
  cashCount: number
  cashTotal: Cents
  cardCount: number
  cardTotal: Cents
  walkIn: ChannelSummary
  phonePickup: ChannelSummary
  delivery: ChannelSummary
  dineIn: ChannelSummary
  unpaidCount: number
  unpaidTotal: Cents
  voidCount: number
  voidTotal: Cents
}

export type BatchPayMethod = 'cash' | 'card'

export type Action =
  | { kind: 'editDraft'; id: OrderId; edit: DraftEdit }
  | { kind: 'resetDraft' | 'saveOrder' | 'submitPickup' | 'cancelOrder' | 'markSent' | 'reOrder' | 'markUnpaid'; id: OrderId }
  | { kind: 'editOrder'; id: OrderId; edit: DraftEdit }
  | { kind: 'assignDriver'; id: OrderId; driver: string | null }
  | { kind: 'saveCustomer'; phone: string; name: string; address: CustomerAddress | null; note: string }
  | { kind: 'combineOrders'; sourceId: OrderId; targetId: OrderId }
  | { kind: 'transferLines'; sourceId: OrderId; targetId: OrderId | null; lineIds: string[] }
  | { kind: 'batchPay'; ids: OrderId[]; method: BatchPayMethod }
  | { kind: 'saveCatalog'; catalog: Catalog }
  | { kind: 'takeCash'; id: OrderId; expectedTotal: Cents; received: Cents }
  | { kind: 'beginCard'; id: OrderId; expectedTotal: Cents; attemptId: string }
  | { kind: 'resolveCard'; id: OrderId; attemptId: string; approved: boolean }

export interface Mutation {
  register: Register
  order: Order | null
}
