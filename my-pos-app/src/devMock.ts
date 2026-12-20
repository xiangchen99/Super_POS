import type {
  Action,
  Catalog,
  Cents,
  CustomerAddress,
  CustomerRecord,
  Discount,
  Draft,
  DraftEdit,
  Line,
  Mutation,
  Order,
  OrderDetails,
  Register,
  SalesReport,
  Totals
} from './contracts'

const TAX_SCALE = 100_000

const uuid = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

function makeDemoCatalog(): Catalog {
  const sections: [string, string, [string, string, number][]][] = [
    [
      'Favorites',
      '招牌推荐',
      [
        ['General Tso’s Chicken', '左宗棠鸡', 1395],
        ['Sesame Chicken', '芝麻鸡', 1395],
        ['Orange Chicken', '陈皮鸡', 1395]
      ]
    ],
    [
      'Appetizers',
      '头盘小吃',
      [
        ['Pork Egg Roll', '猪肉春卷', 195],
        ['Crab Rangoon', '蟹肉馄饨', 695],
        ['Steamed Dumplings', '蒸饺', 795]
      ]
    ],
    [
      'Chicken',
      '鸡肉',
      [
        ['Chicken with Broccoli', '西兰花鸡', 1295],
        ['Kung Pao Chicken', '宫保鸡丁', 1295],
        ['Sweet & Sour Chicken', '酸甜鸡', 1295]
      ]
    ],
    [
      'Beef & shrimp',
      '牛肉与虾',
      [
        ['Beef with Broccoli', '西兰花牛肉', 1495],
        ['Mongolian Beef', '蒙古牛肉', 1595],
        ['Shrimp with Garlic Sauce', '鱼香虾', 1595]
      ]
    ],
    [
      'Rice & noodles',
      '炒饭炒面',
      [
        ['House Fried Rice', '招牌炒饭', 1195],
        ['Chicken Lo Mein', '鸡肉捞面', 1095],
        ['Vegetable Fried Rice', '蔬菜炒饭', 995]
      ]
    ],
    [
      'Drinks',
      '饮料',
      [
        ['Bottled Water', '瓶装水', 150],
        ['Canned Soda', '罐装汽水', 195],
        ['Hot Tea', '热茶', 250]
      ]
    ]
  ]

  const catalog: Catalog = {
    taxMilliPercent: 8_000,
    categories: [],
    items: [],
    printers: {
      receiptPrinter: '',
      kitchenPrinter: '',
      autoOpenDrawerOnCash: false
    }
  }

  sections.forEach(([name, nameZh, items], index) => {
    const categoryId = uuid()
    catalog.categories.push({ id: categoryId, name, nameZh })
    items.forEach(([itemName, itemZh, price], itemIndex) => {
      const groups =
        index === 0 || index === 2 || index === 3
          ? [
              {
                id: uuid(),
                name: 'Rice',
                nameZh: '米饭',
                required: true,
                options: [
                  { id: uuid(), name: 'White rice', nameZh: '白饭', price: 0 },
                  { id: uuid(), name: 'Fried rice', nameZh: '炒饭', price: 150 }
                ]
              },
              {
                id: uuid(),
                name: 'Spice level',
                nameZh: '辣度',
                required: false,
                options: [
                  { id: uuid(), name: 'Mild', nameZh: '微辣', price: 0 },
                  { id: uuid(), name: 'Extra spicy', nameZh: '特辣', price: 0 }
                ]
              }
            ]
          : []
      catalog.items.push({
        id: uuid(),
        categoryId,
        name: itemName,
        nameZh: itemZh,
        price,
        taxable: true,
        soldOut: index === 3 && itemIndex === 2,
        groups
      })
    })
  })
  return catalog
}

function emptyDraft(): Draft {
  return {
    id: uuid(),
    details: { kind: 'walkIn' },
    lines: [],
    discount: null,
    tip: 0
  }
}

function deliveryFeeOf(details: OrderDetails): Cents {
  return details.kind === 'delivery' ? details.deliveryFee : 0
}

