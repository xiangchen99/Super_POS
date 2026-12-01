import { useState } from 'react'
import Dialog from './Dialog'
import type { CheckoutTarget } from './Checkout'
import type { Cents, Order } from './contracts'
import { money, parseMoney } from './register'

interface DialogProps {
  busy: boolean
  error: string | null
  close: () => void
}

interface PaymentProps extends DialogProps {
  target: CheckoutTarget
  takeCash: (received: Cents) => void
  beginCard: () => void
  cardUnavailable: boolean
}

export function PaymentDialog({ target, busy, error, close, takeCash, beginCard, cardUnavailable }: PaymentProps) {
  const [received, setReceived] = useState('')
  const cents = parseMoney(received)
  const change = cents !== null && cents >= target.total ? cents - target.total : null
  return (
    <Dialog title={target.number ? `Payment for #${target.number}` : 'Take payment'}
      onClose={close} busy={busy} error={error}>
      <div className="dialog-body payment-body">
        <div className="payment-amount"><span>Amount due</span><strong>{money(target.total)}</strong></div>
        <form className="cash-form" onSubmit={(event) => {
          event.preventDefault()
          if (cents !== null && change !== null) takeCash(cents)
        }}>
          <label>Cash received<input data-autofocus type="text" inputMode="decimal" placeholder="0.00"
            value={received} onChange={(event) => setReceived(event.target.value)} disabled={busy} /></label>
          <div className="cash-options">
            <button type="button" onClick={() => setReceived((target.total / 100).toFixed(2))} disabled={busy}>Exact cash</button>
            {[1000, 2000, 5000].filter((bill) => bill > target.total).map((bill) => (
              <button type="button" key={bill} onClick={() => setReceived(String(bill / 100))} disabled={busy}>{money(bill)}</button>
            ))}
          </div>
          <div className="change-due"><span>Change due</span><strong>{change === null ? '—' : money(change)}</strong></div>
          <button type="submit" className="primary wide" disabled={change === null || busy}>Record cash payment</button>
        </form>
        <button type="button" className="wide" onClick={beginCard} disabled={busy || cardUnavailable}>
          Start card payment
        </button>
        {cardUnavailable && <p className="muted">Resolve the pending card payment before starting another.</p>}
      </div>
    </Dialog>
  )
}

interface CardProps extends DialogProps {
  order: Order
  recovery: boolean
  resolve: (approved: boolean) => void
}

export function CardDialog({ order, recovery, busy, error, close, resolve }: CardProps) {
  return (
    <Dialog title={recovery ? `Check card payment for #${order.number}` : `Card payment for #${order.number}`}
      onClose={close} busy={busy} error={error}>
      <div className="dialog-body payment-body">
        <div className="payment-amount"><span>Card total</span><strong>{money(order.ticket.totals.total)}</strong></div>
        {recovery
          ? <p>Check the last transaction on the separate terminal and verify whether it approved this amount.</p>
          : <p>Charge this amount on the separate card terminal. Wait for its approval before you record the payment here.</p>}
        <div className="dialog-actions">
          <button type="button" onClick={() => resolve(false)} disabled={busy}>No charge approved</button>
          <button type="button" className="primary" onClick={() => resolve(true)} disabled={busy}>Record approval</button>
        </div>
      </div>
    </Dialog>
  )
}

export type DocumentKind = 'kitchen' | 'receipt'

export function SaleDialog({ order, busy, error, close, print }: DialogProps & {
  order: Order; print: (order: Order, kind: DocumentKind) => void
}) {
  if (order.status.kind !== 'paid') return null
  const { payment } = order.status

  return (
    <Dialog title={`Order #${order.number} paid`} onClose={close} busy={busy} error={error}>
      <div className="dialog-body payment-body">
        <div className="payment-amount">
          {payment.kind === 'cash' ? (
            <><span>Change due</span><strong>{money(payment.change)}</strong></>
          ) : (
            <><span>Card payment recorded</span><strong>{money(order.ticket.totals.total)}</strong></>
          )}
        </div>
        <div className="dialog-actions print-actions">
          {order.ticket.details.kind === 'walkIn' && (
            <button type="button" onClick={() => print(order, 'kitchen')} disabled={busy}>Print kitchen ticket</button>
          )}
          <button type="button" onClick={() => print(order, 'receipt')} disabled={busy}>Print receipt</button>
          <button type="button" className="primary" data-autofocus onClick={close} disabled={busy}>Done</button>
        </div>
      </div>
    </Dialog>
  )
}
