import { useState } from 'react'
import Dialog from './Dialog'
import { CashBillIcon, FlagsIcon, PrinterIcon, SaveFloppyIcon } from './Icons'
import type { ActiveTicket, Catalog, Cents, Draft, DraftEdit, Line, MenuItem, Totals } from './contracts'
import { REFERENCE_CONDIMENTS, RICE_LOMEIN_CONDIMENTS, STRINGS, localizedName } from './i18n'
import type { Lang } from './i18n'
import { lineAmount, money } from './register'

export type CheckoutTarget = { id: Draft['id']; total: Cents; number?: number }

interface TicketPanelProps {
  ticket: ActiveTicket
  taxConfigured: boolean
  lang: Lang
  busy: boolean
  selectedLineId: string | null
  selectLine: (lineId: string | null) => void
  edit: (edit: DraftEdit) => void
  onExit: () => void
  toggleLang: () => void
  onOrderTypeClick: () => void
  onNotice: (message: string) => void
}

function TicketPanel({
  ticket,
  taxConfigured,
  lang,
  busy,
  selectedLineId,
  selectLine,
  edit,
  onExit,
  toggleLang,
  onOrderTypeClick,
  onNotice
}: TicketPanelProps) {
  const t = STRINGS[lang].checkout
  const lines = ticket.lines
  const activeIndex = lines.findIndex((line) => line.id === selectedLineId)
  const resolvedIndex = activeIndex >= 0 ? activeIndex : lines.length > 0 ? lines.length - 1 : -1
  const activeLine = resolvedIndex >= 0 ? lines[resolvedIndex] : null
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0)

  function moveSelection(delta: number) {
    if (!lines.length) return
    const next = Math.max(0, Math.min(lines.length - 1, resolvedIndex + delta))
    selectLine(lines[next].id)
  }

  function stepQty(delta: number) {
    if (!activeLine) {
      onNotice(t.noSelection)
      return
    }
    edit({ kind: delta > 0 ? 'increase' : 'decrease', lineId: activeLine.id })
  }

  return (
    <aside className="ticket-sidebar" aria-label="Ticket">
      <div className="ticket-order-header">
        <strong>
          {ticket.details.kind === 'phonePickup'
            ? t.pickUp
            : ticket.details.kind === 'delivery'
              ? STRINGS[lang].home.delivery
              : ticket.details.kind === 'dineIn'
                ? `${STRINGS[lang].home.dineIn} ${ticket.details.table} (${ticket.details.guests})`
                : t.walkIn}
          {ticket.number !== null ? ` #${ticket.number}` : ''}
        </strong>
        {(ticket.details.kind === 'phonePickup' || ticket.details.kind === 'delivery') &&
          (ticket.details.name || ticket.details.phone) && (
            <span className="ticket-customer-tag">
              {ticket.details.name} {ticket.details.phone}
            </span>
          )}
      </div>

      <div className="ticket-lines-box">
        {lines.length === 0 ? (
          <div className="ticket-empty-msg">{t.emptyTicket}</div>
        ) : (
          lines.map((line) => {
            const isSelected = activeLine?.id === line.id
            return (
              <button
                type="button"
                key={line.id}
                className={isSelected ? 'ticket-line-row selected' : 'ticket-line-row'}
                onClick={() => selectLine(line.id)}
              >
                <span className="ticket-line-qty">{line.quantity}</span>
                <span className="ticket-line-name">
                  <span>
                    {localizedName(line, lang)}
                    {(line.sentQuantity ?? 0) > 0 && <small className="sent-badge"> {STRINGS[lang].phase1.sentBadge}</small>}
                  </span>
                  {line.modifiers.length > 0 && (
                    <small className="ticket-line-mods">
                      {line.modifiers.map((mod) => localizedName(mod, lang)).join(', ')}
                    </small>
                  )}
                </span>
                <span className="ticket-line-price">{money(lineAmount(line))}</span>
              </button>
            )
          })
        )}
      </div>

      <div className="ticket-summary">
        <div className="ticket-count-row">
          <span>
            {t.itemCount}:{itemCount}
          </span>
          {!taxConfigured && <span className="ticket-tax-warn">!</span>}
        </div>
        {((ticket.totals.discount ?? 0) > 0 || (ticket.totals.deliveryFee ?? 0) > 0 || (ticket.totals.tip ?? 0) > 0) && (
          <div className="ticket-adj-strip">
            {(ticket.totals.discount ?? 0) > 0 && (
              <span>
                {STRINGS[lang].phase1.discountLabel}: −{money(ticket.totals.discount ?? 0)}
              </span>
            )}
            {(ticket.totals.deliveryFee ?? 0) > 0 && (
              <span>
                {STRINGS[lang].phase2.deliveryFeeLabel}: +{money(ticket.totals.deliveryFee ?? 0)}
              </span>
            )}
            {(ticket.totals.tip ?? 0) > 0 && (
              <span>
                {STRINGS[lang].phase1.tipLabel}: +{money(ticket.totals.tip ?? 0)}
              </span>
            )}
          </div>
        )}
        <div className="ticket-totals-grid">
          <div className="ticket-total-cell">
            <span>{t.subTotal}</span>
            <strong>{(ticket.totals.subtotal / 100).toFixed(2)}</strong>
          </div>
          <div className="ticket-total-cell">
            <span>{t.tax}</span>
            <strong>{!taxConfigured ? '—' : (ticket.totals.tax / 100).toFixed(2)}</strong>
          </div>
          <div className="ticket-total-cell total-col">
            <span>{t.total}</span>
            <strong>{(ticket.totals.total / 100).toFixed(2)}</strong>
          </div>
        </div>
      </div>

      <div className="ticket-arrow-bar">
        <button type="button" className="silver-btn arrow-btn" disabled={busy || !lines.length} onClick={() => moveSelection(-1)} aria-label="Previous line">
          ▲
        </button>
        <button type="button" className="silver-btn arrow-btn" disabled={busy || !lines.length} onClick={() => moveSelection(1)} aria-label="Next line">
          ▼
        </button>
        <button type="button" className="silver-btn arrow-btn" disabled={busy || !activeLine} onClick={() => stepQty(1)} aria-label="Increase quantity">
          +
        </button>
        <button type="button" className="silver-btn arrow-btn" disabled={busy || !activeLine} onClick={() => stepQty(-1)} aria-label="Decrease quantity">
          −
        </button>
      </div>

      <div className="ticket-bottom-bar">
        <button
          type="button"
          className="magenta-cancel-btn"
          disabled={busy}
          onClick={onExit}
        >
          {STRINGS[lang].cancel}
        </button>
        <div className="ticket-mid-stack">
          <button
            type="button"
            className="silver-btn ticket-no-btn"
            disabled={busy}
            onClick={() => onNotice(ticket.number !== null ? `#${ticket.number}` : '—')}
          >
            {ticket.number !== null ? `NO.${ticket.number}` : 'NO.'}
          </button>
          <button type="button" className="silver-btn ticket-lang-btn" disabled={busy} onClick={toggleLang}>
            <FlagsIcon compact />
            <span>{t.langToggle}</span>
          </button>
        </div>
        <button type="button" className="silver-btn ticket-type-btn" disabled={busy} onClick={onOrderTypeClick}>
          {t.orderType}
        </button>
      </div>
    </aside>
  )
}