function computeTotals(
  lines: Line[],
  taxMilliPercent: number,
  discount: Discount | null | undefined,
  deliveryFee: Cents,
  tip: Cents
): Totals {
  let subtotal = 0
  let taxable = 0
  for (const line of lines) {
    const modSum = line.modifiers.reduce((s, m) => s + m.price, 0)
    const amount = (line.unitPrice + modSum) * line.quantity
    subtotal += amount
    if (line.taxable) taxable += amount
  }
  let discountCents = 0
  if (discount?.kind === 'percent') {
    discountCents = Math.floor((subtotal * Math.min(discount.basisPoints, 10_000) + 5_000) / 10_000)
  } else if (discount?.kind === 'fixed') {
    discountCents = Math.max(0, Math.min(discount.amount, subtotal))
  }
  const taxableAfter =
    subtotal === 0
      ? 0
      : taxable === subtotal
        ? subtotal - discountCents
        : Math.max(0, taxable - Math.floor((discountCents * taxable + Math.floor(subtotal / 2)) / subtotal))
  const tax = Math.floor((taxableAfter * taxMilliPercent + Math.floor(TAX_SCALE / 2)) / TAX_SCALE)
  const feeCents = Math.max(0, deliveryFee)
  const tipCents = Math.max(0, tip)
  return {
    subtotal,
    discount: discountCents,
    tax,
    deliveryFee: feeCents,
    tip: tipCents,
    total: subtotal - discountCents + tax + feeCents + tipCents
  }
}

interface MockState {
  catalog: Catalog
  draft: Draft
  orders: Order[]
  customers: CustomerRecord[]
  nextNumber: number
}

