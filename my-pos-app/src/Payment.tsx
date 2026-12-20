import { useState } from 'react'
import Dialog from './Dialog'
import type { CheckoutTarget } from './Checkout'
import { CashBillIcon } from './Icons'
import type { Cents, Order } from './contracts'
import { STRINGS } from './i18n'
import type { Lang } from './i18n'
import { money, parseMoney } from './register'

interface DialogProps {
  lang: Lang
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

const PAD_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', '.']

export function PaymentDialog({ target, lang, busy, error, close, takeCash, beginCard, cardUnavailable }: PaymentProps) {
  const t = STRINGS[lang].payment
  const [received, setReceived] = useState('')
  const cents = parseMoney(received)
  const change = cents !== null && cents >= target.total ? cents - target.total : null

  function tapKey(key: string) {
    setReceived((cur) => {
      if (key === '.' && cur.includes('.')) return cur
      const next = cur + key
      if (/^\d*(?:\.\d{0,2})?$/.test(next)) return next
      return cur
    })
  }

  return (
    <Dialog
      title={target.number ? t.paymentFor(target.number) : t.takePayment}
      onClose={close}
      busy={busy}
      error={error}
      className="payment-dialog"
    >
      <div className="pos-payment-layout">
        <div className="pos-payment-left">
          <div className="pay-display-box">
            <span>{t.amountDue}</span>
            <strong>{money(target.total)}</strong>
          </div>
          <label className="pay-input-label">
            <span>{t.cashReceived}</span>
            <input
              data-autofocus
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={received}
              onChange={(event) => setReceived(event.target.value)}
              disabled={busy}
            />
          </label>
          <div className="pay-quick-bills">
            <button
              type="button"
              className="silver-btn bill-btn"
              onClick={() => setReceived((target.total / 100).toFixed(2))}
              disabled={busy}
            >
              {t.exactCash}
            </button>
            {[1000, 2000, 5000, 10000].map((bill) => (
              <button
                type="button"
                className="silver-btn bill-btn"
                key={bill}
                onClick={() => setReceived((bill / 100).toFixed(2))}
                disabled={busy}
              >
                {money(bill)}
              </button>
            ))}
          </div>
          <div className="pay-display-box change-box">
            <span>{t.changeDue}</span>
            <strong>{change === null ? '—' : money(change)}</strong>
          </div>
          <button
            type="button"
            className="green-pay-btn pay-submit-btn"
            disabled={change === null || busy}
            onClick={() => {
              if (cents !== null && change !== null) takeCash(cents)
            }}
          >
            <CashBillIcon />
            <span>{t.recordCash}</span>
          </button>
          <button
            type="button"
            className="teal-btn pay-card-btn"
            onClick={beginCard}
            disabled={busy || cardUnavailable}
          >
            {t.startCard}
          </button>
          {cardUnavailable && <p className="pay-warn">{t.cardUnavailable}</p>}
        </div>

        <div className="pos-payment-right">
          <div className="pay-numpad">
            {PAD_KEYS.map((key) => (
              <button type="button" key={key} className="silver-btn pay-key" disabled={busy} onClick={() => tapKey(key)}>
                {key}
              </button>
            ))}
          </div>
          <div className="pay-pad-actions">
            <button type="button" className="silver-btn pay-ctrl" disabled={busy} onClick={() => setReceived((cur) => cur.slice(0, -1))}>
              {t.backspace}
            </button>
            <button type="button" className="silver-btn pay-ctrl" disabled={busy} onClick={() => setReceived('')}>
              {t.clear}
            </button>
            <button type="button" className="red-pos-btn pay-ctrl" disabled={busy} onClick={close}>
              {t.close}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

interface CardProps extends DialogProps {
  order: Order
  recovery: boolean
  resolve: (approved: boolean) => void
}

export function CardDialog({ order, recovery, lang, busy, error, close, resolve }: CardProps) {
  const t = STRINGS[lang].payment
  return (
    <Dialog
      title={recovery ? t.cardRecoveryTitle(order.number) : t.cardTitle(order.number)}
      onClose={close}
      busy={busy}
      error={error}
      className="card-dialog"
    >
      <div className="pos-dialog-body">
        <div className="pay-display-box">
          <span>{t.cardTotal}</span>
          <strong>{money(order.ticket.totals.total)}</strong>
        </div>
        <p className="card-prompt">{recovery ? t.cardRecoveryPrompt : t.cardPrompt}</p>
        <div className="pos-dialog-actions">
          <button type="button" className="red-pos-btn dlg-btn" onClick={() => resolve(false)} disabled={busy}>
            {t.noCharge}
          </button>
          <button type="button" className="green-pay-btn dlg-btn" onClick={() => resolve(true)} disabled={busy}>
            {t.recordApproval}
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export type DocumentKind = 'kitchen' | 'receipt'

export function SaleDialog({
  order,
  lang,
  busy,
  error,
  close,
  print
}: DialogProps & {
  order: Order
  print: (order: Order, kind: DocumentKind) => void
}) {
  const t = STRINGS[lang].payment
  if (order.status.kind !== 'paid') return null
  const { payment } = order.status

  return (
    <Dialog title={t.paidTitle(order.number)} onClose={close} busy={busy} error={error} className="sale-dialog">
      <div className="pos-dialog-body">
        <div className="pay-display-box change-box">
          {payment.kind === 'cash' ? (
            <>
              <span>{t.changeDue}</span>
              <strong>{money(payment.change)}</strong>
            </>
          ) : (
            <>
              <span>{t.cardRecorded}</span>
              <strong>{money(order.ticket.totals.total)}</strong>
            </>
          )}
        </div>
        <div className="pos-dialog-actions">
          {order.ticket.details.kind === 'walkIn' && (
            <button type="button" className="silver-btn dlg-btn" onClick={() => print(order, 'kitchen')} disabled={busy}>
              {t.printKitchen}
            </button>
          )}
          <button type="button" className="silver-btn dlg-btn" onClick={() => print(order, 'receipt')} disabled={busy}>
            {t.printReceipt}
          </button>
          <button type="button" className="green-pay-btn dlg-btn" data-autofocus onClick={close} disabled={busy}>
            {t.done}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
