import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Checkout, { CondimentScreen, FunctionDialog } from './Checkout'
import type { CheckoutTarget } from './Checkout'
import CustomerScreen from './CustomerScreen'
import type { CustomerSubmission } from './CustomerScreen'
import Dialog from './Dialog'
import DineInScreen from './DineInScreen'
import DriverScreen from './DriverScreen'
import HomeScreen from './HomeScreen'
import MenuEditor from './MenuEditor'
import { OrderDetailScreen, PrintDocument, SearchOrdersScreen } from './Orders'
import type { OrderStatusFilter, SearchMode } from './Orders'
import {
  DeliveryFeeDialog,
  DiscountDialog,
  GuestsDialog,
  ModifyPriceDialog,
  SpecialCondimentDialog,
  SpecialDishDialog,
  TipDialog
} from './OrderModals'
import { CardDialog, PaymentDialog, SaleDialog } from './Payment'
import type { DocumentKind } from './Payment'
import ReportsScreen, { PrintReportDocument } from './ReportsScreen'
import { CombineTicketsDialog, TransferLinesDialog } from './TicketOpsModals'
import type {
  Action,
  ActiveTicket,
  BatchPayMethod,
  Catalog,
  Cents,
  DraftEdit,
  Line,
  MenuItem,
  Order,
  Register,
  SalesReport
} from './contracts'
import { STRINGS, loadLang, saveLang } from './i18n'
import type { Lang } from './i18n'
import {
  appVersion,
  applyAction,
  backUp,
  messageFor,
  nextId,
  openCashDrawer,
  printEscposOrder,
  printEscposReport,
  registerIsDemo,
  registerPath,
  registerView
} from './register'

type Page = 'home' | 'dineIn' | 'drivers' | 'reports' | 'checkout' | 'condiments' | 'customer' | 'search' | 'orderDetail' | 'menu'
type Modal =
  | { kind: 'function' }
  | { kind: 'combine'; order: Order }
  | { kind: 'split'; order: Order }
  | { kind: 'transfer'; order: Order }
  | { kind: 'modifyPrice'; line: Line }
  | { kind: 'specialDish' }
  | { kind: 'specialCondiment'; line: Line }
  | { kind: 'discount' }
  | { kind: 'deliveryFee' }
  | { kind: 'guests' }
  | { kind: 'tip'; targetOrderId: string | null; subtotal: Cents; currentTip: Cents }
  | { kind: 'markUnpaid'; order: Order }
  | { kind: 'pay'; target: CheckoutTarget }
  | { kind: 'card'; order: Order; recovery: boolean }
  | { kind: 'sale'; order: Order }
  | { kind: 'clear' }
  | { kind: 'cancel'; order: Order }

function checkoutTarget(order: Order): CheckoutTarget {
  return { id: order.id, number: order.number, total: order.ticket.totals.total }
}