const state: MockState = {
  catalog: makeDemoCatalog(),
  draft: emptyDraft(),
  orders: [],
  customers: [
    {
      phoneDigits: '7325550144',
      phone: '732-555-0144',
      name: 'Chen',
      addresses: [{ number: '121', street: 'Vermont St', apt: '2B', city: 'Matawan', zip: '07747' }],
      note: 'Ring bell',
      updatedAt: new Date().toISOString()
    }
  ],
  nextNumber: 1
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

function view(): Register {
  const taxRate = state.catalog.taxMilliPercent ?? 0
  const openOrders = state.orders
    .filter((o) => o.status.kind === 'unpaid' || o.status.kind === 'cardPending')
    .sort((a, b) => a.number - b.number)
  return clone({
    catalog: state.catalog,
    draft: state.draft,
    draftTotals: computeTotals(
      state.draft.lines,
      taxRate,
      state.draft.discount,
      deliveryFeeOf(state.draft.details),
      state.draft.tip ?? 0
    ),
    openOrders
  })
}

function applyEdit(target: { details: OrderDetails; lines: Line[]; discount?: Discount | null; tip?: Cents }, edit: DraftEdit) {
  switch (edit.kind) {
    case 'walkIn':
      target.details = { kind: 'walkIn' }
      return
    case 'phonePickup':
      if (target.details.kind === 'delivery') {
        target.details = {
          kind: 'phonePickup',
          name: target.details.name,
          phone: target.details.phone,
          promisedAt: target.details.promisedAt,
          note: target.details.note
        }
      } else if (target.details.kind !== 'phonePickup') {
        target.details = { kind: 'phonePickup', name: '', phone: '', promisedAt: null, note: '' }
      }
      return
    case 'delivery':
      if (target.details.kind === 'phonePickup') {
        target.details = {
          kind: 'delivery',
          name: target.details.name,
          phone: target.details.phone,
          address: { number: '', street: '', apt: '', city: '', zip: '' },
          note: target.details.note ?? '',
          deliveryFee: 0,
          promisedAt: target.details.promisedAt
        }
      } else if (target.details.kind !== 'delivery') {
        target.details = {
          kind: 'delivery',
          name: '',
          phone: '',
          address: { number: '', street: '', apt: '', city: '', zip: '' },
          note: '',
          deliveryFee: 0,
          promisedAt: null
        }
      }
      return
    case 'pickupDetails':
      target.details = {
        kind: 'phonePickup',
        name: edit.name,
        phone: edit.phone,
        promisedAt: edit.promisedAt,
        note: edit.note ?? ''
      }
      return
    case 'deliveryDetails':
      target.details = {
        kind: 'delivery',
        name: edit.name,
        phone: edit.phone,
        address: edit.address,
        note: edit.note ?? '',
        deliveryFee: edit.deliveryFee,
        driver: target.details.kind === 'delivery' ? target.details.driver : undefined,
        promisedAt: edit.promisedAt
      }
      return
    case 'setDeliveryFee':
      if (target.details.kind !== 'delivery') throw 'Switch to Delivery before setting a delivery charge.'
      target.details = { ...target.details, deliveryFee: edit.fee }
      return
    case 'dineIn':
      target.details = { kind: 'dineIn', table: edit.table, guests: edit.guests }
      return
    case 'setGuests':
      if (target.details.kind !== 'dineIn') throw 'Switch to Dine In before changing guest count.'
      target.details = { ...target.details, guests: edit.guests }
      return
    case 'add': {
      const item = state.catalog.items.find((i) => i.id === edit.itemId && !i.soldOut)
      if (!item) throw 'This item is no longer available.'
      const selected = new Set(edit.options)
      const modifiers: { name: string; nameZh?: string; price: Cents }[] = []
      for (const group of item.groups) {
        const picked = group.options.filter((o) => selected.delete(o.id))
        if (picked.length === 1) {
          modifiers.push({ name: picked[0].name, nameZh: picked[0].nameZh, price: picked[0].price })
        } else if (picked.length === 0 && group.required) {
          throw `Choose one option for ${group.name}.`
        } else if (picked.length > 1) {
          throw `Choose one option for ${group.name}.`
        }
      }
      const existing = target.lines.find(
        (l) =>
          !l.isCustom &&
          l.itemId === item.id &&
          l.unitPrice === item.price &&
          JSON.stringify(l.modifiers) === JSON.stringify(modifiers)
      )
      if (existing) {
        existing.quantity += 1
      } else {
        target.lines.push({
          id: uuid(),
          itemId: item.id,
          name: item.name,
          nameZh: item.nameZh,
          unitPrice: item.price,
          taxable: item.taxable,
          modifiers,
          quantity: 1,
          sentQuantity: 0,
          isCustom: false
        })
      }
      return
    }
    case 'addCondiment': {
      const line = target.lines.find((l) => l.id === edit.lineId)
      if (!line) throw 'This item is no longer on the ticket.'
      line.modifiers.push({ name: edit.name.trim(), nameZh: edit.nameZh?.trim(), price: edit.price })
      return
    }
    case 'addCustom':
      target.lines.push({
        id: uuid(),
        itemId: '00000000-0000-0000-0000-000000000000',
        name: edit.name.trim(),
        nameZh: edit.nameZh?.trim(),
        unitPrice: edit.price,
        taxable: edit.taxable,
        modifiers: [],
        quantity: 1,
        sentQuantity: 0,
        isCustom: true
      })
      return
    case 'setLinePrice': {
      const line = target.lines.find((l) => l.id === edit.lineId)
      if (!line) throw 'This item is no longer on the ticket.'
      line.unitPrice = edit.price
      return
    }
    case 'setDiscount':
      target.discount = edit.discount
      return
    case 'setTip':
      target.tip = edit.tip
      return
    case 'increase': {
      const line = target.lines.find((l) => l.id === edit.lineId)
      if (!line) throw 'This item is no longer on the ticket.'
      line.quantity += 1
      return
    }
    case 'decrease': {
      const line = target.lines.find((l) => l.id === edit.lineId)
      if (!line) throw 'This item is no longer on the ticket.'
      line.quantity -= 1
      line.sentQuantity = Math.min(line.sentQuantity ?? 0, line.quantity)
      target.lines = target.lines.filter((l) => l.quantity > 0)
      return
    }
    case 'remove':
      target.lines = target.lines.filter((l) => l.id !== edit.lineId)
      return
  }
}

function recomputeOrder(order: Order) {
  order.ticket.totals = computeTotals(
    order.ticket.lines,
    order.ticket.taxMilliPercent,
    order.ticket.discount,
    deliveryFeeOf(order.ticket.details),
    order.ticket.tip ?? 0
  )
}

function saveCustomer(phone: string, name: string, address: CustomerAddress | null, note: string) {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 7) return
  const existing = state.customers.find((c) => c.phoneDigits === digits)
  const hasAddr =
    address && (address.number.trim() || address.street.trim() || address.apt.trim() || address.city.trim() || address.zip.trim())
  if (existing) {
    existing.phone = phone
    if (name.trim()) existing.name = name.trim()
    existing.note = note.trim()
    existing.updatedAt = new Date().toISOString()
    if (hasAddr && address) {
      const key = JSON.stringify(address)
      existing.addresses = [address, ...existing.addresses.filter((a) => JSON.stringify(a) !== key)].slice(0, 5)
    }
  } else {
    state.customers.unshift({
      phoneDigits: digits,
      phone,
      name: name.trim(),
      addresses: hasAddr && address ? [address] : [],
      note: note.trim(),
      updatedAt: new Date().toISOString()
    })
  }
}

