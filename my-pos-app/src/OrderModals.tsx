import { useState } from 'react'
import Dialog from './Dialog'
import type { Cents, Discount, Line } from './contracts'
import { STRINGS, localizedName } from './i18n'
import type { Lang } from './i18n'
import { money, parseMoney } from './register'

const PAD_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', '.']

function appendAmount(current: string, key: string): string {
  if (key === '.' && current.includes('.')) return current
  const next = current + key
  return /^\d*(?:\.\d{0,2})?$/.test(next) ? next : current
}

function MiniNumpad({
  disabled,
  onTap,
  onBackspace,
  onClear
}: {
  disabled: boolean
  onTap: (key: string) => void
  onBackspace: () => void
  onClear: () => void
}) {
  return (
    <div className="mini-pad-wrap">
      <div className="pay-numpad">
        {PAD_KEYS.map((key) => (
          <button type="button" key={key} className="silver-btn mini-pad-key" disabled={disabled} onClick={() => onTap(key)}>
            {key}
          </button>
        ))}
      </div>
      <div className="mini-pad-ctrl">
        <button type="button" className="silver-btn mini-ctrl-btn" disabled={disabled} onClick={onBackspace}>
          ⌫
        </button>
        <button type="button" className="silver-btn mini-ctrl-btn" disabled={disabled} onClick={onClear}>
          C
        </button>
      </div>
    </div>
  )
}

export function ModifyPriceDialog({
  line,
  lang,
  busy,
  error,
  close,
  apply
}: {
  line: Line
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  apply: (price: Cents) => void
}) {
  const p = STRINGS[lang].phase1
  const [value, setValue] = useState((line.unitPrice / 100).toFixed(2))
  const [localError, setLocalError] = useState<string | null>(null)

  function submit() {
    const cents = parseMoney(value)
    if (cents === null || cents > 1_000_000) {
      setLocalError(p.enterValidPrice)
      return
    }
    apply(cents)
  }

  return (
    <Dialog title={`${p.modifyPriceTitle} · ${localizedName(line, lang)}`} onClose={close} busy={busy} error={error ?? localError}>
      <div className="pos-modal-grid">
        <div className="pos-modal-fields">
          <label className="pay-input-label">
            <span>{p.newPrice}</span>
            <input data-autofocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} disabled={busy} />
          </label>
          <button type="button" className="silver-btn dlg-btn" disabled={busy} onClick={() => apply(0)}>
            {p.freeBtn}
          </button>
          <div className="pos-dialog-actions">
            <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
              {STRINGS[lang].close}
            </button>
            <button type="button" className="green-pay-btn dlg-btn" disabled={busy} onClick={submit}>
              {p.apply}
            </button>
          </div>
        </div>
        <MiniNumpad
          disabled={busy}
          onTap={(k) => setValue((v) => appendAmount(v, k))}
          onBackspace={() => setValue((v) => v.slice(0, -1))}
          onClear={() => setValue('')}
        />
      </div>
    </Dialog>
  )
}

