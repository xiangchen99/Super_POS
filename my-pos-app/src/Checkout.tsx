import { useState } from 'react'
import Dialog from './Dialog'
import { CashBillIcon, FlagsIcon, PrinterIcon, SaveFloppyIcon } from './Icons'
import type { Cents, Draft, DraftEdit, MenuItem, Register, Totals } from './contracts'
import { REFERENCE_CONDIMENTS, STRINGS, localizedName } from './i18n'
import type { Lang } from './i18n'
import { lineAmount, money } from './register'

export type CheckoutTarget = { id: Draft['id']; total: Cents; number?: number }

interface TicketPanelProps {
  register: Register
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
  register,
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
  const { draft, draftTotals, catalog } = register
  const t = STRINGS[lang].checkout
  const lines = draft.lines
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
        <strong>{draft.details.kind === 'phonePickup' ? t.pickUp : t.walkIn}</strong>
        {draft.details.kind === 'phonePickup' && (draft.details.name || draft.details.phone) && (
          <span className="ticket-customer-tag">
            {draft.details.name} {draft.details.phone}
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
                  <span>{localizedName(line, lang)}</span>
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
          {catalog.taxMilliPercent === null && <span className="ticket-tax-warn">!</span>}
        </div>
        <div className="ticket-totals-grid">
          <div className="ticket-total-cell">
            <span>{t.subTotal}</span>
            <strong>{(draftTotals.subtotal / 100).toFixed(2)}</strong>
          </div>
          <div className="ticket-total-cell">
            <span>{t.tax}</span>
            <strong>{catalog.taxMilliPercent === null ? '—' : (draftTotals.tax / 100).toFixed(2)}</strong>
          </div>
          <div className="ticket-total-cell total-col">
            <span>{t.total}</span>
            <strong>{(draftTotals.total / 100).toFixed(2)}</strong>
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
          <button type="button" className="silver-btn ticket-no-btn" disabled={busy} onClick={() => onNotice(STRINGS[lang].notAvailable('NO.'))}>
            NO.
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
  register: Register
  lang: Lang
  busy: boolean
  edit: (edit: DraftEdit) => void
  chooseModifiers: (item: MenuItem) => void
  openCondiments: () => void
  openFunction: () => void
  openCustomer: () => void
  openSearch: () => void
  openHome: () => void
  openMenu: () => void
  reset: () => void
  saveTicket: () => void
  sendOrder: () => void
  payTicket: () => void
  printTicket: () => void
  toggleLang: () => void
  onNotice: (message: string) => void
}

const ITEMS_PER_PAGE = 20
const QUICK_PER_PAGE = 9
const CATS_PER_PAGE = 14

export default function Checkout({
  register,
  lang,
  busy,
  edit,
  chooseModifiers,
  openCondiments,
  openFunction,
  openCustomer,
  openSearch,
  openHome,
  openMenu,
  reset,
  saveTicket,
  sendOrder,
  payTicket,
  printTicket,
  toggleLang,
  onNotice
}: CheckoutProps) {
  const { catalog, draft } = register
  const t = STRINGS[lang].checkout
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(catalog.categories[0]?.id ?? null)
  const [itemPage, setItemPage] = useState(0)
  const [quickPage, setQuickPage] = useState(0)
  const [catPage, setCatPage] = useState(0)
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null)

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
    if (draft.details.kind === 'walkIn') {
      edit({ kind: 'phonePickup' })
      openCustomer()
    } else {
      openCustomer()
    }
  }

  const notAvailable = (label: string) => onNotice(STRINGS[lang].notAvailable(label))

