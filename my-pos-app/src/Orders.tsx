import { useEffect, useState } from 'react'
import { TotalRows } from './Checkout'
import type { BatchPayMethod, Order } from './contracts'
import { STRINGS, localizedName } from './i18n'
import type { Lang } from './i18n'
import type { DocumentKind } from './Payment'
import {
  formatAddress,
  lineAmount,
  localDateRange,
  messageFor,
  money,
  offsetLocalDate,
  openMap,
  orderDate,
  orderHistory,
  ordersInRange,
  todayLocalDate
} from './register'

export type OrderStatusFilter = 'unpaid' | 'paid' | 'void'
export type SearchMode = 'view' | 'pay' | 'modify'
type TypeFilter = 'dineIn' | 'walkIn' | 'pickUp' | 'delivery' | 'all'

const ORDERS_PER_PAGE = 20

function shortDateTime(iso: string): string {
  const d = new Date(iso)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${min}`
}

function receiptDate(iso: string): { date: string; time: string } {
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
  return { date: `${dd}-${mm}-${yyyy}`, time }
}

function cardClass(order: Order): string {
  if (order.status.kind === 'cardPending') return 'order-grid-card pending'
  if (order.status.kind === 'unpaid') return 'order-grid-card unpaid'
  if (order.status.kind === 'cancelled') return 'order-grid-card void'
  return order.status.payment.kind === 'cash' ? 'order-grid-card cash' : 'order-grid-card card'
}

export function SearchOrdersScreen({
  lang,
  busy,
  refresh,
  initialStatus,
  mode,
  openOrders,
  onSelectOrder,
  onBatchPay,
  onClose,
  onNotice
}: {
  lang: Lang
  busy: boolean
  refresh: number
  initialStatus: OrderStatusFilter
  mode: SearchMode
  openOrders: Order[]
  onSelectOrder: (order: Order, statusFilter: OrderStatusFilter) => void
  onBatchPay: (ids: string[], method: BatchPayMethod) => void
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const t = STRINGS[lang].search
  const p3 = STRINGS[lang].phase3
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>(initialStatus)
  const [historyOrders, setHistoryOrders] = useState<Order[]>([])
  const [dateOrders, setDateOrders] = useState<Order[] | null>(null)
  const [showDateBar, setShowDateBar] = useState(false)
  const [dateFilter, setDateFilter] = useState('')
  const [batchMode, setBatchMode] = useState(false)
  const [batchIds, setBatchIds] = useState<string[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [searchId, setSearchId] = useState('')

  useEffect(() => {
    setStatusFilter(initialStatus)
    setPage(0)
  }, [initialStatus])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    if (dateFilter) {
      const { start, end } = localDateRange(dateFilter, dateFilter)
      ordersInRange(start, end)
        .then((batch) => {
          if (!active) return
          setDateOrders(batch)
          setHasMore(false)
        })
        .catch((reason: unknown) => {
          if (active) setError(messageFor(reason))
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    } else {
      setDateOrders(null)
      orderHistory(null)
        .then((batch) => {
          if (!active) return
          setHistoryOrders(batch)
          setHasMore(batch.length === 50)
        })
        .catch((reason: unknown) => {
          if (active) setError(messageFor(reason))
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }
    return () => {
      active = false
    }
  }, [refresh, dateFilter])

  async function loadOlder() {
    const last = historyOrders.at(-1)
    if (!last || loading || !hasMore) return
    setLoading(true)
    try {
      const batch = await orderHistory(last.number)
      setHistoryOrders((cur) => [...cur, ...batch])
      setHasMore(batch.length === 50)
    } catch (reason) {
      setError(messageFor(reason))
    } finally {
      setLoading(false)
    }
  }

  // Unpaid tab always reads directly from live openOrders (unless a date filter is active).
  const sourceOrders = dateOrders ?? (statusFilter === 'unpaid' ? openOrders : historyOrders)
  const trimmedSearch = searchId.trim()
  const batchTotal = openOrders
    .filter((o) => batchIds.includes(o.id))
    .reduce((sum, o) => sum + o.ticket.totals.total, 0)

  function toggleBatchId(id: string) {
    setBatchIds((cur) => (cur.includes(id) ? cur.filter((entry) => entry !== id) : [...cur, id]))
  }

  const filtered = sourceOrders.filter((order) => {
    const statusOk =
      statusFilter === 'unpaid'
        ? order.status.kind === 'unpaid' || order.status.kind === 'cardPending'
        : statusFilter === 'paid'
          ? order.status.kind === 'paid'
          : order.status.kind === 'cancelled'
    if (!statusOk) return false
    if (typeFilter === 'walkIn' && order.ticket.details.kind !== 'walkIn') return false
    if (typeFilter === 'pickUp' && order.ticket.details.kind !== 'phonePickup') return false
    if (typeFilter === 'delivery' && order.ticket.details.kind !== 'delivery') return false
    if (typeFilter === 'dineIn' && order.ticket.details.kind !== 'dineIn') return false
    if (trimmedSearch && !String(order.number).includes(trimmedSearch)) return false
    return true
  })

  const pageCount = Math.max(1, Math.ceil(filtered.length / ORDERS_PER_PAGE))
  const safePage = Math.min(page, pageCount - 1)
  const pageOrders = filtered.slice(safePage * ORDERS_PER_PAGE, (safePage + 1) * ORDERS_PER_PAGE)

  function handleSearchOk() {
    if (!trimmedSearch) return
    const targetNum = Number(trimmedSearch)
    const found =
      openOrders.find((o) => o.number === targetNum) ?? historyOrders.find((o) => o.number === targetNum)
    if (found) onSelectOrder(found, statusFilter)
    else onNotice(t.orderNotFound(trimmedSearch))
  }

  async function handleNextPage() {
    if (safePage < pageCount - 1) {
      setPage(safePage + 1)
    } else if (statusFilter !== 'unpaid' && hasMore) {
      await loadOlder()
      setPage((p) => p + 1)
    }
  }

  const typeTabs: [TypeFilter, string][] = [
    ['dineIn', t.dineIn],
    ['walkIn', t.walkIn],
    ['pickUp', t.pickUp],
    ['delivery', t.delivery],
    ['all', t.all]
  ]
  const statusTabs: [OrderStatusFilter, string][] = [
    ['unpaid', t.unpaid],
    ['paid', t.paid],
    ['void', t.void]
  ]

  return (
    <main className="search-pos">
      <section className="search-left">
        <div className="search-tabs-bar">
          <div className="search-type-tabs">
            {typeTabs.map(([id, label]) => (
              <button
                type="button"
                key={id}
                className={typeFilter === id ? 'orange-tab-btn search-tab active' : 'silver-btn search-tab'}
                onClick={() => {
                  setTypeFilter(id)
                  setPage(0)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="search-status-tabs">
            {statusTabs.map(([id, label]) => (
              <button
                type="button"
                key={id}
                className={statusFilter === id ? 'purple-tab-btn search-tab active' : 'silver-btn search-tab'}
                onClick={() => {
                  setStatusFilter(id)
                  setPage(0)
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {mode !== 'view' && statusFilter === 'unpaid' && !batchMode && (
          <div className="pos-mode-banner">
            {mode === 'pay' ? t.payModeBanner : t.modifyModeBanner}
          </div>
        )}

        {showDateBar && (
          <div className="flex items-center gap-1.5 bg-slate-200 border border-gray-500 p-1.5">
            <button type="button" className={!dateFilter ? 'orange-tab-btn h-8 px-2.5 text-xs' : 'silver-btn h-8 px-2.5 text-xs'} onClick={() => { setDateFilter(''); setPage(0) }}>
              {p3.allDates}
            </button>
            <button type="button" className={dateFilter === todayLocalDate() ? 'orange-tab-btn h-8 px-2.5 text-xs' : 'silver-btn h-8 px-2.5 text-xs'} onClick={() => { setDateFilter(todayLocalDate()); setPage(0) }}>
              {p3.today}
            </button>
            <button type="button" className={dateFilter === offsetLocalDate(-1) ? 'orange-tab-btn h-8 px-2.5 text-xs' : 'silver-btn h-8 px-2.5 text-xs'} onClick={() => { setDateFilter(offsetLocalDate(-1)); setPage(0) }}>
              {p3.yesterday}
            </button>
            <input
              type="date"
              className="h-8 px-1.5 border border-gray-500 bg-white text-xs"
              value={dateFilter}
              onChange={(e) => { setDateFilter(e.target.value); setPage(0) }}
            />
          </div>
        )}

        {batchMode && statusFilter === 'unpaid' && (
          <div className="flex items-center justify-between gap-2 bg-emerald-900 text-white px-3 py-1.5 text-sm font-bold rounded-sm">
            <span>
              {p3.selectedCount(batchIds.length)} · {money(batchTotal)}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                className="green-pay-btn h-8 px-3 text-xs"
                disabled={busy || batchIds.length === 0}
                onClick={() => {
                  onBatchPay(batchIds, 'cash')
                  setBatchIds([])
                  setBatchMode(false)
                }}
              >
                {p3.payCash}
              </button>
              <button
                type="button"
                className="teal-btn h-8 px-3 text-xs"
                disabled={busy || batchIds.length === 0}
                onClick={() => {
                  onBatchPay(batchIds, 'card')
                  setBatchIds([])
                  setBatchMode(false)
                }}
              >
                {p3.payCard}
              </button>
              <button
                type="button"
                className="red-pos-btn h-8 px-3 text-xs"
                onClick={() => { setBatchIds([]); setBatchMode(false) }}
              >
                {STRINGS[lang].cancel}
              </button>
            </div>
          </div>
        )}

        {error && <p className="pos-alert" role="alert">{error}</p>}

        <div className="orders-grid-5x4">
          {Array.from({ length: ORDERS_PER_PAGE }).map((_, idx) => {
            const order = pageOrders[idx]
            if (!order) return <div key={`os-${idx}`} className="order-grid-slot" aria-hidden="true" />
            const details = order.ticket.details
            const itemCount = order.ticket.lines.reduce((sum, line) => sum + line.quantity, 0)
            const picked = batchMode && batchIds.includes(order.id)
            return (
              <button
                type="button"
                key={order.id}
                className={picked ? `${cardClass(order)} batch-selected` : cardClass(order)}
                disabled={busy || (batchMode && order.status.kind !== 'unpaid')}
                onClick={() => {
                  if (batchMode && statusFilter === 'unpaid') toggleBatchId(order.id)
                  else onSelectOrder(order, statusFilter)
                }}
              >
                {batchMode && statusFilter === 'unpaid' && (
                  <span className={picked ? 'order-batch-check checked' : 'order-batch-check'} aria-hidden="true">
                    {picked ? '✓' : ''}
                  </span>
                )}
                <span className="order-card-num">
                  {order.number}
                </span>
                <span className="order-card-line">
                  {t.totalLabel}:{money(order.ticket.totals.total)}
                </span>
                <span className="order-card-line">
                  {t.timeLabel}:{shortDateTime(order.createdAt)}
                </span>
                <span className="order-card-line">
                  {details.kind === 'phonePickup'
                    ? t.pickUp
                    : details.kind === 'delivery'
                      ? t.delivery
                      : details.kind === 'dineIn'
                        ? `${t.dineIn} ${details.table} (${details.guests})`
                        : t.walkIn}{' '}
                  · {t.itemCountShort(itemCount)}
                </span>
                <span className="order-card-line">
                  {details.kind === 'phonePickup'
                    ? `${t.nameLabel}:${details.name || details.phone}`
                    : details.kind === 'delivery'
                      ? details.driver || formatAddress(details.address) || details.name || details.phone
                      : details.kind === 'dineIn'
                        ? ''
                        : ''}
                </span>
              </button>
            )
          })}
        </div>

        {!(statusFilter !== 'unpaid' && loading) && filtered.length === 0 && (
          <div className="search-empty-overlay">{t.noOrders}</div>
        )}

        <div className="search-pager-bar">
          <button type="button" className="silver-btn pager-btn" disabled={safePage === 0} onClick={() => setPage(0)}>
            {STRINGS[lang].first}
          </button>
          <button type="button" className="silver-btn pager-btn" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
            {STRINGS[lang].prev}
          </button>
          <div className="pager-total">
            {statusFilter !== 'unpaid' && loading ? t.loading : t.totalCount(filtered.length)}
          </div>
          <button
            type="button"
            className="silver-btn pager-btn"
            disabled={safePage >= pageCount - 1 && (statusFilter === 'unpaid' || !hasMore)}
            onClick={() => void handleNextPage()}
          >
            {STRINGS[lang].next}
          </button>
          <button type="button" className="silver-btn pager-btn" disabled={safePage >= pageCount - 1} onClick={() => setPage(pageCount - 1)}>
            {STRINGS[lang].last}
          </button>
        </div>
      </section>

      <aside className="search-right">
        <div className="numpad-display-row">
          <input
            aria-label={t.searchByOrderId}
            className="numpad-input"
            value={searchId}
            onChange={(e) => setSearchId(e.target.value.replace(/\D/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSearchOk()
            }}
          />
          <button type="button" className="red-text-btn numpad-clear" onClick={() => setSearchId('')}>
            C
          </button>
        </div>

        <div className="search-numpad">
          {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((digit) => (
            <button type="button" key={digit} className="silver-btn numpad-key" onClick={() => setSearchId((v) => v + digit)}>
              {digit}
            </button>
          ))}
          <button type="button" className="silver-btn numpad-key" onClick={() => setSearchId((v) => v + '0')}>
            0
          </button>
          <button
            type="button"
            className={showDateBar || dateFilter ? 'orange-tab-btn numpad-fn' : 'silver-btn numpad-fn'}
            onClick={() => setShowDateBar((v) => !v)}
          >
            {t.selectTime}
          </button>
          <button type="button" className="silver-btn numpad-ok" onClick={handleSearchOk}>
            {t.ok}
          </button>
        </div>

        <div className="search-side-actions">
          <button type="button" className="silver-btn side-act-btn" onClick={handleSearchOk}>
            {t.searchByOrderId}
          </button>
          <button type="button" className="red-text-btn side-act-btn" onClick={onClose}>
            {t.close}
          </button>
        </div>

        <div className="search-legend">
          <div className="legend-row">
            <span className="swatch swatch-notsend" />
            <span>{t.notSendOrder}</span>
          </div>
          <div className="legend-row">
            <span className="swatch swatch-waiting" />
            <span>{t.waitingOrder}</span>
          </div>
          <div className="legend-row">
            <span className="swatch swatch-cash" />
            <span>{t.cash}</span>
          </div>
          <div className="legend-row">
            <span className="swatch swatch-card" />
            <span>{t.cards}</span>
          </div>
          <div className="legend-row">
            <span className="swatch swatch-online" />
            <span>{t.online}</span>
          </div>
          <div className="legend-row">
            <span className="swatch swatch-other" />
            <span>{t.other}</span>
          </div>
        </div>

        <div className="search-bottom-btns">
          <button
            type="button"
            className={batchMode ? 'orange-tab-btn side-act-btn' : 'silver-btn side-act-btn'}
            onClick={() => {
              setStatusFilter('unpaid')
              setBatchMode((v) => !v)
              setBatchIds([])
            }}
          >
            {t.batchPayment}
          </button>
          <button type="button" className="silver-btn side-act-btn" onClick={() => onNotice(STRINGS[lang].notAvailable(t.onlineOrder))}>
            {t.onlineOrder}
          </button>
        </div>
      </aside>
    </main>
  )
}

export function OrderDetailScreen({
  order,
  lang,
  busy,
  demo,
  pay,
  modify,
  markUnpaid,
  openTip,
  reOrder,
  print,
  cancel,
  close,
  onNotice
}: {
  order: Order
  lang: Lang
  busy: boolean
  demo: boolean
  pay: (order: Order) => void
  modify: (order: Order) => void
  markUnpaid: (order: Order) => void
  openTip: (order: Order) => void
  reOrder: (order: Order) => void
  print: (order: Order, kind: DocumentKind) => void
  cancel: (order: Order) => void
  close: () => void
  onNotice: (message: string) => void
}) {
  const t = STRINGS[lang].detail
  const p = STRINGS[lang].phase1
  const { ticket, status } = order
  const pickup = ticket.details.kind === 'phonePickup' ? ticket.details : null
  const delivery = ticket.details.kind === 'delivery' ? ticket.details : null
  const dineIn = ticket.details.kind === 'dineIn' ? ticket.details : null
  const deliveryAddr = delivery ? formatAddress(delivery.address) : ''
  const { date, time } = receiptDate(order.createdAt)
  const canPay = status.kind === 'unpaid' || status.kind === 'cardPending'
  const canTip = status.kind === 'unpaid' || (status.kind === 'paid' && status.payment.kind === 'card')
  const typeLabel = pickup
    ? STRINGS[lang].checkout.pickUp
    : delivery
      ? STRINGS[lang].home.delivery
      : dineIn
        ? `${STRINGS[lang].home.dineIn} ${dineIn.table}`
        : STRINGS[lang].checkout.walkIn

  return (
    <main className="detail-pos">
      <div className="detail-col">
        <button type="button" className="silver-btn detail-btn" disabled={busy || status.kind !== 'unpaid'} onClick={() => cancel(order)}>
          {t.deleteOrder}
        </button>
        <button type="button" className="silver-btn detail-btn" disabled={busy || status.kind !== 'unpaid'} onClick={() => modify(order)}>
          {t.changeOrder}
        </button>
        <button type="button" className="silver-btn detail-btn" disabled={busy || !canPay} onClick={() => pay(order)}>
          {t.payment}
        </button>
        <button type="button" className="silver-btn detail-btn" disabled={busy || status.kind !== 'paid'} onClick={() => markUnpaid(order)}>
          {t.unpaid}
        </button>
        <button type="button" className="silver-btn detail-btn" disabled={busy || !canTip} onClick={() => openTip(order)}>
          {t.tip}
        </button>
      </div>

      <article className="receipt-preview">
        {demo && <p className="receipt-demo">{t.demoStamp}</p>}
        <header className="receipt-header">
          <strong>{t.storeName}</strong>
        </header>
        <hr className="receipt-double" />
        <div className="receipt-meta-row">
          <span>{t.serverLine}</span>
          <strong>{typeLabel}</strong>
        </div>
        <div className="receipt-meta-row">
          <span>{date}</span>
          <span>{time}</span>
        </div>
        <hr className="receipt-double" />
        {pickup && (
          <div className="receipt-customer">
            <div>{pickup.phone}</div>
            {pickup.name && <div>{pickup.name}</div>}
            {pickup.note && <div>{pickup.note}</div>}
          </div>
        )}
        {delivery && (
          <div className="receipt-customer">
            <div>{delivery.phone}</div>
            {delivery.name && <div>{delivery.name}</div>}
            {deliveryAddr && <div>{deliveryAddr}</div>}
            {delivery.driver && <div>Driver: {delivery.driver}</div>}
            {delivery.note && <div>{delivery.note}</div>}
          </div>
        )}
        {dineIn && (
          <div className="receipt-customer">
            <div>{STRINGS[lang].phase2.tableLabel(dineIn.table)} · {STRINGS[lang].phase2.guestsLabel(dineIn.guests)}</div>
          </div>
        )}
        <ul className="receipt-lines">
          {ticket.lines.map((line) => (
            <li key={line.id}>
              <div className="receipt-item-row">
                <span>
                  {line.quantity} {localizedName(line, lang)}
                </span>
                <span>{(lineAmount(line) / 100).toFixed(2)}</span>
              </div>
              {line.modifiers.map((mod, idx) => (
                <div className="receipt-mod-row" key={idx}>
                  {localizedName(mod, lang)}
                </div>
              ))}
            </li>
          ))}
        </ul>
        <div className="receipt-totals">
          <div>
            <span>{t.subTotal}</span>
            <span>{(ticket.totals.subtotal / 100).toFixed(2)}</span>
          </div>
          {(ticket.totals.discount ?? 0) > 0 && (
            <div>
              <span>{p.discountLabel}:</span>
              <span>−{((ticket.totals.discount ?? 0) / 100).toFixed(2)}</span>
            </div>
          )}
          <div>
            <span>{t.tax}</span>
            <span>{(ticket.totals.tax / 100).toFixed(2)}</span>
          </div>
          {(ticket.totals.deliveryFee ?? 0) > 0 && (
            <div>
              <span>{STRINGS[lang].phase2.deliveryFeeLabel}:</span>
              <span>{((ticket.totals.deliveryFee ?? 0) / 100).toFixed(2)}</span>
            </div>
          )}
          {(ticket.totals.tip ?? 0) > 0 && (
            <div>
              <span>{p.tipLabel}:</span>
              <span>{((ticket.totals.tip ?? 0) / 100).toFixed(2)}</span>
            </div>
          )}
          <div className="receipt-grand">
            <span>{t.total}</span>
            <span>{(ticket.totals.total / 100).toFixed(2)}</span>
          </div>
        </div>
        <div className="receipt-ticket-id">
          {t.ticketId}
          {order.number}
        </div>
        <div className="receipt-status-line">
          {status.kind === 'paid' && (
            <span>
              {status.payment.kind === 'cash'
                ? `${t.cashPaid}: ${money(status.payment.received)} · ${t.change}: ${money(status.payment.change)}`
                : t.cardPaid}
            </span>
          )}
          {status.kind === 'unpaid' && <span>{t.unpaidBadge}</span>}
          {status.kind === 'cardPending' && <span>{t.cardPending}</span>}
          {status.kind === 'cancelled' && <span>{t.cancelled}</span>}
        </div>
        <hr className="receipt-double" />
        <p className="receipt-thanks">{t.thankYou}</p>
      </article>

      <div className="detail-col">
        <button
          type="button"
          className="silver-btn detail-btn"
          disabled={busy || !deliveryAddr}
          onClick={() => {
            if (!deliveryAddr) {
              onNotice(STRINGS[lang].phase2.noAddressForMap)
              return
            }
            void openMap(deliveryAddr).catch((reason: unknown) => onNotice(messageFor(reason)))
          }}
        >
          {t.map}
        </button>
        <button
          type="button"
          className="silver-btn detail-btn"
          disabled={busy || status.kind === 'cancelled'}
          onClick={() => print(order, status.kind === 'paid' ? 'receipt' : 'kitchen')}
        >
          {t.print}
        </button>
        {status.kind === 'paid' && (
          <button type="button" className="silver-btn detail-btn" disabled={busy} onClick={() => print(order, 'kitchen')}>
            {t.printKitchen}
          </button>
        )}
        <button type="button" className="silver-btn detail-btn" disabled={busy} onClick={() => reOrder(order)}>
          {t.reOrder}
        </button>
        <button type="button" className="red-pos-btn detail-btn" disabled={busy} onClick={close}>
          {t.close}
        </button>
      </div>
    </main>
  )
}

export function PrintDocument({
  order,
  kind,
  demo,
  lang,
  deltaOnly
}: {
  order: Order
  kind: DocumentKind
  demo: boolean
  lang: Lang
  deltaOnly?: boolean
}) {
  const { ticket, status } = order
  const pickup = ticket.details.kind === 'phonePickup' ? ticket.details : null
  const delivery = ticket.details.kind === 'delivery' ? ticket.details : null
  const dineIn = ticket.details.kind === 'dineIn' ? ticket.details : null
  const kitchen = kind === 'kitchen'
  const t = STRINGS[lang].detail
  const p = STRINGS[lang].phase1
  if (!kitchen && status.kind !== 'paid') return null

  const typeLabel = pickup
    ? STRINGS[lang].checkout.pickUp
    : delivery
      ? STRINGS[lang].home.delivery
      : dineIn
        ? `${STRINGS[lang].home.dineIn} ${dineIn.table} (${dineIn.guests})`
        : STRINGS[lang].checkout.walkIn

  const printableLines =
    kitchen && deltaOnly
      ? ticket.lines
          .map((line) => ({ line, qty: line.quantity - (line.sentQuantity ?? 0) }))
          .filter((entry) => entry.qty > 0)
      : ticket.lines.map((line) => ({ line, qty: line.quantity }))

  return (
    <article className="print-document" aria-hidden="true">
      {demo && (
        <p>
          <strong>{t.demoStamp}</strong>
        </p>
      )}
      <h1>{kitchen ? (deltaOnly ? p.newItemsTitle : t.kitchenTitle) : t.storeName}</h1>
      <h2>
        #{order.number} · {typeLabel}
      </h2>
      <p>{orderDate(kitchen || status.kind !== 'paid' ? order.createdAt : status.at)}</p>
      {pickup && (
        <p>
          {pickup.name} {pickup.phone}
          {pickup.promisedAt && ` · ${t.dueLabel} ${orderDate(pickup.promisedAt)}`}
        </p>
      )}
      {delivery && (
        <p>
          {delivery.name} {delivery.phone} · {formatAddress(delivery.address)}
          {delivery.driver && ` · ${delivery.driver}`}
        </p>
      )}
      <ul className="order-lines">
        {printableLines.map(({ line, qty }) => (
          <li key={line.id}>
            <div>
              <strong>
                {qty} × {localizedName(line, lang)}
              </strong>
              {!kitchen && <span>{money(lineAmount(line))}</span>}
            </div>
            {line.modifiers.map((option, index) => (
              <p key={index}>{localizedName(option, lang)}</p>
            ))}
          </li>
        ))}
      </ul>
      {!kitchen && status.kind === 'paid' && (
        <>
          <TotalRows totals={ticket.totals} lang={lang} />
          {status.payment.kind === 'cash' ? (
            <p>
              {t.cashPaid} {money(status.payment.received)} · {t.change} {money(status.payment.change)}
            </p>
          ) : (
            <p>{t.cardPaid}</p>
          )}
        </>
      )}
    </article>
  )
}