function requireOrder(id: string): Order {
  const order = state.orders.find((o) => o.id === id)
  if (!order) throw 'Order was not found.'
  return order
}

function saveDraftOrder(draft: Draft): Order {
  const taxRate = state.catalog.taxMilliPercent ?? 8_000
  const order: Order = {
    id: draft.id,
    number: state.nextNumber++,
    ticket: {
      details: clone(draft.details),
      lines: clone(draft.lines),
      taxMilliPercent: taxRate,
      discount: draft.discount ?? null,
      tip: draft.tip ?? 0,
      totals: computeTotals(draft.lines, taxRate, draft.discount, deliveryFeeOf(draft.details), draft.tip ?? 0)
    },
    status: { kind: 'unpaid' },
    createdAt: new Date().toISOString()
  }
  state.orders.push(order)
  if (order.ticket.details.kind === 'phonePickup') {
    saveCustomer(order.ticket.details.phone, order.ticket.details.name, null, order.ticket.details.note ?? '')
  } else if (order.ticket.details.kind === 'delivery') {
    saveCustomer(order.ticket.details.phone, order.ticket.details.name, order.ticket.details.address, order.ticket.details.note)
  }
  state.draft = emptyDraft()
  return order
}

function buildSalesReport(start: string, end: string): SalesReport {
  const s = new Date(start).getTime()
  const e = new Date(end).getTime()
  const report: SalesReport = {
    paidCount: 0,
    subtotal: 0,
    discounts: 0,
    tax: 0,
    deliveryFees: 0,
    tips: 0,
    grandTotal: 0,
    cashCount: 0,
    cashTotal: 0,
    cardCount: 0,
    cardTotal: 0,
    walkIn: { count: 0, total: 0 },
    phonePickup: { count: 0, total: 0 },
    delivery: { count: 0, total: 0 },
    dineIn: { count: 0, total: 0 },
    unpaidCount: 0,
    unpaidTotal: 0,
    voidCount: 0,
    voidTotal: 0
  }
  for (const order of state.orders) {
    const t = new Date(order.createdAt).getTime()
    if (t < s || t >= e) continue
    const tot = order.ticket.totals
    if (order.status.kind === 'paid') {
      report.paidCount += 1
      report.subtotal += tot.subtotal
      report.discounts += tot.discount ?? 0
      report.tax += tot.tax
      report.deliveryFees += tot.deliveryFee ?? 0
      report.tips += tot.tip ?? 0
      report.grandTotal += tot.total
      if (order.status.payment.kind === 'cash') {
        report.cashCount += 1
        report.cashTotal += tot.total
      } else {
        report.cardCount += 1
        report.cardTotal += tot.total
      }
      const ch = report[order.ticket.details.kind]
      ch.count += 1
      ch.total += tot.total
    } else if (order.status.kind === 'unpaid' || order.status.kind === 'cardPending') {
      report.unpaidCount += 1
      report.unpaidTotal += tot.total
    } else if (order.status.kind === 'cancelled') {
      report.voidCount += 1
      report.voidTotal += tot.total
    }
  }
  return report
}