  return (
    <main className="checkout-pos">
      <TicketPanel
        register={register}
        lang={lang}
        busy={busy}
        selectedLineId={selectedLineId}
        selectLine={setSelectedLineId}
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
          <button type="button" className="silver-btn util-btn" disabled={busy} onClick={() => notAvailable(t.specialCondiment)}>
            {t.specialCondiment}
          </button>
          <button type="button" className="silver-btn util-btn" disabled={busy} onClick={() => notAvailable(t.specialDish)}>
            {t.specialDish}
          </button>
          <button type="button" className="silver-btn util-btn" disabled>
            ------
          </button>
          <button type="button" className="silver-btn util-btn" disabled={busy} onClick={() => notAvailable(t.off10)}>
            {t.off10}
          </button>
          <button type="button" className="silver-btn util-btn" disabled={busy} onClick={() => notAvailable(t.off20)}>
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
          <button type="button" className="silver-btn quick-ctrl" disabled={busy} onClick={() => notAvailable(t.modifyPrice)}>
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
            <button type="button" className="silver-btn action-btn" disabled={busy} onClick={reset}>
              {t.newOrder}
            </button>
            <button type="button" className="silver-btn action-btn" disabled={busy} onClick={() => notAvailable(t.sendPart)}>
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
            disabled={busy || !draft.lines.length || catalog.taxMilliPercent === null}
            onClick={sendOrder}
          >
            <PrinterIcon />
            <span>{t.sendOrder}</span>
          </button>
          <button
            type="button"
            className="green-pay-btn tall-action-btn"
            disabled={busy || !draft.lines.length || catalog.taxMilliPercent === null}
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
  onNotice
}: {
  lang: Lang
  busy: boolean
  close: () => void
  openCustomer: () => void
  onNotice: (message: string) => void
}) {
  const t = STRINGS[lang].fn
  const stub = (label: string) => {
    close()
    onNotice(STRINGS[lang].notAvailable(label))
  }
  const items: { label: string; action: () => void; danger?: boolean; primary?: boolean }[] = [
    { label: t.combineTickets, action: () => stub(t.combineTickets), primary: true },
    { label: t.modifyPrice, action: () => stub(t.modifyPrice) },
    { label: t.changeServer, action: () => stub(t.changeServer) },
    { label: t.splitTicket, action: () => stub(t.splitTicket) },
    { label: t.free, action: () => stub(t.free) },
    { label: t.tip, action: () => stub(t.tip) },
    { label: t.transferDish, action: () => stub(t.transferDish) },
    { label: t.gratuity, action: () => stub(t.gratuity) },
    { label: t.coupon, action: () => stub(t.coupon) },
    { label: t.discount, action: () => stub(t.discount) },
    { label: t.deliveryCharge, action: () => stub(t.deliveryCharge) },
    { label: t.changeGuests, action: () => stub(t.changeGuests) },
    { label: t.detailInfo, action: () => stub(t.detailInfo) },
    { label: t.customerInfo, action: () => { close(); openCustomer() } },
    { label: t.time, action: () => { close(); openCustomer() } },
    { label: t.specialDish, action: () => stub(t.specialDish) },
    { label: t.sendPart, action: () => stub(t.sendPart) },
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
  register: Register
  item: MenuItem | null
  lang: Lang
  busy: boolean
  error: string | null
  edit: (edit: DraftEdit) => void
  addWithOptions: (item: MenuItem, options: string[]) => void
  onExit: () => void
  toggleLang: () => void
  onOrderTypeClick: () => void
  close: () => void
  onNotice: (message: string) => void
}

export function CondimentScreen({
  register,
  item,
  lang,
  busy,
  error,
  edit,
  addWithOptions,
  onExit,
  toggleLang,
  onOrderTypeClick,
  close,
  onNotice
}: CondimentScreenProps) {
  const t = STRINGS[lang].condiments
  const prefixes = [t.with, t.add, t.no, t.less, t.more, t.only, t.switchOpt, t.split]
  const [activePrefix, setActivePrefix] = useState(0)
  const [activeLetter, setActiveLetter] = useState<string | null>(null)
  const [activeGroupId, setActiveGroupId] = useState<string | null>(item?.groups[0]?.id ?? null)
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null)

  const currentGroup = item?.groups.find((group) => group.id === activeGroupId) ?? item?.groups[0] ?? null
  const ready = item ? item.groups.every((group) => !group.required || Boolean(choices[group.id])) : false
  const filteredRef = activeLetter
    ? REFERENCE_CONDIMENTS.filter((c) => c.group === activeLetter)
    : REFERENCE_CONDIMENTS

  const gridSlots = 28
  const paddedOptions = currentGroup
    ? [...currentGroup.options]
    : filteredRef

  return (
    <main className="checkout-pos condiment-pos">
      <TicketPanel
        register={register}
        lang={lang}
        busy={busy}
        selectedLineId={selectedLineId}
        selectLine={setSelectedLineId}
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
                <button type="button" className="silver-btn group-tab active" onClick={() => setActiveLetter(null)}>
                  {t.meatVeg}
                </button>
                <button type="button" className="silver-btn group-tab" onClick={() => onNotice(STRINGS[lang].notAvailable(t.riceLoMein))}>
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
                      onClick={() => onNotice(STRINGS[lang].notAvailable(lang === 'zh' ? cond.zh : cond.label))}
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
              <button type="button" className="silver-btn cond-bottom-btn" onClick={() => onNotice(STRINGS[lang].notAvailable(t.specialCondiment))}>
                {t.specialCondiment}
              </button>
              <button type="button" className="silver-btn cond-bottom-btn" onClick={() => onNotice(STRINGS[lang].notAvailable(t.modifyPrice))}>
                {t.modifyPrice}
              </button>
            </>
          )}
          {UPCHARGES.map((val) => (
            <button
              type="button"
              key={val}
              className="silver-btn cond-price-btn"
              onClick={() => onNotice(STRINGS[lang].notAvailable(`+${val}`))}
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
  return (
    <dl className="total-rows">
      <div>
        <dt>{t.subTotal}</dt>
        <dd>{money(totals.subtotal)}</dd>
      </div>
      <div>
        <dt>{t.tax}</dt>
        <dd>{taxConfigured ? money(totals.tax) : '—'}</dd>
      </div>
      <div className="total">
        <dt>{t.total}</dt>
        <dd>{money(totals.total)}</dd>
      </div>
    </dl>
  )
}