export function SpecialDishDialog({
  lang,
  busy,
  error,
  close,
  add
}: {
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  add: (name: string, nameZh: string | undefined, price: Cents, taxable: boolean) => void
}) {
  const p = STRINGS[lang].phase1
  const [name, setName] = useState('')
  const [nameZh, setNameZh] = useState('')
  const [price, setPrice] = useState('')
  const [taxable, setTaxable] = useState(true)
  const [localError, setLocalError] = useState<string | null>(null)

  function submit() {
    const trimmed = name.trim()
    const cents = parseMoney(price)
    if (!trimmed) {
      setLocalError(p.enterName)
      return
    }
    if (cents === null || cents > 1_000_000) {
      setLocalError(p.enterValidPrice)
      return
    }
    add(trimmed, nameZh.trim() || undefined, cents, taxable)
  }

  return (
    <Dialog title={p.specialDishTitle} onClose={close} busy={busy} error={error ?? localError}>
      <div className="pos-modal-grid">
        <div className="pos-modal-fields">
          <label className="pay-input-label">
            <span>{p.itemNameEn}</span>
            <input data-autofocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} disabled={busy} />
          </label>
          <label className="pay-input-label">
            <span>{p.itemNameZh}</span>
            <input maxLength={80} value={nameZh} onChange={(e) => setNameZh(e.target.value)} disabled={busy} />
          </label>
          <label className="pay-input-label">
            <span>{p.unitPrice}</span>
            <input inputMode="decimal" placeholder="0.00" value={price} onChange={(e) => setPrice(e.target.value)} disabled={busy} />
          </label>
          <label className="menu-check-line">
            <input type="checkbox" checked={taxable} onChange={(e) => setTaxable(e.target.checked)} disabled={busy} />
            {p.taxable}
          </label>
          <div className="pos-dialog-actions">
            <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
              {STRINGS[lang].close}
            </button>
            <button type="button" className="green-pay-btn dlg-btn" disabled={busy} onClick={submit}>
              {p.apply}
            </button>
          </div>
        </div>
        <MiniNumpad
          disabled={busy}
          onTap={(k) => setPrice((v) => appendAmount(v, k))}
          onBackspace={() => setPrice((v) => v.slice(0, -1))}
          onClear={() => setPrice('')}
        />
      </div>
    </Dialog>
  )
}

export function SpecialCondimentDialog({
  line,
  lang,
  busy,
  error,
  close,
  add
}: {
  line: Line
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  add: (name: string, price: Cents) => void
}) {
  const p = STRINGS[lang].phase1
  const [note, setNote] = useState('')
  const [price, setPrice] = useState('0.00')
  const [localError, setLocalError] = useState<string | null>(null)

  function submit() {
    const trimmed = note.trim()
    const cents = parseMoney(price || '0')
    if (!trimmed) {
      setLocalError(p.enterName)
      return
    }
    if (cents === null || cents > 1_000_000) {
      setLocalError(p.enterValidPrice)
      return
    }
    add(trimmed, cents)
  }

  return (
    <Dialog title={`${p.specialCondimentTitle} · ${localizedName(line, lang)}`} onClose={close} busy={busy} error={error ?? localError}>
      <div className="pos-modal-grid">
        <div className="pos-modal-fields">
          <label className="pay-input-label">
            <span>{p.condimentNote}</span>
            <input data-autofocus maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
          </label>
          <label className="pay-input-label">
            <span>{p.upchargePrice}</span>
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} disabled={busy} />
          </label>
          <div className="pos-dialog-actions">
            <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
              {STRINGS[lang].close}
            </button>
            <button type="button" className="green-pay-btn dlg-btn" disabled={busy} onClick={submit}>
              {p.apply}
            </button>
          </div>
        </div>
        <MiniNumpad
          disabled={busy}
          onTap={(k) => setPrice((v) => appendAmount(v, k))}
          onBackspace={() => setPrice((v) => v.slice(0, -1))}
          onClear={() => setPrice('')}
        />
      </div>
    </Dialog>
  )
}

