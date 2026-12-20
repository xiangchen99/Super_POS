import { useState } from 'react'
import type { Order } from './contracts'
import { STRINGS } from './i18n'
import type { Lang } from './i18n'
import { formatAddress, messageFor, money, openMap } from './register'

const QUICK_DRIVERS = ['Driver 1', 'Driver 2', 'Driver 3', 'Driver 4']

export default function DriverScreen({
  openOrders,
  lang,
  busy,
  onAssign,
  onOpenOrder,
  onClose,
  onNotice
}: {
  openOrders: Order[]
  lang: Lang
  busy: boolean
  onAssign: (orderId: string, driver: string | null) => void
  onOpenOrder: (order: Order) => void
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const p = STRINGS[lang].phase2
  const [filter, setFilter] = useState<'all' | 'unassigned'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [customDriver, setCustomDriver] = useState('')

  const deliveries = openOrders.filter((order) => order.ticket.details.kind === 'delivery')
  const visible = deliveries.filter((order) => {
    if (filter === 'unassigned') return order.ticket.details.kind === 'delivery' && !order.ticket.details.driver
    return true
  })
  const selected = visible.find((order) => order.id === selectedId) ?? visible[0] ?? null

  const summary = new Map<string, { count: number; total: number }>()
  for (const order of deliveries) {
    if (order.ticket.details.kind !== 'delivery' || !order.ticket.details.driver) continue
    const prev = summary.get(order.ticket.details.driver) ?? { count: 0, total: 0 }
    summary.set(order.ticket.details.driver, {
      count: prev.count + 1,
      total: prev.total + order.ticket.totals.total
    })
  }

  function handleMap(order: Order) {
    if (order.ticket.details.kind !== 'delivery') return
    const addr = formatAddress(order.ticket.details.address)
    if (!addr) {
      onNotice(p.noAddressForMap)
      return
    }
    void openMap(addr).catch((reason: unknown) => onNotice(messageFor(reason)))
  }

  return (
    <main className="flex-1 min-h-0 flex flex-col gap-1.5 bg-slate-300 p-2">
      <header className="menu-pos-header">
        <h1>{p.driverTitle}</h1>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className={filter === 'all' ? 'orange-tab-btn h-9 px-3 text-sm' : 'silver-btn h-9 px-3 text-sm'}
            onClick={() => setFilter('all')}
          >
            {p.allDeliveries} ({deliveries.length})
          </button>
          <button
            type="button"
            className={filter === 'unassigned' ? 'orange-tab-btn h-9 px-3 text-sm' : 'silver-btn h-9 px-3 text-sm'}
            onClick={() => setFilter('unassigned')}
          >
            {p.unassigned}
          </button>
          <button type="button" className="red-pos-btn h-9 px-4 text-sm ml-2" disabled={busy} onClick={onClose}>
            {STRINGS[lang].close}
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-[1.5fr_1fr] gap-2">
        <section className="bg-slate-200 border-2 border-gray-500 p-2 overflow-y-auto flex flex-col gap-1.5">
          {visible.length === 0 ? (
            <div className="p-8 text-center font-bold text-gray-600">{p.noDeliveries}</div>
          ) : (
            visible.map((order) => {
              if (order.ticket.details.kind !== 'delivery') return null
              const addr = formatAddress(order.ticket.details.address)
              const isSelected = selected?.id === order.id
              return (
                <button
                  key={order.id}
                  type="button"
                  className={isSelected ? 'order-grid-card unpaid w-full p-2' : 'order-grid-card w-full p-2'}
                  onClick={() => setSelectedId(order.id)}
                >
                  <div className="flex justify-between w-full font-extrabold text-base">
                    <span className="text-red-700">#{order.number}</span>
                    <span>{money(order.ticket.totals.total)}</span>
                  </div>
                  <div className="text-sm font-bold">{order.ticket.details.name || order.ticket.details.phone}</div>
                  {addr && <div className="text-xs text-gray-700">{addr}</div>}
                  <div className="text-xs font-bold text-emerald-800 mt-1">
                    {order.ticket.details.driver ?? p.unassigned}
                  </div>
                </button>
              )
            })
          )}
        </section>

        <aside className="flex flex-col gap-2 min-h-0">
          <div className="bg-slate-200 border-2 border-gray-500 p-2 flex flex-col gap-2">
            <div className="font-extrabold text-sm">
              {selected ? `#${selected.number}` : '—'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_DRIVERS.map((driver) => (
                <button
                  key={driver}
                  type="button"
                  className="teal-btn h-12 text-sm"
                  disabled={busy || !selected}
                  onClick={() => selected && onAssign(selected.id, driver)}
                >
                  {driver}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_92px] gap-1.5">
              <input
                className="h-10 px-2 border-2 border-gray-500 bg-white text-sm"
                placeholder={p.customDriver}
                value={customDriver}
                onChange={(e) => setCustomDriver(e.target.value)}
                maxLength={80}
              />
              <button
                type="button"
                className="green-pay-btn h-10 text-sm"
                disabled={busy || !selected || !customDriver.trim()}
                onClick={() => {
                  if (!selected) return
                  onAssign(selected.id, customDriver.trim())
                  setCustomDriver('')
                }}
              >
                {p.assign}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                className="silver-btn h-11 text-sm"
                disabled={busy || !selected}
                onClick={() => selected && onAssign(selected.id, null)}
              >
                {p.clearDriver}
              </button>
              <button
                type="button"
                className="silver-btn h-11 text-sm"
                disabled={busy || !selected}
                onClick={() => selected && handleMap(selected)}
              >
                {STRINGS[lang].home.map}
              </button>
              <button
                type="button"
                className="orange-tab-btn h-11 text-sm"
                disabled={busy || !selected}
                onClick={() => selected && onOpenOrder(selected)}
              >
                {STRINGS[lang].customer.viewDetail}
              </button>
            </div>
          </div>

          <div className="flex-1 bg-slate-200 border-2 border-gray-500 p-2 overflow-y-auto flex flex-col gap-1">
            <h2 className="text-sm font-extrabold">{p.driverSummary}</h2>
            {Array.from(summary.entries()).map(([driver, stats]) => (
              <div key={driver} className="flex justify-between text-sm font-bold bg-slate-100 border border-gray-400 px-2 py-1">
                <span>
                  {driver} ({stats.count})
                </span>
                <span>{money(stats.total)}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </main>
  )
}