export default function App() {
  const [register, setRegister] = useState<Register | null>(null)
  const current = useRef<Register | null>(null)
  const [demo, setDemo] = useState(false)
  const [path, setPath] = useState('')
  const [version, setVersion] = useState('')
  const [lang, setLang] = useState<Lang>(() => loadLang())
  const [page, setPage] = useState<Page>('home')
  const [activeOrderId, setActiveOrderIdState] = useState<string | null>(null)
  const activeOrderIdRef = useRef<string | null>(null)
  const [searchStatus, setSearchStatus] = useState<OrderStatusFilter>('unpaid')
  const [searchMode, setSearchMode] = useState<SearchMode>('view')
  const [condimentItem, setCondimentItem] = useState<MenuItem | null>(null)
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null)

  function setActiveOrderId(next: string | null) {
    activeOrderIdRef.current = next
    setActiveOrderIdState(next)
  }
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [detailReturnPage, setDetailReturnPage] = useState<Page>('search')
  const [modal, setModal] = useState<Modal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyNow = useRef(false)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const [historyRevision, setHistoryRevision] = useState(0)
  const [printDocument, setPrintDocument] = useState<{ order: Order; kind: DocumentKind; deltaOnly?: boolean } | null>(null)
  const [printReport, setPrintReport] = useState<{ report: SalesReport; label: string } | null>(null)

  const t = STRINGS[lang]

  function updateRegister(next: Register) {
    current.current = next
    setRegister(next)
  }

  function toggleLang() {
    setLang((cur) => {
      const next: Lang = cur === 'en' ? 'zh' : 'en'
      saveLang(next)
      return next
    })
  }

  function showNotice(message: string) {
    setError(null)
    setNotice(message)
  }

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3200)
    return () => window.clearTimeout(timer)
  }, [notice])

  async function loadRegister() {
    setError(null)
    try {
      const [initial, isDemo, dataPath, currentVersion] = await Promise.all([
        registerView(),
        registerIsDemo(),
        registerPath(),
        appVersion()
      ])
      setDemo(isDemo)
      setPath(dataPath)
      setVersion(currentVersion)
      updateRegister(initial)
      const pending = initial.openOrders.find((order) => order.status.kind === 'cardPending')
      if (pending) setModal({ kind: 'card', order: pending, recovery: true })
    } catch (reason) {
      setError(messageFor(reason))
    }
  }

  useEffect(() => {
    void loadRegister()
  }, [])

  useEffect(() => {
    const clearPrint = () => {
      setPrintDocument(null)
      setPrintReport(null)
    }
    window.addEventListener('afterprint', clearPrint)
    return () => window.removeEventListener('afterprint', clearPrint)
  }, [])

  function dispatch(action: Action) {
    const result = queue.current.then(async () => {
      const output = await applyAction(action)
      updateRegister(output.register)
      if (output.order) setHistoryRevision((revision) => revision + 1)
      return output.order
    })
    queue.current = result.then(
      () => undefined,
      () => undefined
    )
    return result
  }

  function commit(work: () => Promise<void>) {
    if (busyNow.current) return
    busyNow.current = true
    setBusy(true)
    setError(null)
    setNotice(null)
    void (async () => {
      try {
        await queue.current
        await work()
      } catch (reason) {
        setError(messageFor(reason))
        try {
          updateRegister(await registerView())
          setHistoryRevision((revision) => revision + 1)
        } catch {
          // Keep the original operation error visible.
        }
      } finally {
        busyNow.current = false
        setBusy(false)
      }
    })()
  }

  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = queue.current.then(work)
    queue.current = result.then(
      () => undefined,
      () => undefined
    )
    return result
  }

  function applySingle(action: Action) {
    return applyAction(action).then((output) => {
      updateRegister(output.register)
      if (output.order) setHistoryRevision((revision) => revision + 1)
      return output.order
    })
  }

  function editActive(change: DraftEdit) {
    if (busyNow.current || !current.current) return
    setError(null)
    setNotice(null)
    void enqueue(async () => {
      const latest = current.current
      if (!latest) return
      const orderId = activeOrderIdRef.current
      if (orderId) {
        const updated = await applySingle({ kind: 'editOrder', id: orderId, edit: change })
        if (updated && selectedOrder?.id === updated.id) setSelectedOrder(updated)
      } else {
        const draftId = latest.draft.id
        await applySingle({ kind: 'editDraft', id: draftId, edit: change })
        if (change.kind === 'add' && current.current?.catalog.taxMilliPercent !== null) {
          const saved = await applySingle({ kind: 'saveOrder', id: draftId })
          if (saved) setActiveOrderId(saved.id)
        }
      }
    }).catch((reason: unknown) => setError(messageFor(reason)))
  }

  async function saveDraftIfNeeded() {
    const latest = current.current
    if (!latest || activeOrderIdRef.current) return null
    if (latest.draft.lines.length > 0 && latest.catalog.taxMilliPercent !== null) {
      return dispatch({ kind: 'saveOrder', id: latest.draft.id })
    }
    return null
  }

  function open(next: Modal) {
    setError(null)
    setNotice(null)
    setModal(next)
  }

  function close() {
    setError(null)
    setModal(null)
  }

  function navigate(next: Page) {
    setError(null)
    setNotice(null)
    setPage(next)
  }

  function print(order: Order, kind: DocumentKind, deltaOnly = false, openDrawer = false) {
    void (async () => {
      try {
        const sent = await printEscposOrder(order.id, kind, deltaOnly, openDrawer)
        if (sent) {
          setNotice(t.phase4.escposSentNotice(kind))
          return
        }
      } catch (reason) {
        setError(messageFor(reason))
        return
      }
      flushSync(() => {
        if (current.current) setRegister(current.current)
        setPrintReport(null)
        setPrintDocument({ order, kind, deltaOnly })
      })
      window.print()
    })()
  }

  function printSalesReport(report: SalesReport, label: string, range: { start: string; end: string }) {
    void (async () => {
      try {
        const sent = await printEscposReport(range.start, range.end, label)
        if (sent) {
          setNotice(t.phase4.escposSentNotice(t.phase3.batchReportTitle))
          return
        }
      } catch (reason) {
        setError(messageFor(reason))
        return
      }
      flushSync(() => {
        setPrintDocument(null)
        setPrintReport({ report, label })
      })
      window.print()
    })()
  }

  function handleOpenDrawer() {
    commit(async () => {
      await openCashDrawer()
      setNotice(t.phase4.drawerOpenedNotice)
    })
  }

  function handleBatchPay(ids: string[], method: BatchPayMethod) {
    commit(async () => {
      await dispatch({ kind: 'batchPay', ids, method })
      setNotice(t.phase3.batchPaidNotice(ids.length))
    })
  }

  function openTicketOp(kind: 'combine' | 'split' | 'transfer') {
    if (!activeOrder) {
      showNotice(t.phase3.saveFirstForOp)
      return
    }
    open({ kind, order: activeOrder })
  }

  function printManually(order: Order, kind: DocumentKind) {
    commit(async () => print(order, kind))
  }

  function openSearch(status: OrderStatusFilter, mode: SearchMode = 'view') {
    setSearchMode(mode)
    setSearchStatus(status)
    navigate('search')
  }

  function saveAndExit(target: Page, searchOptions?: { status: OrderStatusFilter; mode: SearchMode }) {
    commit(async () => {
      const saved = await saveDraftIfNeeded()
      setActiveOrderId(null)
      if (target === 'search' && searchOptions) {
        setSearchMode(searchOptions.mode)
        setSearchStatus(searchOptions.status)
      }
      navigate(target)
      if (saved) setNotice(t.search.orderSavedNotice(saved.number))
    })
  }

  function startNewOrderOnCheckout() {
    commit(async () => {
      const saved = await saveDraftIfNeeded()
      setActiveOrderId(null)
      if (current.current) {
        await dispatch({ kind: 'resetDraft', id: current.current.draft.id })
      }
      if (saved) setNotice(t.search.orderSavedNotice(saved.number))
    })
  }

  function openWalkIn() {
    commit(async () => {
      await saveDraftIfNeeded()
      setActiveOrderId(null)
      if (current.current) {
        await dispatch({ kind: 'editDraft', id: current.current.draft.id, edit: { kind: 'walkIn' } })
      }
      navigate('checkout')
    })
  }

  function openTel() {
    commit(async () => {
      await saveDraftIfNeeded()
      setActiveOrderId(null)
      if (current.current) {
        await dispatch({ kind: 'editDraft', id: current.current.draft.id, edit: { kind: 'phonePickup' } })
      }
      navigate('customer')
    })
  }

  function openDelivery() {
    commit(async () => {
      await saveDraftIfNeeded()
      setActiveOrderId(null)
      if (current.current) {
        await dispatch({ kind: 'editDraft', id: current.current.draft.id, edit: { kind: 'delivery' } })
      }
      navigate('customer')
    })
  }

  function openVacantTable(table: string, guests: number) {
    commit(async () => {
      await saveDraftIfNeeded()
      setActiveOrderId(null)
      if (current.current) {
        await dispatch({ kind: 'editDraft', id: current.current.draft.id, edit: { kind: 'dineIn', table, guests } })
      }
      navigate('checkout')
    })
  }

  async function saveCustomerSubmission(sub: CustomerSubmission) {
    const hasAddress =
      sub.address.number.trim() ||
      sub.address.street.trim() ||
      sub.address.apt.trim() ||
      sub.address.city.trim() ||
      sub.address.zip.trim()
    await dispatch({
      kind: 'saveCustomer',
      phone: sub.phone,
      name: sub.name,
      address: hasAddress ? sub.address : null,
      note: sub.note
    })
    const editPayload: DraftEdit =
      sub.kind === 'delivery'
        ? {
            kind: 'deliveryDetails',
            name: sub.name,
            phone: sub.phone,
            address: sub.address,
            note: sub.note,
            deliveryFee: sub.deliveryFee,
            promisedAt: sub.promisedAt
          }
        : {
            kind: 'pickupDetails',
            name: sub.name,
            phone: sub.phone,
            promisedAt: sub.promisedAt,
            note: sub.note
          }
    const orderId = activeOrderIdRef.current
    if (orderId) {
      await dispatch({ kind: 'editOrder', id: orderId, edit: { kind: sub.kind === 'delivery' ? 'delivery' : 'phonePickup' } })
      const updated = await dispatch({ kind: 'editOrder', id: orderId, edit: editPayload })
      if (updated && selectedOrder?.id === updated.id) setSelectedOrder(updated)
    } else {
      const draftId = current.current?.draft.id
      if (!draftId) return
      await dispatch({ kind: 'editDraft', id: draftId, edit: { kind: sub.kind === 'delivery' ? 'delivery' : 'phonePickup' } })
      await dispatch({ kind: 'editDraft', id: draftId, edit: editPayload })
    }
  }

  function openHomePayment() {
    openSearch('unpaid', 'pay')
  }

  function openPayment(order: Order) {
    if (order.status.kind === 'cardPending') {
      open({ kind: 'card', order, recovery: true })
      return
    }
    if (order.status.kind === 'unpaid') {
      if (order.ticket.lines.length === 0) {
        showNotice(t.search.emptyOrderPay)
        return
      }
      open({ kind: 'pay', target: checkoutTarget(order) })
    }
  }

  function openModifyOrder(order: Order) {
    if (order.status.kind !== 'unpaid') return
    setActiveOrderId(order.id)
    navigate('checkout')
  }

  function openDetail(order: Order, returnTo: Page) {
    setSelectedOrder(order)
    setDetailReturnPage(returnTo)
    navigate('orderDetail')
  }

  function handleSearchSelect(order: Order, statusFilter: OrderStatusFilter) {
    if (statusFilter === 'unpaid' && searchMode === 'pay') {
      openPayment(order)
      return
    }
    if (statusFilter === 'unpaid' && searchMode === 'modify') {
      openModifyOrder(order)
      return
    }
    openDetail(order, 'search')
  }

  function payActiveTicket() {
    commit(async () => {
      const latest = current.current
      if (!latest) return
      const existing = activeOrderIdRef.current
        ? latest.openOrders.find((order) => order.id === activeOrderIdRef.current)
        : null
      if (existing) {
        openPayment(existing)
        return
      }
      if (!latest.draft.lines.length || latest.catalog.taxMilliPercent === null) return
      const saved = await dispatch({ kind: 'saveOrder', id: latest.draft.id })
      if (saved) {
        setActiveOrderId(saved.id)
        open({ kind: 'pay', target: checkoutTarget(saved) })
      }
    })
  }

  function sendOrder() {
    commit(async () => {
      const latest = current.current
      if (!latest) return
      let order: Order | null = activeOrderIdRef.current
        ? (latest.openOrders.find((entry) => entry.id === activeOrderIdRef.current) ?? null)
        : null
      if (!order) {
        if (!latest.draft.lines.length || latest.catalog.taxMilliPercent === null) return
        order = await dispatch({ kind: 'saveOrder', id: latest.draft.id })
      }
      if (!order) return
      await dispatch({ kind: 'markSent', id: order.id })
      setActiveOrderId(null)
      setSelectedLineId(null)
      navigate('home')
      setNotice(t.checkout.pickupSaved(order.number))
      print(order, 'kitchen')
    })
  }

  function sendPart() {
    commit(async () => {
      const latest = current.current
      if (!latest) return
      let order: Order | null = activeOrderIdRef.current
        ? (latest.openOrders.find((entry) => entry.id === activeOrderIdRef.current) ?? null)
        : null
      if (!order) {
        if (!latest.draft.lines.length || latest.catalog.taxMilliPercent === null) return
        order = await dispatch({ kind: 'saveOrder', id: latest.draft.id })
        if (order) setActiveOrderId(order.id)
      }
      if (!order) return
      const hasNew = order.ticket.lines.some((line) => line.quantity > (line.sentQuantity ?? 0))
      if (!hasNew) {
        setNotice(t.phase1.noNewItems)
        return
      }
      print(order, 'kitchen', true)
      await dispatch({ kind: 'markSent', id: order.id })
      setNotice(t.phase1.sentPartNotice(order.number))
    })
  }

  function reOrder(order: Order) {
    commit(async () => {
      const cloned = await dispatch({ kind: 'reOrder', id: order.id })
      if (cloned) {
        setActiveOrderId(cloned.id)
        setSelectedLineId(null)
        navigate('checkout')
        setNotice(t.phase1.reorderedNotice(cloned.number))
      }
    })
  }

  function togglePercentOff(basisPoints: number) {
    const active = activeTicket.discount?.kind === 'percent' && activeTicket.discount.basisPoints === basisPoints
    editActive({ kind: 'setDiscount', discount: active ? null : { kind: 'percent', basisPoints } })
  }

  function resolvedSelectedLine(): Line | null {
    return activeTicket.lines.find((line) => line.id === selectedLineId) ?? activeTicket.lines.at(-1) ?? null
  }

  function openModifyPrice() {
    const line = resolvedSelectedLine()
    if (!line) {
      showNotice(t.checkout.noSelection)
      return
    }
    open({ kind: 'modifyPrice', line })
  }

  function openSpecialCondiment() {
    const line = resolvedSelectedLine()
    if (!line) {
      showNotice(t.checkout.noSelection)
      return
    }
    open({ kind: 'specialCondiment', line })
  }

  function freeSelectedLine() {
    const line = resolvedSelectedLine()
    if (!line) {
      showNotice(t.checkout.noSelection)
      return
    }
    editActive({ kind: 'setLinePrice', lineId: line.id, price: 0 })
  }

  function openActiveDetailInfo() {
    if (activeOrder) {
      openDetail(activeOrder, 'checkout')
    } else {
      showNotice(t.phase1.saveFirstForDetail)
    }
  }

  function saveTicket() {
    commit(async () => {
      const latest = current.current
      if (!latest) return
      const existing = activeOrderIdRef.current
        ? latest.openOrders.find((order) => order.id === activeOrderIdRef.current)
        : null
      if (existing) {
        setNotice(t.search.orderSavedNotice(existing.number))
        return
      }
      const saved = await saveDraftIfNeeded()
      if (saved) {
        setActiveOrderId(saved.id)
        setNotice(t.search.orderSavedNotice(saved.number))
      } else {
        setNotice(t.checkout.draftSaved)
      }
    })
  }

  function printActiveTicket() {
    commit(async () => {
      const latest = current.current
      if (!latest) return
      const existing = activeOrderIdRef.current
        ? latest.openOrders.find((order) => order.id === activeOrderIdRef.current)
        : null
      if (existing) {
        print(existing, 'kitchen')
        return
      }
      const saved = await saveDraftIfNeeded()
      if (saved) {
        setActiveOrderId(saved.id)
        print(saved, 'kitchen')
      } else {
        setNotice(t.checkout.noTicketToPrint)
      }
    })
  }

  function payCash(target: CheckoutTarget, received: Cents) {
    commit(async () => {
      const order = await dispatch({ kind: 'takeCash', id: target.id, expectedTotal: target.total, received })
      if (order) {
        if (activeOrderIdRef.current === order.id) setActiveOrderId(null)
        if (selectedOrder?.id === order.id) setSelectedOrder(order)
        if (current.current?.catalog.printers?.autoOpenDrawerOnCash && current.current.catalog.printers.receiptPrinter.trim()) {
          openCashDrawer().catch((reason: unknown) => setError(messageFor(reason)))
        }
        open({ kind: 'sale', order })
      }
    })
  }

  function beginCard(target: CheckoutTarget) {
    commit(async () => {
      const order = await dispatch({ kind: 'beginCard', id: target.id, expectedTotal: target.total, attemptId: nextId() })
      if (order) {
        if (selectedOrder?.id === order.id) setSelectedOrder(order)
        open({ kind: 'card', order, recovery: false })
      }
    })
  }

  function resolveCard(order: Order, approved: boolean) {
    if (order.status.kind !== 'cardPending') return
    const attemptId = order.status.attemptId
    commit(async () => {
      const resolved = await dispatch({ kind: 'resolveCard', id: order.id, attemptId, approved })
      if (resolved) {
        if (approved && activeOrderIdRef.current === resolved.id) setActiveOrderId(null)
        if (selectedOrder?.id === resolved.id) setSelectedOrder(resolved)
        open(approved ? { kind: 'sale', order: resolved } : { kind: 'pay', target: checkoutTarget(resolved) })
      }
    })
  }

  function saveMenu(catalog: Catalog) {
    commit(async () => {
      await dispatch({ kind: 'saveCatalog', catalog })
      setNotice(t.menu.savedNotice)
    })
  }

  function backup() {
    commit(async () => {
      if (await backUp()) setNotice(t.menu.backupSavedNotice)
    })
  }

  if (!register) {
    return (
      <main className="pos-start">
        <h1>{t.brand}</h1>
        {error ? (
          <>
            <p className="pos-alert" role="alert">
              {error}
            </p>
            <button type="button" className="green-tile start-retry" onClick={() => void loadRegister()}>
              {t.retry}
            </button>
          </>
        ) : (
          <p role="status">{t.openingRegister}</p>
        )}
      </main>
    )
  }

  const pending = register.openOrders.find((order) => order.status.kind === 'cardPending')
  const unpaidCount = register.openOrders.length
  const activeOrder = activeOrderId ? (register.openOrders.find((order) => order.id === activeOrderId) ?? null) : null
  const activeTicket: ActiveTicket = activeOrder
    ? {
        id: activeOrder.id,
        number: activeOrder.number,
        details: activeOrder.ticket.details,
        lines: activeOrder.ticket.lines,
        discount: activeOrder.ticket.discount,
        tip: activeOrder.ticket.tip,
        totals: activeOrder.ticket.totals
      }
    : {
        id: register.draft.id,
        number: null,
        details: register.draft.details,
        lines: register.draft.lines,
        discount: register.draft.discount,
        tip: register.draft.tip,
        totals: register.draftTotals
      }
  const dialogProps = { lang, busy, error, close }

  return (
    <>
      <div className="pos-shell">
        {pending && page !== 'home' && (
          <div className="pos-pending-bar">
            <span>{t.payment.pendingBanner(pending.number)}</span>
            <button type="button" className="orange-tab-btn active" onClick={() => openPayment(pending)} disabled={busy}>
              {t.payment.checkPayment}
            </button>
          </div>
        )}

        {error && !modal && (
          <div className="pos-toast pos-toast-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)}>
              ×
            </button>
          </div>
        )}
        {notice && (
          <div className="pos-toast pos-toast-notice" role="status">
            <span>{notice}</span>
          </div>
        )}

        {page === 'home' && (
          <HomeScreen
            lang={lang}
            demo={demo}
            busy={busy}
            unpaidCount={unpaidCount}
            hasDraft={register.draft.lines.length > 0 || register.draft.details.kind === 'phonePickup'}
            toggleLang={toggleLang}
            onDineIn={() => navigate('dineIn')}
            onWalkIn={openWalkIn}
            onDelivery={openDelivery}
            onTel={openTel}
            onDrivers={() => navigate('drivers')}
            onSearch={() => openSearch('unpaid', 'view')}
            onChangeOrder={() => openSearch('unpaid', 'modify')}
            onPayment={openHomePayment}
            onReports={() => navigate('reports')}
            onDataManager={() => navigate('menu')}
            onOpenDrawer={handleOpenDrawer}
            onClear={() => open({ kind: 'clear' })}
            onNotice={showNotice}
          />
        )}

        {page === 'reports' && (
          <ReportsScreen
            lang={lang}
            busy={busy}
            demo={demo}
            onPrint={printSalesReport}
            onClose={() => navigate('home')}
          />
        )}

        {page === 'dineIn' && (
          <DineInScreen
            openOrders={register.openOrders}
            lang={lang}
            busy={busy}
            onSelectOccupied={(order) => openModifyOrder(order)}
            onOpenVacant={openVacantTable}
            onClose={() => navigate('home')}
          />
        )}

        {page === 'drivers' && (
          <DriverScreen
            openOrders={register.openOrders}
            lang={lang}
            busy={busy}
            onAssign={(orderId, driver) =>
              commit(async () => {
                const updated = await dispatch({ kind: 'assignDriver', id: orderId, driver })
                if (updated) {
                  if (selectedOrder?.id === updated.id) setSelectedOrder(updated)
                  setNotice(t.phase2.driverAssignedNotice(updated.number, driver ?? ''))
                }
              })
            }
            onOpenOrder={(order) => openDetail(order, 'drivers')}
            onClose={() => navigate('home')}
            onNotice={showNotice}
          />
        )}

        {page === 'checkout' && (
          <Checkout
            catalog={register.catalog}
            ticket={activeTicket}
            lang={lang}
            busy={busy}
            selectedLineId={selectedLineId}
            selectLine={setSelectedLineId}
            edit={editActive}
            chooseModifiers={(item) => {
              setCondimentItem(item)
              navigate('condiments')
            }}
            openCondiments={() => {
              setCondimentItem(null)
              navigate('condiments')
            }}
            openSpecialCondiment={openSpecialCondiment}
            openSpecialDish={() => open({ kind: 'specialDish' })}
            openModifyPrice={openModifyPrice}
            openFunction={() => open({ kind: 'function' })}
            openCustomer={() => navigate('customer')}
            openSearch={() => saveAndExit('search', { status: 'unpaid', mode: 'view' })}
            openHome={() => saveAndExit('home')}
            openMenu={() => navigate('menu')}
            newOrder={startNewOrderOnCheckout}
            saveTicket={saveTicket}
            sendOrder={sendOrder}
            sendPart={sendPart}
            togglePercentOff={togglePercentOff}
            payTicket={payActiveTicket}
            printTicket={printActiveTicket}
            toggleLang={toggleLang}
            onNotice={showNotice}
          />
        )}

        {page === 'condiments' && (
          <CondimentScreen
            ticket={activeTicket}
            taxConfigured={register.catalog.taxMilliPercent !== null}
            item={condimentItem}
            lang={lang}
            busy={busy}
            error={error}
            selectedLineId={selectedLineId}
            selectLine={setSelectedLineId}
            edit={editActive}
            openSpecialCondiment={openSpecialCondiment}
            openModifyPrice={openModifyPrice}
            addWithOptions={(item, options) =>
              commit(async () => {
                const orderId = activeOrderIdRef.current
                if (orderId) {
                  await dispatch({
                    kind: 'editOrder',
                    id: orderId,
                    edit: { kind: 'add', itemId: item.id, options }
                  })
                } else {
                  const draftId = current.current?.draft.id ?? register.draft.id
                  await dispatch({
                    kind: 'editDraft',
                    id: draftId,
                    edit: { kind: 'add', itemId: item.id, options }
                  })
                  if (current.current?.catalog.taxMilliPercent !== null) {
                    const saved = await dispatch({ kind: 'saveOrder', id: draftId })
                    if (saved) setActiveOrderId(saved.id)
                  }
                }
                setCondimentItem(null)
                navigate('checkout')
              })
            }
            onExit={() => {
              setCondimentItem(null)
              saveAndExit('home')
            }}
            toggleLang={toggleLang}
            onOrderTypeClick={() => navigate('customer')}
            close={() => {
              setCondimentItem(null)
              navigate('checkout')
            }}
            onNotice={showNotice}
          />
        )}

        {page === 'customer' && (
          <CustomerScreen
            key={activeTicket.id}
            details={activeTicket.details}
            lang={lang}
            busy={busy}
            onSaveDetails={(sub) =>
              commit(async () => {
                await saveCustomerSubmission(sub)
                setNotice(t.phase2.customerSaved)
              })
            }
            onOrder={(sub) =>
              commit(async () => {
                await saveCustomerSubmission(sub)
                navigate('checkout')
              })
            }
            onViewOrder={(order) => openDetail(order, 'customer')}
            onClose={() => (activeOrderIdRef.current ? navigate('checkout') : navigate('home'))}
            onNotice={showNotice}
          />
        )}

        {page === 'search' && (
          <SearchOrdersScreen
            lang={lang}
            busy={busy}
            refresh={historyRevision}
            initialStatus={searchStatus}
            mode={searchMode}
            openOrders={register.openOrders}
            onSelectOrder={handleSearchSelect}
            onBatchPay={handleBatchPay}
            onClose={() => navigate('home')}
            onNotice={showNotice}
          />
        )}

        {page === 'orderDetail' && selectedOrder && (
          <OrderDetailScreen
            order={selectedOrder}
            lang={lang}
            busy={busy}
            demo={demo}
            pay={openPayment}
            modify={openModifyOrder}
            markUnpaid={(order) => open({ kind: 'markUnpaid', order })}
            openTip={(order) =>
              open({
                kind: 'tip',
                targetOrderId: order.id,
                subtotal: order.ticket.totals.subtotal,
                currentTip: order.ticket.tip ?? 0
              })
            }
            reOrder={reOrder}
            print={printManually}
            cancel={(order) => open({ kind: 'cancel', order })}
            close={() => navigate(detailReturnPage)}
            onNotice={showNotice}
          />
        )}

        <div className="menu-page-wrap" hidden={page !== 'menu'}>
          <MenuEditor
            catalog={register.catalog}
            lang={lang}
            busy={busy}
            path={path}
            version={version}
            hasPendingCard={pending !== undefined}
            save={saveMenu}
            backup={backup}
            close={() => navigate('home')}
            onNotice={showNotice}
          />
        </div>

        {modal?.kind === 'function' && (
          <FunctionDialog
            lang={lang}
            busy={busy}
            close={close}
            openCustomer={() => navigate('customer')}
            openCombine={() => openTicketOp('combine')}
            openSplit={() => openTicketOp('split')}
            openTransfer={() => openTicketOp('transfer')}
            openModifyPrice={openModifyPrice}
            onFreeLine={freeSelectedLine}
            openTip={() =>
              open({
                kind: 'tip',
                targetOrderId: activeOrder?.id ?? null,
                subtotal: activeTicket.totals.subtotal,
                currentTip: activeTicket.tip ?? 0
              })
            }
            openDiscount={() => open({ kind: 'discount' })}
            openDeliveryFee={() => {
              if (activeTicket.details.kind !== 'delivery') {
                showNotice(t.phase2.onlyDeliveryFee)
                return
              }
              open({ kind: 'deliveryFee' })
            }}
            openGuests={() => {
              if (activeTicket.details.kind !== 'dineIn') {
                showNotice(t.phase2.onlyDineInGuests)
                return
              }
              open({ kind: 'guests' })
            }}
            openDetailInfo={openActiveDetailInfo}
            openSpecialDish={() => open({ kind: 'specialDish' })}
            sendPart={sendPart}
            onNotice={showNotice}
          />
        )}

        {modal?.kind === 'deliveryFee' && (
          <DeliveryFeeDialog
            currentFee={activeTicket.details.kind === 'delivery' ? activeTicket.details.deliveryFee : 0}
            {...dialogProps}
            apply={(fee) => {
              editActive({ kind: 'setDeliveryFee', fee })
              close()
            }}
          />
        )}

        {modal?.kind === 'guests' && (
          <GuestsDialog
            currentGuests={activeTicket.details.kind === 'dineIn' ? activeTicket.details.guests : 1}
            {...dialogProps}
            apply={(guests) => {
              editActive({ kind: 'setGuests', guests })
              close()
            }}
          />
        )}

        {modal?.kind === 'combine' && (
          <CombineTicketsDialog
            activeOrder={modal.order}
            openOrders={register.openOrders}
            {...dialogProps}
            combine={(sourceId) =>
              commit(async () => {
                const target = await dispatch({
                  kind: 'combineOrders',
                  sourceId,
                  targetId: modal.order.id
                })
                close()
                if (target) setNotice(t.phase3.combinedNotice(target.number))
              })
            }
          />
        )}

        {(modal?.kind === 'split' || modal?.kind === 'transfer') && (
          <TransferLinesDialog
            mode={modal.kind}
            activeOrder={modal.order}
            openOrders={register.openOrders}
            {...dialogProps}
            submit={(lineIds, targetId) =>
              commit(async () => {
                const result = await dispatch({
                  kind: 'transferLines',
                  sourceId: modal.order.id,
                  targetId,
                  lineIds
                })
                close()
                if (result) {
                  setNotice(
                    targetId ? t.phase3.transferredNotice(result.number) : t.phase3.splitCreatedNotice(result.number)
                  )
                }
              })
            }
          />
        )}

        {modal?.kind === 'modifyPrice' && (
          <ModifyPriceDialog
            line={modal.line}
            {...dialogProps}
            apply={(price) => {
              editActive({ kind: 'setLinePrice', lineId: modal.line.id, price })
              close()
            }}
          />
        )}

        {modal?.kind === 'specialDish' && (
          <SpecialDishDialog
            {...dialogProps}
            add={(name, nameZh, price, taxable) => {
              editActive({ kind: 'addCustom', name, nameZh, price, taxable })
              close()
            }}
          />
        )}

        {modal?.kind === 'specialCondiment' && (
          <SpecialCondimentDialog
            line={modal.line}
            {...dialogProps}
            add={(name, price) => {
              editActive({ kind: 'addCondiment', lineId: modal.line.id, name, price })
              close()
            }}
          />
        )}

        {modal?.kind === 'discount' && (
          <DiscountDialog
            current={activeTicket.discount}
            {...dialogProps}
            apply={(discount) => {
              editActive({ kind: 'setDiscount', discount })
              close()
            }}
          />
        )}

        {modal?.kind === 'tip' && (
          <TipDialog
            subtotal={modal.subtotal}
            currentTip={modal.currentTip}
            {...dialogProps}
            apply={(tip) => {
              if (modal.targetOrderId) {
                commit(async () => {
                  const updated = await dispatch({
                    kind: 'editOrder',
                    id: modal.targetOrderId!,
                    edit: { kind: 'setTip', tip }
                  })
                  if (updated && selectedOrder?.id === updated.id) setSelectedOrder(updated)
                  close()
                })
              } else {
                editActive({ kind: 'setTip', tip })
                close()
              }
            }}
          />
        )}

        {modal?.kind === 'markUnpaid' && (
          <Dialog title={t.phase1.unpaidTitle(modal.order.number)} onClose={close} busy={busy} error={error}>
            <div className="pos-dialog-body">
              <p>{t.phase1.unpaidBody}</p>
              <div className="pos-dialog-actions">
                <button type="button" className="silver-btn dlg-btn" data-autofocus onClick={close} disabled={busy}>
                  {t.dialogs.keepOrder}
                </button>
                <button
                  type="button"
                  className="orange-tab-btn dlg-btn"
                  disabled={busy}
                  onClick={() =>
                    commit(async () => {
                      const updated = await dispatch({ kind: 'markUnpaid', id: modal.order.id })
                      close()
                      if (updated) {
                        if (selectedOrder?.id === updated.id) setSelectedOrder(updated)
                        setNotice(t.phase1.reopenedUnpaidNotice(updated.number))
                      }
                    })
                  }
                >
                  {t.phase1.confirmUnpaid}
                </button>
              </div>
            </div>
          </Dialog>
        )}

        {modal?.kind === 'pay' && (
          <PaymentDialog
            key={modal.target.id}
            target={modal.target}
            {...dialogProps}
            takeCash={(received) => payCash(modal.target, received)}
            beginCard={() => beginCard(modal.target)}
            cardUnavailable={pending !== undefined}
          />
        )}

        {modal?.kind === 'card' && (
          <CardDialog
            order={modal.order}
            recovery={modal.recovery}
            {...dialogProps}
            resolve={(approved) => resolveCard(modal.order, approved)}
          />
        )}

        {modal?.kind === 'sale' && <SaleDialog order={modal.order} print={printManually} {...dialogProps} />}

        {modal?.kind === 'clear' && (
          <Dialog title={t.dialogs.clearTitle} onClose={close} busy={busy} error={error}>
            <div className="pos-dialog-body">
              <p>{t.dialogs.clearBody}</p>
              <div className="pos-dialog-actions">
                <button type="button" className="silver-btn dlg-btn" data-autofocus onClick={close} disabled={busy}>
                  {t.dialogs.keepTicket}
                </button>
                <button
                  type="button"
                  className="red-pos-btn dlg-btn"
                  disabled={busy}
                  onClick={() =>
                    commit(async () => {
                      await dispatch({ kind: 'resetDraft', id: register.draft.id })
                      close()
                    })
                  }
                >
                  {t.dialogs.clearTicket}
                </button>
              </div>
            </div>
          </Dialog>
        )}

        {modal?.kind === 'cancel' && (
          <Dialog title={t.dialogs.cancelTitle(modal.order.number)} onClose={close} busy={busy} error={error}>
            <div className="pos-dialog-body">
              <p>{modal.order.ticket.details.kind === 'phonePickup' ? t.dialogs.cancelBodyPickup : t.dialogs.cancelBodyWalkIn}</p>
              <div className="pos-dialog-actions">
                <button type="button" className="silver-btn dlg-btn" data-autofocus onClick={close} disabled={busy}>
                  {t.dialogs.keepOrder}
                </button>
                <button
                  type="button"
                  className="red-pos-btn dlg-btn"
                  disabled={busy}
                  onClick={() =>
                    commit(async () => {
                      const order = await dispatch({ kind: 'cancelOrder', id: modal.order.id })
                      close()
                      if (order) {
                        if (activeOrderIdRef.current === order.id) setActiveOrderId(null)
                        if (selectedOrder?.id === order.id) setSelectedOrder(order)
                        if (page === 'orderDetail') {
                          setSearchStatus('unpaid')
                          setPage('search')
                        }
                        setNotice(t.dialogs.cancelledNotice(order.number))
                      }
                    })
                  }
                >
                  {t.dialogs.cancelOrder}
                </button>
              </div>
            </div>
          </Dialog>
        )}
      </div>

      {printDocument && <PrintDocument {...printDocument} demo={demo} lang={lang} />}
      {printReport && <PrintReportDocument {...printReport} demo={demo} lang={lang} />}
    </>
  )
}
