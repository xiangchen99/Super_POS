import { useCallback, useEffect, useState } from 'react'
import type { SalesReport } from './contracts'
import { STRINGS } from './i18n'
import type { Lang } from './i18n'
import { localDateRange, messageFor, money, offsetLocalDate, salesReport, todayLocalDate } from './register'

export default function ReportsScreen({
  lang,
  busy,
  demo,
  onPrint,
  onClose
}: {
  lang: Lang
  busy: boolean
  demo: boolean
  onPrint: (report: SalesReport, label: string, range: { start: string; end: string }) => void
  onClose: () => void
}) {
  const p = STRINGS[lang].phase3
  const p1 = STRINGS[lang].phase1
  const p2 = STRINGS[lang].phase2
  const h = STRINGS[lang].home
  const ck = STRINGS[lang].checkout
  const [fromDate, setFromDate] = useState(todayLocalDate)
  const [toDate, setToDate] = useState(todayLocalDate)
  const [report, setReport] = useState<SalesReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (from: string, to: string) => {
    setLoading(true)
    setError(null)
    try {
      const { start, end } = localDateRange(from, to)
      setReport(await salesReport(start, end))
    } catch (reason) {
      setError(messageFor(reason))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(fromDate, toDate)
  }, [fromDate, toDate, load])

  const rangeLabel = fromDate === toDate ? fromDate : `${fromDate} – ${toDate}`

  return (
    <main className="flex-1 min-h-0 flex flex-col gap-1.5 bg-slate-300 p-2">
      <header className="menu-pos-header">
        <h1>{p.reportsTitle}</h1>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className={fromDate === todayLocalDate() && toDate === todayLocalDate() ? 'orange-tab-btn h-9 px-3 text-sm' : 'silver-btn h-9 px-3 text-sm'}
            onClick={() => {
              const today = todayLocalDate()
              setFromDate(today)
              setToDate(today)
            }}
          >
            {p.today}
          </button>
          <button
            type="button"
            className={fromDate === offsetLocalDate(-1) && toDate === offsetLocalDate(-1) ? 'orange-tab-btn h-9 px-3 text-sm' : 'silver-btn h-9 px-3 text-sm'}
            onClick={() => {
              const y = offsetLocalDate(-1)
              setFromDate(y)
              setToDate(y)
            }}
          >
            {p.yesterday}
          </button>
          <label className="flex items-center gap-1 text-xs font-bold">
            <span>{p.from}</span>
            <input
              type="date"
              className="h-8 px-1 border border-gray-500 bg-white text-gray-900 text-xs"
              value={fromDate}
              onChange={(e) => e.target.value && setFromDate(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-1 text-xs font-bold">
            <span>{p.to}</span>
            <input
              type="date"
              className="h-8 px-1 border border-gray-500 bg-white text-gray-900 text-xs"
              value={toDate}
              onChange={(e) => e.target.value && setToDate(e.target.value)}
            />
          </label>
          <button type="button" className="teal-btn h-9 px-3 text-sm" disabled={loading} onClick={() => void load(fromDate, toDate)}>
            {p.refresh}
          </button>
          <button
            type="button"
            className="green-pay-btn h-9 px-3 text-sm"
            disabled={busy || !report}
            onClick={() => report && onPrint(report, rangeLabel, localDateRange(fromDate, toDate))}
          >
            {p.printReport}
          </button>
          <button type="button" className="red-pos-btn h-9 px-4 text-sm" disabled={busy} onClick={onClose}>
            {STRINGS[lang].close}
          </button>
        </div>
      </header>

      {error && <p className="pos-alert" role="alert">{error}</p>}

      {report ? (
        <div className="flex-1 min-h-0 grid grid-cols-[1.2fr_1fr] gap-2">
          <section className="bg-slate-200 border-2 border-gray-500 p-3 flex flex-col gap-3 overflow-y-auto">
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white border-2 border-emerald-700 p-3 flex flex-col">
                <span className="text-xs font-bold text-gray-600">{p.grandTotal}</span>
                <strong className="text-2xl font-extrabold text-emerald-800">{money(report.grandTotal)}</strong>
              </div>
              <div className="bg-white border-2 border-gray-500 p-3 flex flex-col">
                <span className="text-xs font-bold text-gray-600">{p.paidOrders}</span>
                <strong className="text-2xl font-extrabold">{report.paidCount}</strong>
              </div>
              <div className="bg-white border-2 border-blue-600 p-3 flex flex-col">
                <span className="text-xs font-bold text-gray-600">{p.openUnpaid}</span>
                <strong className="text-2xl font-extrabold text-blue-700">
                  {report.unpaidCount} · {money(report.unpaidTotal)}
                </strong>
              </div>
            </div>

            <div className="bg-white border border-gray-500 p-3 flex flex-col gap-1.5 text-sm font-bold">
              <div className="flex justify-between"><span>{ck.subTotal}</span><span>{money(report.subtotal)}</span></div>
              <div className="flex justify-between"><span>{p1.discountLabel}</span><span>−{money(report.discounts)}</span></div>
              <div className="flex justify-between"><span>{ck.tax}</span><span>{money(report.tax)}</span></div>
              <div className="flex justify-between"><span>{p2.deliveryFeeLabel}</span><span>{money(report.deliveryFees)}</span></div>
              <div className="flex justify-between"><span>{p1.tipLabel}</span><span>{money(report.tips)}</span></div>
              <div className="flex justify-between border-t-2 border-gray-400 pt-1 text-base">
                <span>{p.grandTotal}</span>
                <span>{money(report.grandTotal)}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-sm font-bold">
              <div className="bg-amber-50 border border-amber-700 p-2.5 flex flex-col">
                <span>{p.cashSales} ({report.cashCount})</span>
                <strong className="text-lg">{money(report.cashTotal)}</strong>
              </div>
              <div className="bg-yellow-50 border border-yellow-700 p-2.5 flex flex-col">
                <span>{p.cardSales} ({report.cardCount})</span>
                <strong className="text-lg">{money(report.cardTotal)}</strong>
              </div>
              <div className="bg-gray-100 border border-gray-500 p-2.5 flex flex-col">
                <span>{p.voidOrders} ({report.voidCount})</span>
                <strong className="text-lg">{money(report.voidTotal)}</strong>
              </div>
            </div>

            <div className="bg-white border border-gray-500 p-3 flex flex-col gap-1.5 text-sm font-bold">
              <h2 className="text-sm font-extrabold border-b border-gray-300 pb-1">{p.byChannel}</h2>
              <div className="flex justify-between"><span>{h.walkIn} ({report.walkIn.count})</span><span>{money(report.walkIn.total)}</span></div>
              <div className="flex justify-between"><span>{ck.pickUp} ({report.phonePickup.count})</span><span>{money(report.phonePickup.total)}</span></div>
              <div className="flex justify-between"><span>{h.delivery} ({report.delivery.count})</span><span>{money(report.delivery.total)}</span></div>
              <div className="flex justify-between"><span>{h.dineIn} ({report.dineIn.count})</span><span>{money(report.dineIn.total)}</span></div>
            </div>
          </section>

          <section className="flex justify-center overflow-y-auto bg-slate-200 border-2 border-gray-500 p-3">
            <article className="receipt-preview">
              {demo && <p className="receipt-demo">{STRINGS[lang].detail.demoStamp}</p>}
              <header className="receipt-header">
                <strong>{STRINGS[lang].detail.storeName}</strong>
                <div className="text-sm">{p.batchReportTitle}</div>
                <div className="text-xs">{rangeLabel}</div>
              </header>
              <hr className="receipt-double" />
              <div className="receipt-totals">
                <div><span>{p.paidOrders}:</span><span>{report.paidCount}</span></div>
                <div><span>{ck.subTotal}:</span><span>{money(report.subtotal)}</span></div>
                <div><span>{p1.discountLabel}:</span><span>−{money(report.discounts)}</span></div>
                <div><span>{ck.tax}:</span><span>{money(report.tax)}</span></div>
                <div><span>{p2.deliveryFeeLabel}:</span><span>{money(report.deliveryFees)}</span></div>
                <div><span>{p1.tipLabel}:</span><span>{money(report.tips)}</span></div>
                <div className="receipt-grand"><span>{p.grandTotal}:</span><span>{money(report.grandTotal)}</span></div>
              </div>
              <hr className="receipt-double" />
              <div className="receipt-totals">
                <div><span>{p.cashSales} ({report.cashCount}):</span><span>{money(report.cashTotal)}</span></div>
                <div><span>{p.cardSales} ({report.cardCount}):</span><span>{money(report.cardTotal)}</span></div>
                <div><span>{p.openUnpaid} ({report.unpaidCount}):</span><span>{money(report.unpaidTotal)}</span></div>
                <div><span>{p.voidOrders} ({report.voidCount}):</span><span>{money(report.voidTotal)}</span></div>
              </div>
            </article>
          </section>
        </div>
      ) : (
        <div className="flex-1 grid place-items-center font-bold text-gray-700">{STRINGS[lang].search.loading}</div>
      )}
    </main>
  )
}

export function PrintReportDocument({
  report,
  label,
  demo,
  lang
}: {
  report: SalesReport
  label: string
  demo: boolean
  lang: Lang
}) {
  const p = STRINGS[lang].phase3
  const p1 = STRINGS[lang].phase1
  const p2 = STRINGS[lang].phase2
  const ck = STRINGS[lang].checkout
  return (
    <article className="print-document" aria-hidden="true">
      {demo && <p><strong>{STRINGS[lang].detail.demoStamp}</strong></p>}
      <h1>{STRINGS[lang].detail.storeName}</h1>
      <h2>{p.batchReportTitle} · {label}</h2>
      <ul className="order-lines">
        <li><div><span>{p.paidOrders}</span><span>{report.paidCount}</span></div></li>
        <li><div><span>{ck.subTotal}</span><span>{money(report.subtotal)}</span></div></li>
        <li><div><span>{p1.discountLabel}</span><span>−{money(report.discounts)}</span></div></li>
        <li><div><span>{ck.tax}</span><span>{money(report.tax)}</span></div></li>
        <li><div><span>{p2.deliveryFeeLabel}</span><span>{money(report.deliveryFees)}</span></div></li>
        <li><div><span>{p1.tipLabel}</span><span>{money(report.tips)}</span></div></li>
        <li><div><strong>{p.grandTotal}</strong><strong>{money(report.grandTotal)}</strong></div></li>
        <li><div><span>{p.cashSales} ({report.cashCount})</span><span>{money(report.cashTotal)}</span></div></li>
        <li><div><span>{p.cardSales} ({report.cardCount})</span><span>{money(report.cardTotal)}</span></div></li>
        <li><div><span>{p.openUnpaid} ({report.unpaidCount})</span><span>{money(report.unpaidTotal)}</span></div></li>
        <li><div><span>{p.voidOrders} ({report.voidCount})</span><span>{money(report.voidTotal)}</span></div></li>
      </ul>
    </article>
  )
}
