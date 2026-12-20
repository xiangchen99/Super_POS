import { useEffect, useState } from 'react'
import type { Cents, CustomerAddress, CustomerRecord, Order, OrderDetails } from './contracts'
import { STRINGS } from './i18n'
import type { Lang } from './i18n'
import { formatAddress, lookupCustomers, messageFor, money, openMap, orderHistory, parseMoney, toLocalInput } from './register'
import TouchKeyboard from './TouchKeyboard'

type TextField = 'phone' | 'number' | 'city' | 'street' | 'zip' | 'apt' | 'name' | 'note' | 'fee'

export interface CustomerSubmission {
  kind: 'phonePickup' | 'delivery'
  name: string
  phone: string
  address: CustomerAddress
  note: string
  deliveryFee: Cents
  promisedAt: string | null
}

interface CustomerScreenProps {
  details: OrderDetails
  lang: Lang
  busy: boolean
  onSaveDetails: (submission: CustomerSubmission) => void
  onOrder: (submission: CustomerSubmission) => void
  onViewOrder: (order: Order) => void
  onClose: () => void
  onNotice: (message: string) => void
}

export default function CustomerScreen({
  details,
  lang,
  busy,
  onSaveDetails,
  onOrder,
  onViewOrder,
  onClose,
  onNotice
}: CustomerScreenProps) {
  const t = STRINGS[lang].customer
  const p2 = STRINGS[lang].phase2
  const isInitDelivery = details.kind === 'delivery'
  const initPhone = details.kind === 'phonePickup' || details.kind === 'delivery' ? details.phone : ''
  const initName = details.kind === 'phonePickup' || details.kind === 'delivery' ? details.name : ''
  const initNote = details.kind === 'phonePickup' || details.kind === 'delivery' ? (details.note ?? '') : ''
  const initPromised = details.kind === 'phonePickup' || details.kind === 'delivery' ? details.promisedAt : null
  const initAddr = details.kind === 'delivery' ? details.address : { number: '', street: '', apt: '', city: '', zip: '' }
  const initFee = details.kind === 'delivery' ? (details.deliveryFee / 100).toFixed(2) : '0.00'

  const [mode, setMode] = useState<'phonePickup' | 'delivery'>(isInitDelivery ? 'delivery' : 'phonePickup')
  const [values, setValues] = useState<Record<TextField, string>>({
    phone: initPhone,
    number: initAddr.number,
    city: initAddr.city,
    street: initAddr.street,
    zip: initAddr.zip,
    apt: initAddr.apt,
    name: initName,
    note: initNote,
    fee: initFee
  })
  const [promisedAt, setPromisedAt] = useState<string | null>(initPromised)
  const [activeField, setActiveField] = useState<TextField>('phone')
  const [history, setHistory] = useState<Order[]>([])
  const [customers, setCustomers] = useState<CustomerRecord[]>([])
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([])
  const [addressIdx, setAddressIdx] = useState(0)

  useEffect(() => {
    let active = true
    orderHistory(null)
      .then((orders) => {
        if (active) setHistory(orders)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    lookupCustomers(values.phone)
      .then((list) => {
        if (active) setCustomers(list)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [values.phone])

  const phoneDigits = values.phone.replace(/\D/g, '')
  const phoneOrders = history.filter((order) => order.ticket.details.kind === 'phonePickup' || order.ticket.details.kind === 'delivery')
  const matchingOrders =
    phoneDigits.length >= 3
      ? phoneOrders
          .filter((order) => {
            const d = order.ticket.details
            return (d.kind === 'phonePickup' || d.kind === 'delivery') && d.phone.replace(/\D/g, '').includes(phoneDigits)
          })
          .slice(0, 3)
      : phoneOrders.slice(0, 2)

  function sanitizeFee(prev: string, next: string): string {
    if (next === '') return ''
    if (prev === '0.00' && next.startsWith('0.00') && next.length > 4) {
      next = next.slice(4)
    } else if (prev === '0.00' && next.endsWith('0.00') && next.length > 4) {
      next = next.slice(0, -4)
    }
    let cleaned = next.replace(/[^\d.]/g, '')
    const dot = cleaned.indexOf('.')
    if (dot !== -1) {
      cleaned = cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2)
    }
    return cleaned.slice(0, 8)
  }

  function updateField(field: TextField, next: string) {
    if (field === 'fee') {
      setValues((current) => ({ ...current, fee: sanitizeFee(current.fee, next) }))
      return
    }
    const maxLen = field === 'phone' ? 40 : field === 'note' ? 200 : 80
    setValues((current) => ({ ...current, [field]: next.slice(0, maxLen) }))
  }

  function applyCustomer(cust: CustomerRecord) {
    const firstAddr = cust.addresses[0]
    setSavedAddresses(cust.addresses)
    setAddressIdx(0)
    setValues((cur) => ({
      ...cur,
      phone: cust.phone,
      name: cust.name || cur.name,
      note: cust.note || cur.note,
      number: firstAddr?.number ?? cur.number,
      street: firstAddr?.street ?? cur.street,
      apt: firstAddr?.apt ?? cur.apt,
      city: firstAddr?.city ?? cur.city,
      zip: firstAddr?.zip ?? cur.zip
    }))
  }

  function cycleAddress() {
    if (savedAddresses.length < 2) {
      onNotice(p2.noOtherAddress)
      return
    }
    const nextIdx = (addressIdx + 1) % savedAddresses.length
    const addr = savedAddresses[nextIdx]
    setAddressIdx(nextIdx)
    setValues((cur) => ({
      ...cur,
      number: addr.number,
      street: addr.street,
      apt: addr.apt,
      city: addr.city,
      zip: addr.zip
    }))
    onNotice(p2.addressSwitched(nextIdx + 1, savedAddresses.length))
  }

  function buildSubmission(): CustomerSubmission {
    const feeCents = parseMoney(values.fee || '0') ?? 0
    return {
      kind: mode,
      name: values.name,
      phone: values.phone,
      address: {
        number: values.number,
        street: values.street,
        apt: values.apt,
        city: values.city,
        zip: values.zip
      },
      note: values.note,
      deliveryFee: mode === 'delivery' ? feeCents : 0,
      promisedAt
    }
  }

  function handleMap() {
    const addr = formatAddress({
      number: values.number,
      street: values.street,
      apt: values.apt,
      city: values.city,
      zip: values.zip
    })
    if (!addr) {
      onNotice(p2.noAddressForMap)
      return
    }
    void openMap(addr).catch((reason: unknown) => onNotice(messageFor(reason)))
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
              <button
                type="button"
                className={mode === 'delivery' ? 'orange-tab-btn h-9 text-sm' : 'silver-btn h-9 text-sm'}
                onClick={() => setMode('delivery')}
              >
                {t.delivery}
              </button>
              <button
                type="button"
                className={mode === 'phonePickup' ? 'orange-tab-btn h-9 text-sm' : 'silver-btn h-9 text-sm'}
                onClick={() => setMode('phonePickup')}
              >
                {t.pickUp}
              </button>
              <button type="button" className="silver-btn h-9 text-sm" onClick={cycleAddress}>
                {t.otherAddress}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-num" className="text-sm font-bold">{t.number}</label>
            <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5 items-center">
              <input id="cust-num" className={inputClass('number')} value={values.number} onFocus={() => setActiveField('number')} onChange={(e) => updateField('number', e.target.value)} />
              <label htmlFor="cust-city" className="text-xs font-bold">{t.city}</label>
              <input id="cust-city" aria-label={t.city} className={inputClass('city')} value={values.city} onFocus={() => setActiveField('city')} onChange={(e) => updateField('city', e.target.value)} />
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
              <label htmlFor="cust-apt" className="text-xs font-bold">{t.apt}</label>
              <input id="cust-apt" aria-label={t.apt} className={inputClass('apt')} value={values.apt} onFocus={() => setActiveField('apt')} onChange={(e) => updateField('apt', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-[92px_1fr] items-center gap-1.5">
            <label htmlFor="cust-name" className="text-sm font-bold">{t.name}</label>
            <div className="grid grid-cols-[1fr_auto_84px] gap-1.5 items-center">
              <input id="cust-name" className={inputClass('name')} value={values.name} maxLength={80} onFocus={() => setActiveField('name')} onChange={(e) => updateField('name', e.target.value)} disabled={busy} />
              <label htmlFor="cust-fee" className="text-xs font-bold whitespace-nowrap">{t.deliveryFee}</label>
              <input
                id="cust-fee"
                aria-label={t.deliveryFee}
                inputMode="decimal"
                className={inputClass('fee')}
                value={values.fee}
                onFocus={(e) => {
                  setActiveField('fee')
                  e.currentTarget.select()
                }}
                onChange={(e) => updateField('fee', e.target.value)}
                disabled={busy || mode !== 'delivery'}
              />
            </div>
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
              <button type="button" className="silver-btn h-8 text-sm" onClick={handleMap}>
                {t.map}
              </button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-3 grid-rows-5 gap-1 overflow-hidden" aria-label={t.recentCustomers}>
          {Array.from({ length: 15 }).map((_, idx) => {
            const cust = customers[idx]
            return cust ? (
              <button
                type="button"
                key={cust.phoneDigits}
                className="silver-btn flex flex-col items-center justify-center text-xs p-0.5 overflow-hidden"
                onClick={() => applyCustomer(cust)}
              >
                <strong className="truncate max-w-full">{cust.name || cust.phone}</strong>
                <small className="text-[11px] text-gray-700 truncate max-w-full">{cust.phone}</small>
                {cust.addresses[0]?.street && (
                  <small className="text-[10px] text-gray-600 truncate max-w-full">
                    {cust.addresses[0].number} {cust.addresses[0].street}
                  </small>
                )}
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
                <button type="button" className="silver-btn h-7 text-xs" disabled>
                  {t.edit}
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1 h-11">
            <button type="button" className="silver-btn text-sm" disabled={busy} onClick={() => onSaveDetails(buildSubmission())}>{t.save}</button>
            <button type="button" className="silver-btn text-sm" disabled={busy} onClick={() => onOrder(buildSubmission())}>{t.order}</button>
            <button type="button" className="red-text-btn text-sm" disabled={busy} onClick={onClose}>{t.close}</button>
          </div>
        </section>
      </div>

      <TouchKeyboard
        value={values[activeField]}
        lang={lang}
        onChange={(next) => updateField(activeField, next)}
        onEnter={() => onOrder(buildSubmission())}
      />
    </main>
  )
}