interface CheckoutProps {
  catalog: Catalog
  ticket: ActiveTicket
  lang: Lang
  busy: boolean
  selectedLineId: string | null
  selectLine: (lineId: string | null) => void
  edit: (edit: DraftEdit) => void
  chooseModifiers: (item: MenuItem) => void
  openCondiments: () => void
  openSpecialCondiment: () => void
  openSpecialDish: () => void
  openModifyPrice: () => void
  openFunction: () => void
  openCustomer: () => void
  openSearch: () => void
  openHome: () => void
  openMenu: () => void
  newOrder: () => void
  saveTicket: () => void
  sendOrder: () => void
  sendPart: () => void
  togglePercentOff: (basisPoints: number) => void
  payTicket: () => void
  printTicket: () => void
  toggleLang: () => void
  onNotice: (message: string) => void
}

const ITEMS_PER_PAGE = 20
const QUICK_PER_PAGE = 9
const CATS_PER_PAGE = 14

export default function Checkout({
  catalog,
  ticket,
  lang,
  busy,
  selectedLineId,
  selectLine,
  edit,
  chooseModifiers,
  openCondiments,
  openSpecialCondiment,
  openSpecialDish,
  openModifyPrice,
  openFunction,
  openCustomer,
  openSearch,
  openHome,
  openMenu,
  newOrder,
  saveTicket,
  sendOrder,
  sendPart,
  togglePercentOff,
  payTicket,
  printTicket,
  toggleLang,
  onNotice
}: CheckoutProps) {
  const t = STRINGS[lang].checkout
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(catalog.categories[0]?.id ?? null)
  const [itemPage, setItemPage] = useState(0)
  const [quickPage, setQuickPage] = useState(0)
  const [catPage, setCatPage] = useState(0)
  const off10Active = ticket.discount?.kind === 'percent' && ticket.discount.basisPoints === 1000
  const off20Active = ticket.discount?.kind === 'percent' && ticket.discount.basisPoints === 2000

  const activeCategory = catalog.categories.some((c) => c.id === selectedCategoryId)
    ? selectedCategoryId
    : (catalog.categories[0]?.id ?? null)

  const categoryItems = activeCategory
    ? catalog.items.filter((item) => item.categoryId === activeCategory)
    : catalog.items

  const itemPageCount = Math.max(1, Math.ceil(categoryItems.length / ITEMS_PER_PAGE))
  const safeItemPage = Math.min(itemPage, itemPageCount - 1)
  const visibleItems = categoryItems.slice(safeItemPage * ITEMS_PER_PAGE, (safeItemPage + 1) * ITEMS_PER_PAGE)
  const paddedItems: (MenuItem | null)[] = [...visibleItems]
  while (paddedItems.length < ITEMS_PER_PAGE) paddedItems.push(null)

  const quickItems = catalog.items.filter((item) => item.groups.every((group) => !group.required))
  const quickPageCount = Math.max(1, Math.ceil(quickItems.length / QUICK_PER_PAGE))
  const safeQuickPage = Math.min(quickPage, quickPageCount - 1)
  const visibleQuick = quickItems.slice(safeQuickPage * QUICK_PER_PAGE, (safeQuickPage + 1) * QUICK_PER_PAGE)
  const paddedQuick: (MenuItem | null)[] = [...visibleQuick]
  while (paddedQuick.length < QUICK_PER_PAGE) paddedQuick.push(null)

  const catPageCount = Math.max(1, Math.ceil(catalog.categories.length / CATS_PER_PAGE))
  const safeCatPage = Math.min(catPage, catPageCount - 1)
  const visibleCats = catalog.categories.slice(safeCatPage * CATS_PER_PAGE, (safeCatPage + 1) * CATS_PER_PAGE)
  const paddedCats = [...visibleCats]

  function addItem(item: MenuItem) {
    if (item.soldOut || busy) return
    if (item.groups.length > 0) chooseModifiers(item)
    else edit({ kind: 'add', itemId: item.id, options: [] })
  }

  function handleOrderTypeClick() {
    if (ticket.details.kind === 'walkIn') {
      edit({ kind: 'phonePickup' })
      openCustomer()
    } else {
      openCustomer()
    }
  }

  return (
    <main className="checkout-pos">
      <TicketPanel
        ticket={ticket}
        taxConfigured={catalog.taxMilliPercent !== null}
        lang={lang}
        busy={busy}
        selectedLineId={selectedLineId}
        selectLine={selectLine}
        edit={edit}
        onExit={openHome}
        toggleLang={toggleLang}
        onOrderTypeClick={handleOrderTypeClick}
        onNotice={onNotice}
      />

      <section className="checkout-center">
        {catalog.items.length === 0 ? (
          <div className="checkout-empty-menu">
            <p>{t.emptyMenu}</p>
            <button type="button" className="teal-btn" onClick={openMenu}>
              {t.openMenu}
            </button>
          </div>
        ) : (
          <div className="item-grid-4x5">
            {paddedItems.map((item, index) =>
              item ? (
                <button
                  type="button"
                  key={item.id}
                  className={item.soldOut ? 'orange-item-btn sold-out' : 'orange-item-btn'}
                  disabled={busy || item.soldOut}
                  onClick={() => addItem(item)}
                >
                  <span>{localizedName(item, lang)}</span>
                  {item.soldOut && <small>{t.soldOut}</small>}
                </button>
              ) : (
                <div key={`empty-${index}`} className="orange-item-slot" aria-hidden="true" />
              )
            )}
          </div>
        )}

        <div className="utility-bar-8">
          <button type="button" className="silver-btn util-btn" disabled={busy} onClick={openCondiments}>
            {t.condiment}
          </button>
          <button type="button" className="silver-btn util-btn" disabled={busy} onClick={openSpecialCondiment}>
            {t.specialCondiment}
          </button>
          <button type="button" className="silver-btn util-btn" disabled={busy} onClick={openSpecialDish}>
            {t.specialDish}
          </button>
          <button type="button" className="silver-btn util-btn" disabled>
            ------
          </button>
          <button
            type="button"
            className={off10Active ? 'orange-tab-btn util-btn' : 'silver-btn util-btn'}
            disabled={busy}
            onClick={() => togglePercentOff(1000)}
          >
            {t.off10}
          </button>
          <button
            type="button"
            className={off20Active ? 'orange-tab-btn util-btn' : 'silver-btn util-btn'}
            disabled={busy}
            onClick={() => togglePercentOff(2000)}
          >
            {t.off20}
          </button>
          <button
            type="button"
            className="silver-btn util-btn"
            disabled={busy || safeItemPage === 0}
            onClick={() => setItemPage((p) => Math.max(0, p - 1))}
          >
            {STRINGS[lang].prev}
          </button>
          <button
            type="button"
            className="silver-btn util-btn"
            disabled={busy || safeItemPage >= itemPageCount - 1}
            onClick={() => setItemPage((p) => Math.min(itemPageCount - 1, p + 1))}
          >
            {STRINGS[lang].next}
          </button>
        </div>

        <div className="quick-sides-6x2">
          {paddedQuick.slice(0, 6).map((item, idx) =>
            item ? (
              <button
                type="button"
                key={`q1-${item.id}`}
                className={item.soldOut ? 'teal-btn quick-btn sold-out' : 'teal-btn quick-btn'}
                disabled={busy || item.soldOut}
                onClick={() => addItem(item)}
              >
                {localizedName(item, lang)}
              </button>
            ) : (
              <div key={`qe1-${idx}`} className="teal-slot" aria-hidden="true" />
            )
          )}
          {paddedQuick.slice(6, 9).map((item, idx) =>
            item ? (
              <button
                type="button"
                key={`q2-${item.id}`}
                className={item.soldOut ? 'teal-btn quick-btn sold-out' : 'teal-btn quick-btn'}
                disabled={busy || item.soldOut}
                onClick={() => addItem(item)}
              >
                {localizedName(item, lang)}
              </button>
            ) : (
              <div key={`qe2-${idx}`} className="teal-slot" aria-hidden="true" />
            )
          )}
          <button type="button" className="silver-btn quick-ctrl" disabled={busy} onClick={openModifyPrice}>
            {t.modifyPrice}
          </button>
          <button
            type="button"
            className="silver-btn quick-ctrl"
            disabled={busy || safeQuickPage === 0}
            onClick={() => setQuickPage((p) => Math.max(0, p - 1))}
          >
            {STRINGS[lang].prev}
          </button>
          <button
            type="button"
            className="silver-btn quick-ctrl"
            disabled={busy || safeQuickPage >= quickPageCount - 1}
            onClick={() => setQuickPage((p) => Math.min(quickPageCount - 1, p + 1))}
          >
            {STRINGS[lang].next}
          </button>
        </div>

        <div className="checkout-bottom-bar">
          <div className="checkout-bottom-left">
            <button type="button" className="silver-btn action-btn" disabled={busy} onClick={openFunction}>
              {t.functionBtn}
            </button>
            <button type="button" className="silver-btn action-btn" disabled={busy} onClick={newOrder}>
              {t.newOrder}
            </button>
            <button type="button" className="silver-btn action-btn" disabled={busy} onClick={sendPart}>
              {t.sendPart}
            </button>
            <button type="button" className="red-pos-btn action-btn" disabled={busy} onClick={openHome}>
              {t.saveClose}
            </button>
            <button type="button" className="silver-btn action-btn" disabled={busy} onClick={openSearch}>
              {t.searchOrder}
            </button>
            <button type="button" className="silver-btn action-btn icon-stack" disabled={busy} onClick={saveTicket}>
              <SaveFloppyIcon />
              <span>{t.save}</span>
            </button>
          </div>
          <button type="button" className="silver-btn tall-action-btn" disabled={busy} onClick={printTicket}>
            <PrinterIcon />
            <span>{t.print}</span>
          </button>
          <button
            type="button"
            className="silver-btn tall-action-btn"
            disabled={busy || !ticket.lines.length || catalog.taxMilliPercent === null}
            onClick={sendOrder}
          >
            <PrinterIcon />
            <span>{t.sendOrder}</span>
          </button>
          <button
            type="button"
            className="green-pay-btn tall-action-btn"
            disabled={busy || !ticket.lines.length || catalog.taxMilliPercent === null}
            onClick={payTicket}
          >
            <CashBillIcon wide />
            <span>{t.payment}</span>
          </button>
        </div>
      </section>

      <aside className="category-sidebar" aria-label="Categories">
        <div className="category-grid-2">
          {paddedCats.map((cat) => {
            const isActive = activeCategory === cat.id
            return (
              <button
                type="button"
                key={cat.id}
                className={isActive ? 'cat-btn active' : 'cat-btn'}
                disabled={busy}
                onClick={() => {
                  setSelectedCategoryId(cat.id)
                  setItemPage(0)
                }}
              >
                {localizedName(cat, lang)}
              </button>
            )
          })}
        </div>
        <div className="category-pager">
          <button
            type="button"
            className="silver-btn cat-arrow"
            disabled={busy || safeCatPage === 0}
            onClick={() => setCatPage((p) => Math.max(0, p - 1))}
            aria-label="Previous categories"
          >
            ▲
          </button>
          <button
            type="button"
            className="silver-btn cat-arrow"
            disabled={busy || safeCatPage >= catPageCount - 1}
            onClick={() => setCatPage((p) => Math.min(catPageCount - 1, p + 1))}
            aria-label="Next categories"
          >
            ▼
          </button>
        </div>
      </aside>
    </main>
  )
}