export function DiscountDialog({
  current,
  lang,
  busy,
  error,
  close,
  apply
}: {
  current: Discount | null | undefined
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  apply: (discount: Discount | null) => void
}) {
  const p = STRINGS[lang].phase1
  const [mode, setMode] = useState<'percent' | 'fixed'>(current?.kind === 'fixed' ? 'fixed' : 'percent')
  const [value, setValue] = useState(() => {
    if (!current) return ''
    if (current.kind === 'percent') return String(current.basisPoints / 100)
    return (current.amount / 100).toFixed(2)
  })
  const [localError, setLocalError] = useState<string | null>(null)

  function submit() {
    if (mode === 'percent') {
      const pct = Number(value)
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        setLocalError(p.enterValidPrice)
        return
      }
      apply(pct === 0 ? null : { kind: 'percent', basisPoints: Math.round(pct * 100) })
    } else {
      const cents = parseMoney(value || '0')
      if (cents === null || cents > 1_000_000) {
        setLocalError(p.enterValidPrice)
        return
      }
      apply(cents === 0 ? null : { kind: 'fixed', amount: cents })
    }
  }

  return (
    <Dialog title={p.discountTitle} onClose={close} busy={busy} error={error ?? localError}>
      <div className="pos-modal-grid">
        <div className="pos-modal-fields">
          <div className="pay-pad-actions">
            <button
              type="button"
              className={mode === 'percent' ? 'orange-tab-btn bill-btn' : 'silver-btn bill-btn'}
              onClick={() => { setMode('percent'); setValue('') }}
            >
              {p.percentMode}
            </button>
            <button
              type="button"
              className={mode === 'fixed' ? 'orange-tab-btn bill-btn' : 'silver-btn bill-btn'}
              onClick={() => { setMode('fixed'); setValue('') }}
            >
              {p.amountMode}
            </button>
            <button type="button" className="silver-btn bill-btn" onClick={() => apply(null)} disabled={busy}>
              {p.clearDiscount}
            </button>
          </div>
          <label className="pay-input-label">
            <span>{mode === 'percent' ? p.percentMode : p.amountMode}</span>
            <input data-autofocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} disabled={busy} />
          </label>
          <div className="pay-quick-bills">
            {[5, 10, 15, 20, 25, 50].map((pct) => (
              <button
                type="button"
                key={pct}
                className="silver-btn bill-btn"
                disabled={busy}
                onClick={() => apply({ kind: 'percent', basisPoints: pct * 100 })}
              >
                {pct}% OFF
              </button>
            ))}
          </div>
          <div className="pos-dialog-actions">
            <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
              {STRINGS[lang].close}
            </button>
            <button type="button" className="green-pay-btn dlg-btn" disabled={busy} onClick={submit}>
              {p.apply}
            </button>
          </div>
        </div>
        <MiniNumpad
          disabled={busy}
          onTap={(k) => setValue((v) => appendAmount(v, k))}
          onBackspace={() => setValue((v) => v.slice(0, -1))}
          onClear={() => setValue('')}
        />
      </div>
    </Dialog>
  )
}

export function TipDialog({
  subtotal,
  currentTip,
  lang,
  busy,
  error,
  close,
  apply
}: {
  subtotal: Cents
  currentTip: Cents
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  apply: (tip: Cents) => void
}) {
  const p = STRINGS[lang].phase1
  const [value, setValue] = useState(currentTip > 0 ? (currentTip / 100).toFixed(2) : '')
  const [localError, setLocalError] = useState<string | null>(null)

  function submit() {
    const cents = parseMoney(value || '0')
    if (cents === null || cents > 1_000_000) {
      setLocalError(p.enterValidPrice)
      return
    }
    apply(cents)
  }

  return (
    <Dialog title={p.tipTitle} onClose={close} busy={busy} error={error ?? localError}>
      <div className="pos-modal-grid">
        <div className="pos-modal-fields">
          <label className="pay-input-label">
            <span>{p.tipLabel} ($)</span>
            <input data-autofocus inputMode="decimal" placeholder="0.00" value={value} onChange={(e) => setValue(e.target.value)} disabled={busy} />
          </label>
          <div className="pay-quick-bills">
            {[10, 15, 18, 20].map((pct) => {
              const cents = Math.round((subtotal * pct) / 100)
              return (
                <button type="button" key={pct} className="silver-btn bill-btn" disabled={busy} onClick={() => apply(cents)}>
                  {pct}% ({money(cents)})
                </button>
              )
            })}
            <button type="button" className="silver-btn bill-btn" disabled={busy} onClick={() => apply(0)}>
              {p.clearTip}
            </button>
          </div>
          <div className="pos-dialog-actions">
            <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
              {STRINGS[lang].close}
            </button>
            <button type="button" className="green-pay-btn dlg-btn" disabled={busy} onClick={submit}>
              {p.apply}
            </button>
          </div>
        </div>
        <MiniNumpad
          disabled={busy}
          onTap={(k) => setValue((v) => appendAmount(v, k))}
          onBackspace={() => setValue((v) => v.slice(0, -1))}
          onClear={() => setValue('')}
        />
      </div>
    </Dialog>
  )
}

