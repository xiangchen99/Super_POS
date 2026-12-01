import { useEffect, useState } from 'react'
import { TotalRows } from './Checkout'
import type { Order, OrderStatus } from './contracts'
import type { DocumentKind } from './Payment'
import { lineAmount, messageFor, money, orderDate, orderHistory } from './register'

const statusLabels: Record<OrderStatus['kind'], string> = {
  unpaid: 'Unpaid',
  cardPending: 'Card pending',
  paid: 'Paid',
  cancelled: 'Cancelled'
}

interface Actions {
  busy: boolean
  pay: (order: Order) => void
  print: (order: Order, kind: DocumentKind) => void
  cancel: (order: Order) => void
}

export function OrderHistory({ refresh, ...actions }: Actions & { refresh: number }) {
  const [orders, setOrders] = useState<Order[]>([])
  const [selection, setSelection] = useState<string | null>(null)
  const [isLoading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    orderHistory(null).then((page) => {
      if (!active) return
      setOrders(page)
      setMore(page.length === 50)
    }).catch((reason: unknown) => {
      if (active) setError(messageFor(reason))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [refresh])

  async function loadOlder() {
    const last = orders.at(-1)
    if (!last || isLoading) return
    setLoading(true)
    setError(null)
    try {
      const page = await orderHistory(last.number)
      setOrders((current) => [...current, ...page])
      setMore(page.length === 50)
    } catch (reason) {
      setError(messageFor(reason))
    } finally {
      setLoading(false)
    }
  }

  const selected = orders.find(({ id }) => id === selection) ?? orders[0]
  return (
    <main className="records-layout">
      <section className="records-panel">
        <div className="page-heading"><h1>Orders</h1></div>
        {error && <p className="alert" role="alert">{error}</p>}
        {orders.length > 0 ? (
          <>
            <div className="order-list">
              {orders.map((order) => (
                <button type="button" className="order-row" key={order.id} onClick={() => setSelection(order.id)}
                  aria-pressed={selected?.id === order.id}>
                  <OrderLabel order={order} />
                </button>
              ))}
            </div>
            {more && <button type="button" className="load-older" onClick={() => void loadOlder()} disabled={isLoading}>Load older orders</button>}
          </>
        ) : <p className="empty-state">{isLoading ? 'Loading orders…' : 'Saved orders will appear here.'}</p>}
      </section>
      {selected && <OrderDetail order={selected} {...actions} busy={actions.busy || isLoading} />}
    </main>
  )
}

export function PickupQueue({ orders, ...actions }: Actions & { orders: Order[] }) {
  const pickupOrders = orders.filter(({ ticket }) => ticket.details.kind === 'phonePickup')
    .sort((a, b) => promised(a) - promised(b) || a.number - b.number)
  const [selection, setSelection] = useState<string | null>(null)
  const selected = pickupOrders.find(({ id }) => id === selection) ?? pickupOrders[0]

  return (
    <main className="records-layout">
      <section className="records-panel">
        <div className="page-heading"><h1>Pickup queue</h1></div>
        {pickupOrders.length > 0 ? (
          <div className="order-list">
            {pickupOrders.map((order) => (
              <button type="button" className="order-row" key={order.id} onClick={() => setSelection(order.id)} aria-pressed={selected?.id === order.id}>
                <OrderLabel order={order} />
              </button>
            ))}
          </div>
        ) : <p className="empty-state">No unpaid phone orders. New phone orders appear here after you send them to the kitchen.</p>}
      </section>
      {selected && <OrderDetail order={selected} {...actions} />}
    </main>
  )
}

function promised(order: Order): number {
  const { details } = order.ticket
  return details.kind === 'phonePickup' && details.promisedAt ? Date.parse(details.promisedAt) : Infinity
}

function OrderLabel({ order }: { order: Order }) {
  const { details, totals } = order.ticket
  return (
    <>
      <span className="order-label">
        <strong>#{order.number} · {details.kind === 'phonePickup' ? details.name : 'Walk-in'}</strong>
        <span className="muted">{details.kind === 'phonePickup'
          ? details.promisedAt ? `Due ${orderDate(details.promisedAt)}` : 'Phone pickup'
          : orderDate(order.createdAt)}</span>
      </span>
      <span className="order-row-actions">
        <StatusLabel status={order.status.kind} />
        <strong>{money(totals.total)}</strong>
      </span>
    </>
  )
}

function StatusLabel({ status }: { status: OrderStatus['kind'] }) {
  return <span className={`status ${status}`}>{statusLabels[status]}</span>
}

function OrderDetail({ order, busy, pay, print, cancel }: Actions & { order: Order }) {
  const { ticket, status } = order
  const pickup = ticket.details.kind === 'phonePickup' ? ticket.details : null
  const canPrintKitchen = status.kind !== 'cancelled' && (pickup !== null || status.kind === 'paid')

  return (
    <section className="order-detail" aria-labelledby="order-detail-heading">
      <div className="order-detail-heading"><h2 id="order-detail-heading">Order #{order.number}</h2><StatusLabel status={status.kind} /></div>
      <p className="muted">{orderDate(order.createdAt)}</p>
      {pickup && (
        <dl className="pickup-contact">
          <div><dt>Name</dt><dd>{pickup.name}</dd></div>
          <div><dt>Callback</dt><dd>{pickup.phone}</dd></div>
          {pickup.promisedAt && <div><dt>Promised</dt><dd>{orderDate(pickup.promisedAt)}</dd></div>}
        </dl>
      )}
      <ul className="order-lines">
        {ticket.lines.map((line) => (
          <li key={line.id}>
            <div><strong>{line.quantity} × {line.name}</strong><strong>{money(lineAmount(line))}</strong></div>
            {line.modifiers.length > 0 && <p className="muted">{line.modifiers.map(({ name }) => name).join(', ')}</p>}
          </li>
        ))}
      </ul>
      <TotalRows totals={ticket.totals} />
      {status.kind === 'paid' && (
        <p className="muted">Paid {orderDate(status.at)} · {status.payment.kind === 'cash' ? 'Cash' : 'Card'}</p>
      )}
      <div className="detail-actions">
        {(status.kind === 'unpaid' || status.kind === 'cardPending') && (
          <button type="button" className="primary wide" onClick={() => pay(order)} disabled={busy}>
            {status.kind === 'cardPending' ? 'Check card payment' : 'Take payment'} · {money(ticket.totals.total)}
          </button>
        )}
        {canPrintKitchen && <button type="button" onClick={() => print(order, 'kitchen')} disabled={busy}>Print kitchen ticket</button>}
        {status.kind === 'paid' && <button type="button" onClick={() => print(order, 'receipt')} disabled={busy}>Print receipt</button>}
        {status.kind === 'unpaid' && <button type="button" className="text-button" onClick={() => cancel(order)} disabled={busy}>Cancel order</button>}
      </div>
    </section>
  )
}

export function PrintDocument({ order, kind, demo }: { order: Order; kind: DocumentKind; demo: boolean }) {
  const { ticket, status } = order
  const pickup = ticket.details.kind === 'phonePickup' ? ticket.details : null
  const kitchen = kind === 'kitchen'
  if (!kitchen && status.kind !== 'paid') return null

  return (
    <article className="print-document" aria-hidden="true">
      {demo && <p><strong>DEMO</strong></p>}
      <h1>{kitchen ? 'Kitchen ticket' : 'Golden Dragon'}</h1>
      <h2>#{order.number} · {pickup ? 'Phone pickup' : 'Walk-in'}</h2>
      <p>{orderDate(kitchen || status.kind !== 'paid' ? order.createdAt : status.at)}</p>
      {kitchen && pickup && <p>{pickup.name}{pickup.promisedAt && ` · Due ${orderDate(pickup.promisedAt)}`}</p>}
      <ul className="order-lines">
        {ticket.lines.map((line) => (
          <li key={line.id}>
            <div><strong>{line.quantity} × {line.name}</strong>{!kitchen && <span>{money(lineAmount(line))}</span>}</div>
            {line.modifiers.map((option, index) => <p key={index}>{option.name}</p>)}
          </li>
        ))}
      </ul>
      {!kitchen && status.kind === 'paid' && (
        <>
          <TotalRows totals={ticket.totals} />
          {status.payment.kind === 'cash'
            ? <p>Cash {money(status.payment.received)} · Change {money(status.payment.change)}</p>
            : <p>Paid by card</p>}
        </>
      )}
    </article>
  )
}