function handleAction(action: Action): Mutation {
  let order: Order | null = null
  switch (action.kind) {
    case 'editDraft':
      applyEdit(state.draft, action.edit)
      break
    case 'resetDraft':
      state.draft = emptyDraft()
      break
    case 'saveOrder':
      order = state.orders.find((o) => o.id === action.id) ?? saveDraftOrder(state.draft)
      break
    case 'submitPickup':
      order = state.orders.find((o) => o.id === action.id) ?? saveDraftOrder(state.draft)
      break
    case 'editOrder': {
      const target = requireOrder(action.id)
      const draftLike = {
        details: target.ticket.details,
        lines: target.ticket.lines,
        discount: target.ticket.discount,
        tip: target.ticket.tip
      }
      applyEdit(draftLike, action.edit)
      target.ticket.details = draftLike.details
      target.ticket.lines = draftLike.lines
      target.ticket.discount = draftLike.discount
      target.ticket.tip = draftLike.tip
      recomputeOrder(target)
      order = target
      break
    }
    case 'markSent': {
      const target = requireOrder(action.id)
      target.ticket.lines = target.ticket.lines.map((l) => ({ ...l, sentQuantity: l.quantity }))
      order = target
      break
    }
    case 'reOrder': {
      const src = requireOrder(action.id)
      const cloned: Order = {
        id: uuid(),
        number: state.nextNumber++,
        ticket: {
          ...clone(src.ticket),
          tip: 0,
          lines: src.ticket.lines.map((l) => ({ ...clone(l), id: uuid(), sentQuantity: 0 }))
        },
        status: { kind: 'unpaid' },
        createdAt: new Date().toISOString()
      }
      recomputeOrder(cloned)
      state.orders.push(cloned)
      order = cloned
      break
    }
    case 'markUnpaid': {
      const target = requireOrder(action.id)
      target.status = { kind: 'unpaid' }
      order = target
      break
    }
    case 'assignDriver': {
      const target = requireOrder(action.id)
      if (target.ticket.details.kind !== 'delivery') throw 'Only delivery orders can be assigned a driver.'
      target.ticket.details = { ...target.ticket.details, driver: action.driver ?? undefined }
      order = target
      break
    }
    case 'saveCustomer':
      saveCustomer(action.phone, action.name, action.address, action.note)
      break
    case 'combineOrders': {
      const src = requireOrder(action.sourceId)
      const dst = requireOrder(action.targetId)
      dst.ticket.lines.push(...clone(src.ticket.lines))
      recomputeOrder(dst)
      src.status = { kind: 'cancelled', at: new Date().toISOString() }
      order = dst
      break
    }
    case 'transferLines': {
      const src = requireOrder(action.sourceId)
      const move = new Set(action.lineIds)
      const moving = src.ticket.lines.filter((l) => move.has(l.id))
      src.ticket.lines = src.ticket.lines.filter((l) => !move.has(l.id))
      recomputeOrder(src)
      if (action.targetId) {
        const dst = requireOrder(action.targetId)
        dst.ticket.lines.push(...clone(moving))
        recomputeOrder(dst)
        order = dst
      } else {
        const created: Order = {
          id: uuid(),
          number: state.nextNumber++,
          ticket: {
            details: clone(src.ticket.details),
            lines: clone(moving),
            taxMilliPercent: src.ticket.taxMilliPercent,
            discount: null,
            tip: 0,
            totals: computeTotals(moving, src.ticket.taxMilliPercent, null, 0, 0)
          },
          status: { kind: 'unpaid' },
          createdAt: new Date().toISOString()
        }
        state.orders.push(created)
        order = created
      }
      break
    }
    case 'batchPay': {
      const now = new Date().toISOString()
      for (const id of action.ids) {
        const target = requireOrder(id)
        if (target.status.kind === 'unpaid') {
          target.status = {
            kind: 'paid',
            at: now,
            payment:
              action.method === 'cash'
                ? { kind: 'cash', received: target.ticket.totals.total, change: 0 }
                : { kind: 'card', attemptId: uuid() }
          }
          order = target
        }
      }
      break
    }
    case 'saveCatalog':
      state.catalog = clone(action.catalog)
      break
    case 'cancelOrder': {
      const target = requireOrder(action.id)
      target.status = { kind: 'cancelled', at: new Date().toISOString() }
      order = target
      break
    }
    case 'takeCash': {
      const target = requireOrder(action.id)
      const total = target.ticket.totals.total
      if (action.received < total) throw 'Received cash is less than the order total.'
      target.status = {
        kind: 'paid',
        at: new Date().toISOString(),
        payment: { kind: 'cash', received: action.received, change: action.received - total }
      }
      order = target
      break
    }
    case 'beginCard': {
      const target = requireOrder(action.id)
      target.status = { kind: 'cardPending', attemptId: action.attemptId }
      order = target
      break
    }
    case 'resolveCard': {
      const target = requireOrder(action.id)
      target.status = action.approved
        ? { kind: 'paid', at: new Date().toISOString(), payment: { kind: 'card', attemptId: action.attemptId } }
        : { kind: 'unpaid' }
      order = target
      break
    }
  }
  return { register: view(), order: order ? clone(order) : null }
}

