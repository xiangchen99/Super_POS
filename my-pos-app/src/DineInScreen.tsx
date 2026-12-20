import { useState } from 'react'
import type { Order } from './contracts'
import { STRINGS } from './i18n'
import type { Lang } from './i18n'
import { money } from './register'

const TABLES = Array.from({ length: 20 }, (_, i) => `T${i + 1}`)
const GUEST_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10]

export default function DineInScreen({
  openOrders,
  lang,
  busy,
  onSelectOccupied,
  onOpenVacant,
  onClose
}: {
  openOrders: Order[]
  lang: Lang
  busy: boolean
  onSelectOccupied: (order: Order) => void
  onOpenVacant: (table: string, guests: number) => void
  onClose: () => void
}) {
  const p = STRINGS[lang].phase2
  const [guests, setGuests] = useState(2)

  const tableOrders = new Map<string, Order>()
  for (const order of openOrders) {
    if (order.ticket.details.kind === 'dineIn') {
      tableOrders.set(order.ticket.details.table, order)
    }
  }

  return (
    <main className="flex-1 min-h-0 flex flex-col gap-1.5 bg-slate-300 p-2">
      <header className="menu-pos-header">
        <h1>{p.dineInTitle}</h1>
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-bold">{p.selectGuests}</span>
          {GUEST_OPTIONS.map((count) => (
            <button
              key={count}
              type="button"
              className={guests === count ? 'orange-tab-btn h-9 w-10 text-sm' : 'silver-btn h-9 w-10 text-sm'}
              onClick={() => setGuests(count)}
              disabled={busy}
            >
              {count}
            </button>
          ))}
          <button type="button" className="red-pos-btn h-9 px-4 text-sm ml-2" disabled={busy} onClick={onClose}>
            {STRINGS[lang].close}
          </button>
        </div>
      </header>

      <section className="flex-1 min-h-0 grid grid-cols-5 grid-rows-4 gap-2">
        {TABLES.map((table) => {
          const order = tableOrders.get(table)
          if (order && order.ticket.details.kind === 'dineIn') {
            return (
              <button
                key={table}
                type="button"
                className="orange-item-btn gap-1"
                disabled={busy}
                onClick={() => onSelectOccupied(order)}
              >
                <span className="text-xl font-extrabold">{p.tableLabel(table)}</span>
                <span className="text-sm font-bold">
                  #{order.number} · {p.guestsLabel(order.ticket.details.guests)}
                </span>
                <span className="text-base font-extrabold">{money(order.ticket.totals.total)}</span>
              </button>
            )
          }
          return (
            <button
              key={table}
              type="button"
              className="teal-btn flex flex-col items-center justify-center gap-1"
              disabled={busy}
              onClick={() => onOpenVacant(table, guests)}
            >
              <span className="text-xl font-extrabold">{p.tableLabel(table)}</span>
              <span className="text-xs font-bold opacity-85">{p.tableVacant}</span>
            </button>
          )
        })}
      </section>
    </main>
  )
}