export function DeliveryFeeDialog({
  currentFee,
  lang,
  busy,
  error,
  close,
  apply
}: {
  currentFee: Cents
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  apply: (fee: Cents) => void
}) {
  const p = STRINGS[lang].phase1
  const p2 = STRINGS[lang].phase2
  const [value, setValue] = useState((currentFee / 100).toFixed(2))
  const [localError, setLocalError] = useState<string | null>(null)

  function submit() {
    const cents = parseMoney(value || '0')
    if (cents === null || cents > 1_000_000) {
      setLocalError(p.enterValidPrice)
      return
    }
    apply(cents)
  }

  return (
    <Dialog title={p2.deliveryFeeTitle} onClose={close} busy={busy} error={error ?? localError}>
      <div className="pos-modal-grid">
        <div className="pos-modal-fields">
          <label className="pay-input-label">
            <span>{p2.deliveryFeeTitle} ($)</span>
            <input data-autofocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} disabled={busy} />
          </label>
          <div className="pay-quick-bills">
            {[0, 200, 300, 350, 400, 500].map((fee) => (
              <button type="button" key={fee} className="silver-btn bill-btn" disabled={busy} onClick={() => apply(fee)}>
                {money(fee)}
              </button>
            ))}
          </div>
          <div className="pos-dialog-actions">
            <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
              {STRINGS[lang].close}
            </button>
            <button type="button" className="green-pay-btn dlg-btn" disabled={busy} onClick={submit}>
              {p.apply}
            </button>
          </div>
        </div>
        <MiniNumpad
          disabled={busy}
          onTap={(k) => setValue((v) => appendAmount(v, k))}
          onBackspace={() => setValue((v) => v.slice(0, -1))}
          onClear={() => setValue('')}
        />
      </div>
    </Dialog>
  )
}

export function GuestsDialog({
  currentGuests,
  lang,
  busy,
  error,
  close,
  apply
}: {
  currentGuests: number
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  apply: (guests: number) => void
}) {
  const p = STRINGS[lang].phase1
  const p2 = STRINGS[lang].phase2
  const [value, setValue] = useState(String(currentGuests))

  function submit() {
    const num = Math.max(1, Math.min(99, Number.parseInt(value, 10) || 1))
    apply(num)
  }

  return (
    <Dialog title={p2.guestsTitle} onClose={close} busy={busy} error={error}>
      <div className="pos-modal-grid">
        <div className="pos-modal-fields">
          <label className="pay-input-label">
            <span>{p2.selectGuests}</span>
            <input data-autofocus inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} disabled={busy} />
          </label>
          <div className="pay-quick-bills">
            {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((g) => (
              <button type="button" key={g} className="silver-btn bill-btn" disabled={busy} onClick={() => apply(g)}>
                {g}
              </button>
            ))}
          </div>
          <div className="pos-dialog-actions">
            <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
              {STRINGS[lang].close}
            </button>
            <button type="button" className="green-pay-btn dlg-btn" disabled={busy} onClick={submit}>
              {p.apply}
            </button>
          </div>
        </div>
        <MiniNumpad
          disabled={busy}
          onTap={(k) => {
            if (/^\d+$/.test(k)) setValue((v) => (v + k).slice(0, 2))
          }}
          onBackspace={() => setValue((v) => v.slice(0, -1))}
          onClear={() => setValue('')}
        />
      </div>
    </Dialog>
  )
}
