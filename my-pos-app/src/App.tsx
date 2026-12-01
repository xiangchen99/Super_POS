import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import mark from '../src-tauri/icons/icon.png'
import Checkout, { ModifierDialog } from './Checkout'
import type { CheckoutTarget } from './Checkout'
import Dialog from './Dialog'
import MenuEditor from './MenuEditor'
import { OrderHistory, PickupQueue, PrintDocument } from './Orders'
import { CardDialog, PaymentDialog, SaleDialog } from './Payment'
import type { DocumentKind } from './Payment'
import type { Action, Catalog, Cents, DraftEdit, MenuItem, Order, Register } from './contracts'
import { applyAction, backUp, messageFor, nextId, registerIsDemo, registerPath, registerView } from './register'

type Page = 'checkout' | 'pickups' | 'orders' | 'menu'
type Modal =
  | { kind: 'modifiers'; item: MenuItem }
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
  const [page, setPage] = useState<Page>('checkout')
  const [modal, setModal] = useState<Modal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyNow = useRef(false)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const [historyRevision, setHistoryRevision] = useState(0)
  const [printDocument, setPrintDocument] = useState<{ order: Order; kind: DocumentKind } | null>(null)

  function updateRegister(next: Register) {
    current.current = next
    setRegister(next)
  }

  async function loadRegister() {
    setError(null)
    try {
      const [initial, isDemo, dataPath] = await Promise.all([registerView(), registerIsDemo(), registerPath()])
      setDemo(isDemo)
      setPath(dataPath)
      updateRegister(initial)
      const pending = initial.openOrders.find((order) => order.status.kind === 'cardPending')
      if (pending) setModal({ kind: 'card', order: pending, recovery: true })
    } catch (reason) {
      setError(messageFor(reason))
    }
  }

  useEffect(() => { void loadRegister() }, [])

  useEffect(() => {
    const clearPrint = () => setPrintDocument(null)
    window.addEventListener('afterprint', clearPrint)
    return () => window.removeEventListener('afterprint', clearPrint)
  }, [])

  function dispatch(action: Action) {
    const result = queue.current.then(async () => {
      const result = await applyAction(action)
      updateRegister(result.register)
      if (result.order) setHistoryRevision((revision) => revision + 1)
      return result.order
    })
    queue.current = result.then(() => undefined, () => undefined)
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
    void dispatch({ kind: 'editDraft', id: current.current.draft.id, edit: change })
      .catch((reason: unknown) => setError(messageFor(reason)))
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

  function finish() {
    commit(async () => {
      const latest = current.current
      if (!latest || !latest.draft.lines.length) return
      const { draft, draftTotals } = latest
      if (draft.details.kind === 'walkIn') {
        open({ kind: 'pay', target: { id: draft.id, total: draftTotals.total } })
      } else {
        const order = await dispatch({ kind: 'submitPickup', id: draft.id })
        if (!order) return
        setNotice(`Pickup #${order.number} saved. Reprint the kitchen ticket from Pickups.`)
        print(order, 'kitchen')
      }
    })
  }

  function openPayment(order: Order) {
    if (order.status.kind === 'cardPending') open({ kind: 'card', order, recovery: true })
    if (order.status.kind === 'unpaid') open({ kind: 'pay', target: checkoutTarget(order) })
  }

  function payCash(target: CheckoutTarget, received: Cents) {
    commit(async () => {
      const order = await dispatch({ kind: 'takeCash', id: target.id, expectedTotal: target.total, received })
      if (order) open({ kind: 'sale', order })
    })
  }

  function beginCard(target: CheckoutTarget) {
    commit(async () => {
      const order = await dispatch({ kind: 'beginCard', id: target.id, expectedTotal: target.total, attemptId: nextId() })
      if (order) open({ kind: 'card', order, recovery: false })
    })
  }

  function resolveCard(order: Order, approved: boolean) {
    if (order.status.kind !== 'cardPending') return
    const attemptId = order.status.attemptId
    commit(async () => {
      const resolved = await dispatch({ kind: 'resolveCard', id: order.id, attemptId, approved })
      if (resolved) open(approved ? { kind: 'sale', order: resolved } : { kind: 'pay', target: checkoutTarget(resolved) })
    })
  }

  function saveMenu(catalog: Catalog) {
    commit(async () => {
      await dispatch({ kind: 'saveCatalog', catalog })
      setNotice('Menu saved.')
    })
  }

  function backup() {
    commit(async () => {
      if (await backUp()) setNotice('Register backup saved.')
    })
  }

  if (!register) {
    return (
      <main className="start-screen">
        <img src={mark} alt="" />
        <h1>Golden Dragon POS</h1>
        {error
          ? <><p role="alert">{error}</p><button type="button" onClick={() => void loadRegister()}>Retry</button></>
          : <p role="status">Opening the register…</p>}
      </main>
    )
  }

  const pickupCount = register.openOrders.filter((order) => order.ticket.details.kind === 'phonePickup').length
  const pending = register.openOrders.find((order) => order.status.kind === 'cardPending')
  const navigation: [Page, string][] = [['checkout', 'Checkout'], ['pickups', 'Pickups'], ['orders', 'Orders'], ['menu', 'Menu']]
  const orderActions = { busy, pay: openPayment, print: printManually, cancel: (order: Order) => open({ kind: 'cancel', order }) }
  const dialogProps = { busy, error, close }

  return (
    <>
      <div className="app">
        <header className="topbar">
          <div className="topbar-content">
            <div className="brand"><img src={mark} alt="" /><span>Golden Dragon</span></div>
            <nav aria-label="Register">
              {navigation.map(([id, label]) => (
                <button type="button" key={id} aria-current={page === id ? 'page' : undefined}
                  onClick={() => navigate(id)} disabled={busy}>
                  {label}
                  {id === 'pickups' && pickupCount > 0 && <span className="pickup-count">{pickupCount}</span>}
                </button>
              ))}
            </nav>
            {demo && <span className="demo-label">Demo register</span>}
          </div>
        </header>

        {(pending || (error && !modal) || notice) && (
          <div className="messages">
            {pending && (
              <div className="pending-banner">
                <span>Card payment pending on order #{pending.number}.</span>
                <button type="button" onClick={() => openPayment(pending)} disabled={busy}>Check payment</button>
              </div>
            )}
            {error && !modal && <p className="alert" role="alert">{error}</p>}
            {notice && <p className="notice" role="status">{notice}</p>}
          </div>
        )}

        {page === 'checkout' && <Checkout register={register} busy={busy} edit={edit}
          chooseModifiers={(item) => open({ kind: 'modifiers', item })} reset={() => open({ kind: 'clear' })}
          finish={finish} openMenu={() => navigate('menu')} />}
        {page === 'pickups' && <PickupQueue orders={register.openOrders} {...orderActions} />}
        {page === 'orders' && <OrderHistory refresh={historyRevision} {...orderActions} />}
        <div className="menu-page" hidden={page !== 'menu'}>
          <MenuEditor catalog={register.catalog} busy={busy} path={path} save={saveMenu} backup={backup} />
        </div>

        {modal?.kind === 'modifiers' && (
          <ModifierDialog item={modal.item} {...dialogProps} add={(options) => commit(async () => {
            await dispatch({
              kind: 'editDraft', id: register.draft.id, edit: { kind: 'add', itemId: modal.item.id, options }
            })
            close()
          })} />
        )}
        {modal?.kind === 'pay' && (
          <PaymentDialog key={modal.target.id} target={modal.target} {...dialogProps}
            takeCash={(received) => payCash(modal.target, received)} beginCard={() => beginCard(modal.target)}
            cardUnavailable={pending !== undefined} />
        )}
        {modal?.kind === 'card' && (
          <CardDialog order={modal.order} recovery={modal.recovery} {...dialogProps}
            resolve={(approved) => resolveCard(modal.order, approved)} />
        )}
        {modal?.kind === 'sale' && <SaleDialog order={modal.order} print={printManually} {...dialogProps} />}
        {modal?.kind === 'clear' && (
          <Dialog title="Clear this ticket?" onClose={close} busy={busy} error={error}>
            <div className="dialog-body">
              <p>This removes the items and pickup details from the current ticket.</p>
              <div className="dialog-actions">
                <button type="button" data-autofocus onClick={close} disabled={busy}>Keep ticket</button>
                <button type="button" className="primary" disabled={busy} onClick={() => commit(async () => {
                  await dispatch({ kind: 'resetDraft', id: register.draft.id })
                  close()
                })}>Clear ticket</button>
              </div>
            </div>
          </Dialog>
        )}
        {modal?.kind === 'cancel' && (
          <Dialog title={`Cancel order #${modal.order.number}?`} onClose={close} busy={busy} error={error}>
            <div className="dialog-body">
              <p>{modal.order.ticket.details.kind === 'phonePickup'
                ? 'Tell the kitchen if it already has the printed ticket.'
                : 'The unpaid order will stay in Orders as cancelled.'}</p>
              <div className="dialog-actions">
                <button type="button" data-autofocus onClick={close} disabled={busy}>Keep order</button>
                <button type="button" className="primary" disabled={busy} onClick={() => commit(async () => {
                  const order = await dispatch({ kind: 'cancelOrder', id: modal.order.id })
                  close()
                  if (order) setNotice(`Order #${order.number} cancelled.`)
                })}>Cancel order</button>
              </div>
            </div>
          </Dialog>
        )}
      </div>
      {printDocument && <PrintDocument {...printDocument} demo={demo} />}
    </>
  )
}
