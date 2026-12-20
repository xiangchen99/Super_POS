import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Checkout, { CondimentScreen, FunctionDialog } from './Checkout'
import type { CheckoutTarget } from './Checkout'
import CustomerScreen from './CustomerScreen'
import Dialog from './Dialog'
import HomeScreen from './HomeScreen'
import MenuEditor from './MenuEditor'
import { OrderDetailScreen, PrintDocument, SearchOrdersScreen } from './Orders'
import type { OrderStatusFilter } from './Orders'
import { CardDialog, PaymentDialog, SaleDialog } from './Payment'
import type { DocumentKind } from './Payment'
import type { Action, Catalog, Cents, DraftEdit, MenuItem, Order, Register } from './contracts'
import { STRINGS, loadLang, saveLang } from './i18n'
import type { Lang } from './i18n'
import { appVersion, applyAction, backUp, messageFor, nextId, registerIsDemo, registerPath, registerView } from './register'

type Page = 'home' | 'checkout' | 'condiments' | 'customer' | 'search' | 'orderDetail' | 'menu'
type Modal =
  | { kind: 'function' }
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
  const [searchStatus, setSearchStatus] = useState<OrderStatusFilter>('unpaid')
  const [condimentItem, setCondimentItem] = useState<MenuItem | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [detailReturnPage, setDetailReturnPage] = useState<Page>('search')
  const [modal, setModal] = useState<Modal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyNow = useRef(false)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const [historyRevision, setHistoryRevision] = useState(0)
  const [printDocument, setPrintDocument] = useState<{ order: Order; kind: DocumentKind } | null>(null)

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
    const clearPrint = () => setPrintDocument(null)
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

  function edit(change: DraftEdit) {
    if (busyNow.current || !current.current) return
    setError(null)
    setNotice(null)
    void dispatch({ kind: 'editDraft', id: current.current.draft.id, edit: change }).catch((reason: unknown) =>
      setError(messageFor(reason))
    )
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

  function print(order: Order, kind: DocumentKind) {
    flushSync(() => {
      if (current.current) setRegister(current.current)
      setPrintDocument({ order, kind })
    })
    window.print()
  }

  function printManually(order: Order, kind: DocumentKind) {
    commit(async () => print(order, kind))
  }

  function openSearch(status: OrderStatusFilter) {
    setSearchStatus(status)
    navigate('search')
  }

  function openWalkIn() {
    commit(async () => {
      if (!current.current) return
      await dispatch({ kind: 'editDraft', id: current.current.draft.id, edit: { kind: 'walkIn' } })
      navigate('checkout')
    })
  }

  function openTel() {
    commit(async () => {
      if (!current.current) return
      await dispatch({ kind: 'editDraft', id: current.current.draft.id, edit: { kind: 'phonePickup' } })
      navigate('customer')
    })
  }

  function openHomePayment() {
    if (!current.current) return
    const pending = current.current.openOrders.find((order) => order.status.kind === 'cardPending')
    if (pending) {
      open({ kind: 'card', order: pending, recovery: true })
      return
    }
    if (current.current.draft.lines.length > 0 && current.current.catalog.taxMilliPercent !== null) {
      open({ kind: 'pay', target: { id: current.current.draft.id, total: current.current.draftTotals.total } })
      return
    }
    openSearch('unpaid')
  }

  function openPayment(order: Order) {
    if (order.status.kind === 'cardPending') open({ kind: 'card', order, recovery: true })
    if (order.status.kind === 'unpaid') open({ kind: 'pay', target: checkoutTarget(order) })
  }

  function openDetail(order: Order, returnTo: Page) {
    setSelectedOrder(order)
    setDetailReturnPage(returnTo)
    navigate('orderDetail')
  }

  function payDraft() {
    const latest = current.current
    if (!latest || !latest.draft.lines.length || latest.catalog.taxMilliPercent === null) return
    open({ kind: 'pay', target: { id: latest.draft.id, total: latest.draftTotals.total } })
  }

  function sendOrder() {
    commit(async () => {
      const latest = current.current
      if (!latest || !latest.draft.lines.length) return
      if (latest.draft.details.kind === 'walkIn') {
        open({ kind: 'pay', target: { id: latest.draft.id, total: latest.draftTotals.total } })
      } else {
        const order = await dispatch({ kind: 'submitPickup', id: latest.draft.id })
        if (!order) return
        setNotice(t.checkout.pickupSaved(order.number))
        print(order, 'kitchen')
      }
    })
  }

  function saveTicket() {
    const latest = current.current
    if (!latest) return
    if (latest.draft.details.kind === 'phonePickup' && latest.draft.lines.length > 0) {
      sendOrder()
    } else {
      showNotice(t.checkout.draftSaved)
    }
  }

  function payCash(target: CheckoutTarget, received: Cents) {
    commit(async () => {
      const order = await dispatch({ kind: 'takeCash', id: target.id, expectedTotal: target.total, received })
      if (order) {
        if (selectedOrder?.id === order.id) setSelectedOrder(order)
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
            onWalkIn={openWalkIn}
            onTel={openTel}
            onSearch={() => openSearch('unpaid')}
            onChangeOrder={() => openSearch('unpaid')}
            onPayment={openHomePayment}
            onReports={() => openSearch('paid')}
            onDataManager={() => navigate('menu')}
            onClear={() => open({ kind: 'clear' })}
            onNotice={showNotice}
          />
        )}

        {page === 'checkout' && (
          <Checkout
            register={register}
            lang={lang}
            busy={busy}
            edit={edit}
            chooseModifiers={(item) => {
              setCondimentItem(item)
              navigate('condiments')
            }}
            openCondiments={() => {
              setCondimentItem(null)
              navigate('condiments')
            }}
            openFunction={() => open({ kind: 'function' })}
            openCustomer={() => navigate('customer')}
            openSearch={() => openSearch('unpaid')}
            openHome={() => navigate('home')}
            openMenu={() => navigate('menu')}
            reset={() => open({ kind: 'clear' })}
            saveTicket={saveTicket}
            sendOrder={sendOrder}
            payTicket={payDraft}
            printTicket={() => showNotice(t.checkout.noTicketToPrint)}
            toggleLang={toggleLang}
            onNotice={showNotice}
          />
        )}

        {page === 'condiments' && (
          <CondimentScreen
            register={register}
            item={condimentItem}
            lang={lang}
            busy={busy}
            error={error}
            edit={edit}
            addWithOptions={(item, options) =>
              commit(async () => {
                await dispatch({
                  kind: 'editDraft',
                  id: register.draft.id,
                  edit: { kind: 'add', itemId: item.id, options }
                })
                setCondimentItem(null)
                navigate('checkout')
              })
            }
            onExit={() => {
              setCondimentItem(null)
              navigate('home')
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
            draft={register.draft}
            lang={lang}
            busy={busy}
            onSaveDetails={(details) =>
              commit(async () => {
                if (register.draft.details.kind === 'walkIn') {
                  await dispatch({ kind: 'editDraft', id: register.draft.id, edit: { kind: 'phonePickup' } })
                }
                await dispatch({ kind: 'editDraft', id: register.draft.id, edit: { kind: 'pickupDetails', ...details } })
              })
            }
            onOrder={(details) =>
              commit(async () => {
                if (register.draft.details.kind === 'walkIn') {
                  await dispatch({ kind: 'editDraft', id: register.draft.id, edit: { kind: 'phonePickup' } })
                }
                await dispatch({ kind: 'editDraft', id: register.draft.id, edit: { kind: 'pickupDetails', ...details } })
                navigate('checkout')
              })
            }
            onViewOrder={(order) => openDetail(order, 'customer')}
            onClose={() => navigate('home')}
            onNotice={showNotice}
          />
        )}

        {page === 'search' && (
          <SearchOrdersScreen
            lang={lang}
            busy={busy}
            refresh={historyRevision}
            initialStatus={searchStatus}
            onSelectOrder={(order) => openDetail(order, 'search')}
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
          />
        </div>

        {modal?.kind === 'function' && (
          <FunctionDialog
            lang={lang}
            busy={busy}
            close={close}
            openCustomer={() => navigate('customer')}
            onNotice={showNotice}
          />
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
                        if (selectedOrder?.id === order.id) setSelectedOrder(order)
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
    </>
  )
}
