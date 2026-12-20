import { useEffect, useState } from 'react'
import type { Draft, Order } from './contracts'
import { STRINGS } from './i18n'
import type { Lang } from './i18n'
import { money, orderHistory, toLocalInput } from './register'
import TouchKeyboard from './TouchKeyboard'

type TextField = 'phone' | 'number' | 'city' | 'street' | 'zip' | 'apt' | 'name' | 'note'

interface CustomerScreenProps {
  draft: Draft
  lang: Lang
  busy: boolean
  onSaveDetails: (details: { name: string; phone: string; promisedAt: string | null }) => void
  onOrder: (details: { name: string; phone: string; promisedAt: string | null }) => void
  onViewOrder: (order: Order) => void
  onClose: () => void
  onNotice: (message: string) => void
}

export default function CustomerScreen({
  draft,
  lang,
  busy,
  onSaveDetails,
  onOrder,
  onViewOrder,
  onClose,
  onNotice
}: CustomerScreenProps) {
  const t = STRINGS[lang].customer
  const initialPickup = draft.details.kind === 'phonePickup' ? draft.details : null

  const [values, setValues] = useState<Record<TextField, string>>({
    phone: initialPickup?.phone ?? '',
    number: '',
    city: '',
    street: '',
    zip: '',
    apt: '',
    name: initialPickup?.name ?? '',
    note: ''
  })
  const [promisedAt, setPromisedAt] = useState<string | null>(initialPickup?.promisedAt ?? null)
  const [activeField, setActiveField] = useState<TextField>('phone')
  const [history, setHistory] = useState<Order[]>([])

  useEffect(() => {
    let active = true
    orderHistory(null)
      .then((orders) => {
        if (active) setHistory(orders)
      })
      .catch(() => {
        // Keep keyboard usable even if history query fails.
      })
    return () => {
      active = false
    }
  }, [])

  const phoneDigits = values.phone.replace(/\D/g, '')
  const pickupOrders = history.filter((order) => order.ticket.details.kind === 'phonePickup')
  const matchingOrders =
    phoneDigits.length >= 3
      ? pickupOrders
          .filter((order) => order.ticket.details.kind === 'phonePickup' && order.ticket.details.phone.replace(/\D/g, '').includes(phoneDigits))
          .slice(0, 3)
      : pickupOrders.slice(0, 2)

  const recentCustomers: { name: string; phone: string }[] = []
  const seen = new Set<string>()
  for (const order of pickupOrders) {
    if (order.ticket.details.kind !== 'phonePickup') continue
    const key = order.ticket.details.phone.replace(/\D/g, '')
    if (!key || seen.has(key)) continue
    seen.add(key)
    recentCustomers.push({ name: order.ticket.details.name, phone: order.ticket.details.phone })
    if (recentCustomers.length >= 15) break
  }

  function updateField(field: TextField, next: string) {
    const maxLen = field === 'phone' ? 40 : 80
    setValues((current) => ({ ...current, [field]: next.slice(0, maxLen) }))
  }

  function commitSave() {
    onSaveDetails({ name: values.name, phone: values.phone, promisedAt })
    onNotice(t.savedNotice)
  }

  function commitOrder() {
    onOrder({ name: values.name, phone: values.phone, promisedAt })
  }

  const inputClass = (field: TextField) =>
    activeField === field
      ? 'w-full h-8 px-2 text-base border-2 border-blue-600 bg-blue-100 text-gray-900'
      : 'w-full h-8 px-2 text-base border-2 border-gray-500 bg-white text-gray-900'

  return (
    <main className="flex-1 min-h-0 flex flex-col gap-1 bg-slate-300 p-1">
      <div className="flex-[1.15] min-h-0 grid grid-cols-[1.35fr_1fr_0.9fr] gap-1">
        <section className="bg-slate-200 border border-gray-500 px-2 py-1.5 flex flex-col justify-between gap-1">
          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-tel" className="text-sm font-bold">{t.tel}</label>
            <input
              id="cust-tel"
              className={inputClass('phone')}
              value={values.phone}
              maxLength={40}
              onFocus={() => setActiveField('phone')}
              onChange={(e) => updateField('phone', e.target.value)}
              disabled={busy}
            />
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <span className="text-sm font-bold">{t.orderType}</span>
            <div className="grid grid-cols-3 gap-1">
              <button type="button" className="silver-btn h-9 text-sm" onClick={() => onNotice(STRINGS[lang].notAvailable(t.delivery))}>
                {t.delivery}
              </button>
              <button type="button" className="orange-tab-btn h-9 text-sm">{t.pickUp}</button>
              <button type="button" className="silver-btn h-9 text-sm" onClick={() => onNotice(STRINGS[lang].notAvailable(t.otherAddress))}>
                {t.otherAddress}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-num" className="text-sm font-bold">{t.number}</label>
            <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5 items-center">
              <input id="cust-num" className={inputClass('number')} value={values.number} onFocus={() => setActiveField('number')} onChange={(e) => updateField('number', e.target.value)} />
              <span className="text-xs font-bold">{t.city}</span>
              <input aria-label={t.city} className={inputClass('city')} value={values.city} onFocus={() => setActiveField('city')} onChange={(e) => updateField('city', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-street" className="text-sm font-bold">{t.street}</label>
            <input id="cust-street" className={inputClass('street')} value={values.street} onFocus={() => setActiveField('street')} onChange={(e) => updateField('street', e.target.value)} />
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-zip" className="text-sm font-bold">{t.zipCode}</label>
            <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5 items-center">
              <input id="cust-zip" className={inputClass('zip')} value={values.zip} onFocus={() => setActiveField('zip')} onChange={(e) => updateField('zip', e.target.value)} />
              <span className="text-xs font-bold">{t.apt}</span>
              <input aria-label={t.apt} className={inputClass('apt')} value={values.apt} onFocus={() => setActiveField('apt')} onChange={(e) => updateField('apt', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-name" className="text-sm font-bold">{t.name}</label>
            <input id="cust-name" className={inputClass('name')} value={values.name} maxLength={80} onFocus={() => setActiveField('name')} onChange={(e) => updateField('name', e.target.value)} disabled={busy} />
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-promised" className="text-sm font-bold">{t.promised}</label>
            <input
              id="cust-promised"
              type="datetime-local"
              className="w-full h-8 px-2 text-base border-2 border-gray-500 bg-white text-gray-900"
              value={toLocalInput(promisedAt)}
              onChange={(e) => {
                const date = e.target.value ? new Date(e.target.value) : null
                if (date === null || Number.isFinite(date.getTime())) setPromisedAt(date?.toISOString() ?? null)
              }}
              disabled={busy}
            />
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-note" className="text-sm font-bold">{t.note}</label>
            <div className="grid grid-cols-[1fr_82px] gap-1">
              <input id="cust-note" className={inputClass('note')} value={values.note} onFocus={() => setActiveField('note')} onChange={(e) => updateField('note', e.target.value)} />
              <button type="button" className="silver-btn h-8 text-sm" onClick={() => onNotice(STRINGS[lang].notAvailable(t.map))}>
                {t.map}
              </button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-3 grid-rows-5 gap-1 overflow-hidden" aria-label={t.recentCustomers}>
          {Array.from({ length: 15 }).map((_, idx) => {
            const cust = recentCustomers[idx]
            return cust ? (
              <button
                type="button"
                key={cust.phone}
                className="silver-btn flex flex-col items-center justify-center text-xs p-0.5 overflow-hidden"
                onClick={() => setValues((cur) => ({ ...cur, name: cust.name, phone: cust.phone }))}
              >
                <strong className="truncate max-w-full">{cust.name || cust.phone}</strong>
                <small className="text-[11px] text-gray-700">{cust.phone}</small>
              </button>
            ) : (
              <div key={`cp-${idx}`} className="bg-slate-200 border border-gray-400" aria-hidden="true" />
            )
          })}
        </section>

        <section className="flex flex-col gap-1 min-h-0">
          <div className="flex-1 overflow-y-auto bg-slate-200 border border-gray-500 flex flex-col gap-0.5 p-0.5" aria-label={t.matchingOrders}>
            {matchingOrders.map((order) => (
              <div className="grid grid-cols-[1fr_78px] gap-1 bg-slate-300 border border-gray-400 p-1 text-xs" key={order.id}>
                <div className="flex flex-col">
                  <strong>{t.total}:{money(order.ticket.totals.total)}</strong>
                  <span>{t.orderId}:{order.number}</span>
                  <span>{t.ticketId}:{order.number}</span>
                </div>
                <button type="button" className="silver-btn text-xs p-0.5" onClick={() => onViewOrder(order)}>
                  {t.viewDetail}
                </button>
              </div>
            ))}
          </div>

          <div className="bg-slate-200 border border-gray-500 p-1 flex flex-col gap-0.5">
            <div className="text-center font-extrabold text-sm">{t.creditCard}</div>
            {[0, 1, 2].map((slot) => (
              <div className="grid grid-cols-[1fr_64px] gap-1" key={slot}>
                <span className="bg-slate-100 border border-gray-400 h-7" />
                <button type="button" className="silver-btn h-7 text-xs" onClick={() => onNotice(STRINGS[lang].notAvailable(t.creditCard))}>
                  {t.edit}
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1 h-11">
            <button type="button" className="silver-btn text-sm" disabled={busy} onClick={commitSave}>{t.save}</button>
            <button type="button" className="silver-btn text-sm" disabled={busy} onClick={commitOrder}>{t.order}</button>
            <button type="button" className="red-text-btn text-sm" disabled={busy} onClick={onClose}>{t.close}</button>
          </div>
        </section>
      </div>

      <TouchKeyboard
        value={values[activeField]}
        lang={lang}
        onChange={(next) => updateField(activeField, next)}
        onEnter={commitOrder}
      />
    </main>
  )
}