export function FunctionDialog({
  lang,
  busy,
  close,
  openCustomer,
  openCombine,
  openSplit,
  openTransfer,
  openModifyPrice,
  onFreeLine,
  openTip,
  openDiscount,
  openDeliveryFee,
  openGuests,
  openDetailInfo,
  openSpecialDish,
  sendPart,
  onNotice
}: {
  lang: Lang
  busy: boolean
  close: () => void
  openCustomer: () => void
  openCombine: () => void
  openSplit: () => void
  openTransfer: () => void
  openModifyPrice: () => void
  onFreeLine: () => void
  openTip: () => void
  openDiscount: () => void
  openDeliveryFee: () => void
  openGuests: () => void
  openDetailInfo: () => void
  openSpecialDish: () => void
  sendPart: () => void
  onNotice: (message: string) => void
}) {
  const t = STRINGS[lang].fn
  const stub = (label: string) => {
    close()
    onNotice(STRINGS[lang].notAvailable(label))
  }
  const items: { label: string; action: () => void; danger?: boolean; primary?: boolean }[] = [
    { label: t.combineTickets, action: () => { close(); openCombine() }, primary: true },
    { label: t.modifyPrice, action: () => { close(); openModifyPrice() } },
    { label: t.changeServer, action: () => stub(t.changeServer) },
    { label: t.splitTicket, action: () => { close(); openSplit() } },
    { label: t.free, action: () => { close(); onFreeLine() } },
    { label: t.tip, action: () => { close(); openTip() } },
    { label: t.transferDish, action: () => { close(); openTransfer() } },
    { label: t.gratuity, action: () => { close(); openTip() } },
    { label: t.coupon, action: () => { close(); openDiscount() } },
    { label: t.discount, action: () => { close(); openDiscount() } },
    { label: t.deliveryCharge, action: () => { close(); openDeliveryFee() } },
    { label: t.changeGuests, action: () => { close(); openGuests() } },
    { label: t.detailInfo, action: () => { close(); openDetailInfo() } },
    { label: t.customerInfo, action: () => { close(); openCustomer() } },
    { label: t.time, action: () => { close(); openCustomer() } },
    { label: t.specialDish, action: () => { close(); openSpecialDish() } },
    { label: t.sendPart, action: () => { close(); sendPart() } },
    { label: t.close, action: close, danger: true }
  ]

  return (
    <Dialog title={t.title} onClose={close} busy={busy} className="function-dialog">
      <div className="function-grid-3x6">
        {items.map((item) => (
          <button
            type="button"
            key={item.label}
            className={item.danger ? 'silver-btn fn-tile fn-close' : item.primary ? 'silver-btn fn-tile fn-highlight' : 'silver-btn fn-tile'}
            onClick={item.action}
            disabled={busy}
          >
            {item.label}
          </button>
        ))}
      </div>
    </Dialog>
  )
}