export async function devInvoke<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  switch (cmd) {
    case 'register_view':
      return view() as T
    case 'register_is_demo':
      return true as T
    case 'register_path':
      return 'browser-dev-memory://demo.sqlite3' as T
    case 'app_version':
      return '0.3.0-dev' as T
    case 'backup_before_update':
      return 'browser-dev-memory://backup.sqlite3' as T
    case 'register_apply':
      return handleAction(args.action as Action) as T
    case 'order_history': {
      const before = args.before as number | null
      const rows = [...state.orders]
        .filter((o) => before === null || o.number < before)
        .sort((a, b) => b.number - a.number)
        .slice(0, 50)
      return clone(rows) as T
    }
    case 'lookup_customers': {
      const query = String(args.query ?? '').trim().toLowerCase()
      const digits = query.replace(/\D/g, '')
      const hits = state.customers.filter(
        (c) =>
          !query ||
          (digits.length >= 2 && c.phoneDigits.includes(digits)) ||
          c.name.toLowerCase().includes(query) ||
          c.phone.toLowerCase().includes(query) ||
          c.addresses.some((a) => a.street.toLowerCase().includes(query))
      )
      return clone(hits.slice(0, 20)) as T
    }
    case 'orders_in_range': {
      const s = new Date(String(args.start)).getTime()
      const e = new Date(String(args.end)).getTime()
      const rows = [...state.orders]
        .filter((o) => {
          const t = new Date(o.createdAt).getTime()
          return t >= s && t < e
        })
        .sort((a, b) => b.number - a.number)
      return clone(rows) as T
    }
    case 'sales_report':
      return buildSalesReport(String(args.start), String(args.end)) as T
    case 'open_map':
      return undefined as T
    case 'open_cash_drawer': {
      const target = state.catalog.printers?.receiptPrinter.trim()
      if (!target) throw 'Configure a receipt printer in Data Manager first.'
      return undefined as T
    }
    case 'print_escpos_order': {
      const printers = state.catalog.printers
      const kind = String(args.kind ?? 'receipt')
      const target = kind === 'kitchen' ? printers?.kitchenPrinter || printers?.receiptPrinter : printers?.receiptPrinter
      return Boolean(target?.trim()) as T
    }
    case 'print_escpos_report':
      return Boolean(state.catalog.printers?.receiptPrinter.trim()) as T
    case 'test_printer':
      if (!String(args.target ?? '').trim()) throw 'Enter or select a printer first.'
      return undefined as T
    case 'list_printers':
      return ['Epson_TM-T88V', 'Star_TSP100_Kitchen'] as T
    default:
      throw `Unsupported dev command: ${cmd}`
  }
}
