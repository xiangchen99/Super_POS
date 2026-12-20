import { useEffect, useState } from 'react'
import { TotalRows } from './Checkout'
import type { Order } from './contracts'
import { STRINGS, localizedName } from './i18n'
import type { Lang } from './i18n'
import type { DocumentKind } from './Payment'
import { lineAmount, messageFor, money, orderDate, orderHistory } from './register'

export type OrderStatusFilter = 'unpaid' | 'paid' | 'void'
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
  onSelectOrder,
  onClose,
  onNotice
}: {
  lang: Lang
  busy: boolean
  refresh: number
  initialStatus: OrderStatusFilter
  onSelectOrder: (order: Order) => void
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const t = STRINGS[lang].search
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>(initialStatus)
  const [orders, setOrders] = useState<Order[]>([])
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
    orderHistory(null)
      .then((batch) => {
        if (!active) return
        setOrders(batch)
        setHasMore(batch.length === 50)
      })
      .catch((reason: unknown) => {
        if (active) setError(messageFor(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [refresh])

  async function loadOlder() {
    const last = orders.at(-1)
    if (!last || loading || !hasMore) return
    setLoading(true)
    try {
      const batch = await orderHistory(last.number)
      setOrders((cur) => [...cur, ...batch])
      setHasMore(batch.length === 50)
    } catch (reason) {
      setError(messageFor(reason))
    } finally {
      setLoading(false)
    }
  }

  const filtered = orders.filter((order) => {
    const statusOk =
      statusFilter === 'unpaid'
        ? order.status.kind === 'unpaid' || order.status.kind === 'cardPending'
        : statusFilter === 'paid'
          ? order.status.kind === 'paid'
          : order.status.kind === 'cancelled'
    if (!statusOk) return false
    if (typeFilter === 'walkIn') return order.ticket.details.kind === 'walkIn'
    if (typeFilter === 'pickUp') return order.ticket.details.kind === 'phonePickup'
    if (typeFilter === 'dineIn' || typeFilter === 'delivery') return false
    return true
  })

  const pageCount = Math.max(1, Math.ceil(filtered.length / ORDERS_PER_PAGE))
  const safePage = Math.min(page, pageCount - 1)
  const pageOrders = filtered.slice(safePage * ORDERS_PER_PAGE, (safePage + 1) * ORDERS_PER_PAGE)

  function handleSearchOk() {
    const trimmed = searchId.trim()
    if (!trimmed) return
    const targetNum = Number(trimmed)
    const found = orders.find((o) => o.number === targetNum)
    if (found) onSelectOrder(found)
    else onNotice(t.orderNotFound(trimmed))
  }

  async function handleNextPage() {
    if (safePage < pageCount - 1) {
      setPage(safePage + 1)
    } else if (hasMore) {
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
                  if (id === 'dineIn' || id === 'delivery') {
                    onNotice(STRINGS[lang].notAvailable(label))
                    return
                  }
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

        {error && <p className="pos-alert" role="alert">{error}</p>}

        <div className="orders-grid-5x4">
          {Array.from({ length: ORDERS_PER_PAGE }).map((_, idx) => {
            const order = pageOrders[idx]
            if (!order) return <div key={`os-${idx}`} className="order-grid-slot" aria-hidden="true" />
            const details = order.ticket.details
            return (
              <button
                type="button"
                key={order.id}
                className={cardClass(order)}
                disabled={busy}
                onClick={() => onSelectOrder(order)}
              >
                <span className="order-card-num">{order.number}</span>
                <span className="order-card-line">
                  {t.totalLabel}:{money(order.ticket.totals.total)}
                </span>
                <span className="order-card-line">
                  {t.timeLabel}:{shortDateTime(order.createdAt)}
                </span>
                <span className="order-card-line">
                  {t.serverLabel}:{t.serverValue}
                </span>
                <span className="order-card-line">
                  {t.nameLabel}:{details.kind === 'phonePickup' ? details.name : ''}
                </span>
              </button>
            )
          })}
        </div>

        {!loading && filtered.length === 0 && <div className="search-empty-overlay">{t.noOrders}</div>}

        <div className="search-pager-bar">
          <button type="button" className="silver-btn pager-btn" disabled={safePage === 0} onClick={() => setPage(0)}>
            {STRINGS[lang].first}
          </button>
          <button type="button" className="silver-btn pager-btn" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
            {STRINGS[lang].prev}
          </button>
          <div className="pager-total">{loading ? t.loading : t.totalCount(filtered.length)}</div>
          <button type="button" className="silver-btn pager-btn" disabled={safePage >= pageCount - 1 && !hasMore} onClick={() => void handleNextPage()}>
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
          <button type="button" className="silver-btn numpad-fn" onClick={() => onNotice(STRINGS[lang].notAvailable(t.selectTime))}>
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
          <button type="button" className="silver-btn side-act-btn" onClick={() => onNotice(STRINGS[lang].notAvailable(t.batchPayment))}>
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
  print: (order: Order, kind: DocumentKind) => void
  cancel: (order: Order) => void
  close: () => void
  onNotice: (message: string) => void
}) {
  const t = STRINGS[lang].detail
  const { ticket, status } = order
  const pickup = ticket.details.kind === 'phonePickup' ? ticket.details : null
  const { date, time } = receiptDate(order.createdAt)
  const canPay = status.kind === 'unpaid' || status.kind === 'cardPending'

  return (
    <main className="detail-pos">
      <div className="detail-col">
        <button type="button" className="silver-btn detail-btn" disabled={busy || status.kind !== 'unpaid'} onClick={() => cancel(order)}>
          {t.deleteOrder}
        </button>
        <button type="button" className="silver-btn detail-btn" disabled={busy} onClick={() => onNotice(STRINGS[lang].notAvailable(t.changeOrder))}>
          {t.changeOrder}
        </button>
        <button type="button" className="silver-btn detail-btn" disabled={busy || !canPay} onClick={() => pay(order)}>
          {t.payment}
        </button>
        <button type="button" className="silver-btn detail-btn" disabled={busy} onClick={() => onNotice(STRINGS[lang].notAvailable(t.unpaid))}>
          {t.unpaid}
        </button>
        <button type="button" className="silver-btn detail-btn" disabled={busy} onClick={() => onNotice(STRINGS[lang].notAvailable(t.tip))}>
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
          <strong>{pickup ? STRINGS[lang].checkout.pickUp : STRINGS[lang].checkout.walkIn}</strong>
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
          <div>
            <span>{t.tax}</span>
            <span>{(ticket.totals.tax / 100).toFixed(2)}</span>
          </div>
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
        <button type="button" className="silver-btn detail-btn" disabled={busy} onClick={() => onNotice(STRINGS[lang].notAvailable(t.map))}>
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
        <button type="button" className="silver-btn detail-btn" disabled={busy} onClick={() => onNotice(STRINGS[lang].notAvailable(t.reOrder))}>
          {t.reOrder}
        </button>
        <button type="button" className="red-pos-btn detail-btn" disabled={busy} onClick={close}>
          {t.close}
        </button>
      </div>
    </main>
  )
}

export function PrintDocument({ order, kind, demo, lang }: { order: Order; kind: DocumentKind; demo: boolean; lang: Lang }) {
  const { ticket, status } = order
  const pickup = ticket.details.kind === 'phonePickup' ? ticket.details : null
  const kitchen = kind === 'kitchen'
  const t = STRINGS[lang].detail
  if (!kitchen && status.kind !== 'paid') return null

  return (
    <article className="print-document" aria-hidden="true">
      {demo && (
        <p>
          <strong>{t.demoStamp}</strong>
        </p>
      )}
      <h1>{kitchen ? t.kitchenTitle : t.storeName}</h1>
      <h2>
        #{order.number} · {pickup ? STRINGS[lang].checkout.pickUp : STRINGS[lang].checkout.walkIn}
      </h2>
      <p>{orderDate(kitchen || status.kind !== 'paid' ? order.createdAt : status.at)}</p>
      {kitchen && pickup && (
        <p>
          {pickup.name}
          {pickup.promisedAt && ` · ${t.dueLabel} ${orderDate(pickup.promisedAt)}`}
        </p>
      )}
      <ul className="order-lines">
        {ticket.lines.map((line) => (
          <li key={line.id}>
            <div>
              <strong>
                {line.quantity} × {localizedName(line, lang)}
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
