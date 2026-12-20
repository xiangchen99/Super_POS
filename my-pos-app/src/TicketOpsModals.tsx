import { useState } from 'react'
import Dialog from './Dialog'
import type { Order } from './contracts'
import { STRINGS, localizedName } from './i18n'
import type { Lang } from './i18n'
import { lineAmount, money } from './register'

export function CombineTicketsDialog({
  activeOrder,
  openOrders,
  lang,
  busy,
  error,
  close,
  combine
}: {
  activeOrder: Order
  openOrders: Order[]
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  combine: (sourceId: string) => void
}) {
  const p = STRINGS[lang].phase3
  const candidates = openOrders.filter((o) => o.id !== activeOrder.id && o.status.kind === 'unpaid')

  return (
    <Dialog title={p.combineTitle(activeOrder.number)} onClose={close} busy={busy} error={error}>
      <div className="pos-dialog-body">
        <p className="m-0 text-sm font-bold">{p.combineHint}</p>
        {candidates.length === 0 ? (
          <p className="text-sm text-gray-600 font-bold">{p.noOtherOpenOrders}</p>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 max-h-80 overflow-y-auto">
            {candidates.map((order) => (
              <button
                key={order.id}
                type="button"
                className="silver-btn p-2.5 flex flex-col items-start text-sm"
                disabled={busy}
                onClick={() => combine(order.id)}
              >
                <strong className="text-red-700 text-base">#{order.number}</strong>
                <span>{money(order.ticket.totals.total)}</span>
              </button>
            ))}
          </div>
        )}
        <div className="pos-dialog-actions">
          <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
            {STRINGS[lang].close}
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export function TransferLinesDialog({
  mode,
  activeOrder,
  openOrders,
  lang,
  busy,
  error,
  close,
  submit
}: {
  mode: 'split' | 'transfer'
  activeOrder: Order
  openOrders: Order[]
  lang: Lang
  busy: boolean
  error: string | null
  close: () => void
  submit: (lineIds: string[], targetId: string | null) => void
}) {
  const p = STRINGS[lang].phase3
  const [selectedLines, setSelectedLines] = useState<string[]>([])
  const [targetId, setTargetId] = useState<string | null>(null)
  const targets = openOrders.filter((o) => o.id !== activeOrder.id && o.status.kind === 'unpaid')

  function toggleLine(lineId: string) {
    setSelectedLines((cur) => (cur.includes(lineId) ? cur.filter((id) => id !== lineId) : [...cur, lineId]))
  }

  const canSubmit = selectedLines.length > 0 && (mode === 'split' || targetId !== null)

  return (
    <Dialog
      title={mode === 'split' ? p.splitTitle(activeOrder.number) : p.transferTitle(activeOrder.number)}
      onClose={close}
      busy={busy}
      error={error}
    >
      <div className="pos-dialog-body">
        <div className="text-sm font-bold">{p.selectItems}</div>
        <div className="flex flex-col gap-1 max-h-56 overflow-y-auto">
          {activeOrder.ticket.lines.map((line) => {
            const checked = selectedLines.includes(line.id)
            return (
              <button
                key={line.id}
                type="button"
                className={checked ? 'orange-tab-btn p-2 flex justify-between text-sm' : 'silver-btn p-2 flex justify-between text-sm'}
                onClick={() => toggleLine(line.id)}
              >
                <span>
                  {line.quantity} × {localizedName(line, lang)}
                </span>
                <span>{money(lineAmount(line))}</span>
              </button>
            )
          })}
        </div>

        {mode === 'transfer' && (
          <>
            <div className="text-sm font-bold">{p.selectTarget}</div>
            {targets.length === 0 ? (
              <p className="text-sm text-gray-600 font-bold">{p.noOtherOpenOrders}</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto">
                {targets.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    className={targetId === order.id ? 'orange-tab-btn p-2 text-sm' : 'silver-btn p-2 text-sm'}
                    onClick={() => setTargetId(order.id)}
                  >
                    #{order.number} · {money(order.ticket.totals.total)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        <div className="pos-dialog-actions">
          <button type="button" className="red-pos-btn dlg-btn" disabled={busy} onClick={close}>
            {STRINGS[lang].close}
          </button>
          <button
            type="button"
            className="green-pay-btn dlg-btn"
            disabled={busy || !canSubmit}
            onClick={() => submit(selectedLines, mode === 'split' ? null : targetId)}
          >
            {mode === 'split' ? p.splitAction : p.transferAction}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