const LETTER_GROUPS = ['A B C D E', 'F G H I J', 'K L M N O', 'P Q R S T', 'U V W XYZ']
const UPCHARGES = ['0.5', '1', '1.5', '2', '2.5', '3', '3.5', '0']

interface CondimentScreenProps {
  ticket: ActiveTicket
  taxConfigured: boolean
  item: MenuItem | null
  lang: Lang
  busy: boolean
  error: string | null
  selectedLineId: string | null
  selectLine: (lineId: string | null) => void
  edit: (edit: DraftEdit) => void
  addWithOptions: (item: MenuItem, options: string[]) => void
  openSpecialCondiment: () => void
  openModifyPrice: () => void
  onExit: () => void
  toggleLang: () => void
  onOrderTypeClick: () => void
  close: () => void
  onNotice: (message: string) => void
}

export function CondimentScreen({
  ticket,
  taxConfigured,
  item,
  lang,
  busy,
  error,
  selectedLineId,
  selectLine,
  edit,
  addWithOptions,
  openSpecialCondiment,
  openModifyPrice,
  onExit,
  toggleLang,
  onOrderTypeClick,
  close,
  onNotice
}: CondimentScreenProps) {
  const t = STRINGS[lang].condiments
  const prefixesEn = ['With', 'Add', 'NO', 'Less', 'More', 'Only', 'Switch', 'Split']
  const prefixesZh = ['加', '另加', '不要', '少', '多', '只要', '换', '分开']
  const prefixes = lang === 'zh' ? prefixesZh : prefixesEn
  const [activePrefix, setActivePrefix] = useState(0)
  const [activeLetter, setActiveLetter] = useState<string | null>(null)
  const [activeRefTab, setActiveRefTab] = useState<'meat' | 'rice'>('meat')
  const [upcharge, setUpcharge] = useState<string>('0')
  const [activeGroupId, setActiveGroupId] = useState<string | null>(item?.groups[0]?.id ?? null)
  const [choices, setChoices] = useState<Record<string, string>>({})

  const currentGroup = item?.groups.find((group) => group.id === activeGroupId) ?? item?.groups[0] ?? null
  const ready = item ? item.groups.every((group) => !group.required || Boolean(choices[group.id])) : false
  const refSource = activeRefTab === 'meat' ? REFERENCE_CONDIMENTS : RICE_LOMEIN_CONDIMENTS
  const filteredRef = activeLetter
    ? refSource.filter((c) => c.group === activeLetter)
    : refSource

  const activeLine: Line | undefined =
    ticket.lines.find((line) => line.id === selectedLineId) ?? ticket.lines.at(-1)

  function applyRefCondiment(cond: { label: string; zh: string }) {
    if (!activeLine) {
      onNotice(STRINGS[lang].checkout.noSelection)
      return
    }
    const priceCents = Math.round(Number(upcharge) * 100)
    const name = `${prefixesEn[activePrefix]} ${cond.label}`
    const nameZh = `${prefixesZh[activePrefix]}${cond.zh}`
    edit({ kind: 'addCondiment', lineId: activeLine.id, name, nameZh, price: priceCents })
    setUpcharge('0')
    onNotice(STRINGS[lang].phase1.addedCondiment(lang === 'zh' ? nameZh : name))
  }

  const gridSlots = 28
  const paddedOptions = currentGroup
    ? [...currentGroup.options]
    : filteredRef

  return (
    <main className="checkout-pos condiment-pos">
      <TicketPanel
        ticket={ticket}
        taxConfigured={taxConfigured}
        lang={lang}
        busy={busy}
        selectedLineId={selectedLineId}
        selectLine={selectLine}
        edit={edit}
        onExit={onExit}
        toggleLang={toggleLang}
        onOrderTypeClick={onOrderTypeClick}
        onNotice={onNotice}
      />

      <section className="condiment-right">
        <div className="condiment-prefixes">
          {prefixes.map((label, idx) => (
            <button
              type="button"
              key={label}
              className={idx === activePrefix ? 'orange-tab-btn active' : 'silver-btn prefix-btn'}
              onClick={() => setActivePrefix(idx)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="condiment-main">
          <aside className="condiment-groups-col">
            {item ? (
              item.groups.map((group) => {
                const isSelected = currentGroup?.id === group.id
                const picked = Boolean(choices[group.id])
                return (
                  <button
                    type="button"
                    key={group.id}
                    className={isSelected ? 'silver-btn group-tab active' : 'silver-btn group-tab'}
                    onClick={() => setActiveGroupId(group.id)}
                  >
                    <span>{localizedName(group, lang)}</span>
                    <small className={group.required && !picked ? 'req-dot' : 'opt-dot'}>
                      {group.required ? t.required : t.optional}
                    </small>
                  </button>
                )
              })
            ) : (
              <>
                <button
                  type="button"
                  className={activeRefTab === 'meat' ? 'silver-btn group-tab active' : 'silver-btn group-tab'}
                  onClick={() => { setActiveRefTab('meat'); setActiveLetter(null) }}
                >
                  {t.meatVeg}
                </button>
                <button
                  type="button"
                  className={activeRefTab === 'rice' ? 'silver-btn group-tab active' : 'silver-btn group-tab'}
                  onClick={() => { setActiveRefTab('rice'); setActiveLetter(null) }}
                >
                  {t.riceLoMein}
                </button>
              </>
            )}
          </aside>

          <div className="condiment-grid-wrap">
            <div className="condiment-letters">
              {LETTER_GROUPS.map((group) => (
                <button
                  type="button"
                  key={group}
                  className={activeLetter === group ? 'silver-btn letter-btn active' : 'silver-btn letter-btn'}
                  onClick={() => setActiveLetter((cur) => (cur === group ? null : group))}
                >
                  {group}
                </button>
              ))}
            </div>

            {error && <p className="pos-alert" role="alert">{error}</p>}

            <div className="condiment-grid-5x6">
              {item && currentGroup ? (
                <>
                  {!currentGroup.required && (
                    <button
                      type="button"
                      className={!choices[currentGroup.id] ? 'teal-btn cond-tile chosen' : 'teal-btn cond-tile'}
                      onClick={() => setChoices({ ...choices, [currentGroup.id]: '' })}
                    >
                      {t.noSelection}
                    </button>
                  )}
                  {currentGroup.options.map((opt) => {
                    const selected = choices[currentGroup.id] === opt.id
                    return (
                      <button
                        type="button"
                        key={opt.id}
                        className={selected ? 'teal-btn cond-tile chosen' : 'teal-btn cond-tile'}
                        onClick={() => setChoices({ ...choices, [currentGroup.id]: opt.id })}
                      >
                        <span>{localizedName(opt, lang)}</span>
                        {opt.price > 0 && <small>+{money(opt.price)}</small>}
                      </button>
                    )
                  })}
                  {Array.from({ length: Math.max(0, gridSlots - paddedOptions.length - (currentGroup.required ? 0 : 1)) }).map((_, i) => (
                    <div key={`ce-${i}`} className="teal-slot" aria-hidden="true" />
                  ))}
                </>
              ) : (
                <>
                  {filteredRef.map((cond) => (
                    <button
                      type="button"
                      key={cond.label}
                      className="teal-btn cond-tile"
                      onClick={() => applyRefCondiment(cond)}
                    >
                      {lang === 'zh' ? cond.zh : cond.label}
                    </button>
                  ))}
                  {Array.from({ length: Math.max(0, gridSlots - filteredRef.length) }).map((_, i) => (
                    <div key={`re-${i}`} className="teal-slot" aria-hidden="true" />
                  ))}
                </>
              )}
              <button type="button" className="silver-btn cond-tile" disabled>
                {STRINGS[lang].prev}
              </button>
              <button type="button" className="silver-btn cond-tile" disabled>
                {STRINGS[lang].next}
              </button>
            </div>
          </div>
        </div>

        <div className="condiment-bottom-bar">
          {item ? (
            <button
              type="button"
              className="green-pay-btn cond-add-btn"
              disabled={busy || !ready}
              onClick={() => addWithOptions(item, Object.values(choices).filter(Boolean))}
            >
              {t.addToTicket}: {localizedName(item, lang)}
            </button>
          ) : (
            <>
              <button type="button" className="silver-btn cond-bottom-btn" onClick={openSpecialCondiment}>
                {t.specialCondiment}
              </button>
              <button type="button" className="silver-btn cond-bottom-btn" onClick={openModifyPrice}>
                {t.modifyPrice}
              </button>
            </>
          )}
          {UPCHARGES.map((val) => (
            <button
              type="button"
              key={val}
              className={upcharge === val && val !== '0' ? 'orange-tab-btn cond-price-btn' : 'silver-btn cond-price-btn'}
              onClick={() => setUpcharge(val)}
            >
              {val}
            </button>
          ))}
          <button type="button" className="red-pos-btn cond-close-btn" disabled={busy} onClick={close}>
            {t.close}
          </button>
        </div>
      </section>
    </main>
  )
}

export function TotalRows({ totals, lang, taxConfigured = true }: { totals: Totals; lang: Lang; taxConfigured?: boolean }) {
  const t = STRINGS[lang].checkout
  const p = STRINGS[lang].phase1
  return (
    <dl className="total-rows">
      <div>
        <dt>{t.subTotal}</dt>
        <dd>{money(totals.subtotal)}</dd>
      </div>
      {(totals.discount ?? 0) > 0 && (
        <div>
          <dt>{p.discountLabel}</dt>
          <dd>−{money(totals.discount ?? 0)}</dd>
        </div>
      )}
      <div>
        <dt>{t.tax}</dt>
        <dd>{taxConfigured ? money(totals.tax) : '—'}</dd>
      </div>
      {(totals.deliveryFee ?? 0) > 0 && (
        <div>
          <dt>{STRINGS[lang].phase2.deliveryFeeLabel}</dt>
          <dd>{money(totals.deliveryFee ?? 0)}</dd>
        </div>
      )}
      {(totals.tip ?? 0) > 0 && (
        <div>
          <dt>{p.tipLabel}</dt>
          <dd>{money(totals.tip ?? 0)}</dd>
        </div>
      )}
      <div className="total">
        <dt>{t.total}</dt>
        <dd>{money(totals.total)}</dd>
      </div>
    </dl>
  )
}
