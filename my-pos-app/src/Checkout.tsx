import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Dialog from './Dialog'
import type { Cents, Draft, DraftEdit, MenuItem, PickupDetails, Register, Totals } from './contracts'
import { lineAmount, money, toLocalInput } from './register'

interface CheckoutProps {
  register: Register
  busy: boolean
  edit: (edit: DraftEdit) => void
  chooseModifiers: (item: MenuItem) => void
  reset: () => void
  finish: () => void
  openMenu: () => void
}

export default function Checkout({ register, busy, edit, chooseModifiers, reset, finish, openMenu }: CheckoutProps) {
  const [category, setCategory] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const { catalog, draft, draftTotals } = register
  const section = catalog.categories.some(({ id }) => category === id) ? category : null
  const text = query.trim().toLocaleLowerCase()
  const items = catalog.items.filter((item) => {
    if (text) return item.name.toLocaleLowerCase().includes(text)
    return section === null || item.categoryId === section
  })

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key === 'F2' && !document.querySelector('dialog[open]')) {
        event.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  function add(item: MenuItem) {
    if (item.soldOut || busy) return
    if (item.groups.length) chooseModifiers(item)
    else edit({ kind: 'add', itemId: item.id, options: [] })
  }

  return (
    <main className="checkout-layout">
      <section className="catalog-panel" aria-labelledby="menu-heading">
        <div className="page-heading">
          <h1 id="menu-heading">Take an order</h1>
          <label className="search">
            <span className="search-icon" aria-hidden="true" />
            <input ref={search} type="search" aria-label="Search menu" placeholder="Search menu"
              value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => {
                if (event.key === 'Enter' && items.length === 1) add(items[0])
              }} />
            {!query && <kbd>F2</kbd>}
          </label>
        </div>
        {catalog.items.length ? (
          <>
            <div className="categories" aria-label="Menu categories">
              <button type="button" aria-pressed={section === null && !text} onClick={() => { setCategory(null); setQuery('') }}>All items</button>
              {catalog.categories.map(({ id, name }) => (
                <button type="button" key={id} aria-pressed={section === id && !text}
                  onClick={() => { setCategory(id); setQuery('') }}>{name}</button>
              ))}
            </div>
            {items.length ? (
              <div className="item-grid">
                {items.map((item) => (
                  <button type="button" className="menu-card" key={item.id} disabled={item.soldOut || busy}
                    data-sold-out={item.soldOut || undefined} onClick={() => add(item)}>
                    <span className="item-name">{item.name}</span>
                    <span className="item-footer">
                      <span>{money(item.price)}</span>
                      <span className={item.soldOut ? 'item-note sold-out' : 'item-note'}>
                        {item.soldOut ? 'Sold out' : item.groups.length > 0 ? 'Options' : '+'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : <p className="empty-state">{text ? 'No items match your search.' : 'This category has no items yet.'}</p>}
          </>
        ) : (
          <div className="empty-state">
            <p>Add categories and items to start taking orders.</p>
            <button type="button" onClick={openMenu}>Set up menu</button>
          </div>
        )}
      </section>

      <section className="ticket-panel" aria-labelledby="ticket-heading">
        <div className="ticket-heading">
          <h2 id="ticket-heading">Current ticket</h2>
          <button type="button" className="text-button" onClick={reset}
            disabled={busy || (!draft.lines.length && draft.details.kind === 'walkIn')}>Clear</button>
        </div>
        <div className="mode-switch" aria-label="Order type">
          <button type="button" aria-pressed={draft.details.kind === 'walkIn'} onClick={() => edit({ kind: 'walkIn' })} disabled={busy}>Walk-in</button>
          <button type="button" aria-pressed={draft.details.kind === 'phonePickup'} onClick={() => edit({ kind: 'phonePickup' })} disabled={busy}>Phone pickup</button>
        </div>
        {draft.details.kind === 'phonePickup' &&
          <PickupFields key={draft.id} details={draft.details} edit={edit} busy={busy} />}
        <div className="cart-lines">
          {draft.lines.length ? draft.lines.map((line) => (
            <div className="cart-line" key={line.id}>
              <div className="cart-title"><strong>{line.name}</strong><strong>{money(lineAmount(line))}</strong></div>
              {line.modifiers.length > 0 && <p className="muted">{line.modifiers.map(({ name }) => name).join(', ')}</p>}
              <div className="cart-actions">
                <div className="stepper">
                  <button type="button" aria-label={`Decrease ${line.name} quantity`} disabled={busy}
                    onClick={() => edit({ kind: 'decrease', lineId: line.id })}>−</button>
                  <span aria-label={`Quantity ${line.quantity}`}>{line.quantity}</span>
                  <button type="button" aria-label={`Increase ${line.name} quantity`} disabled={busy}
                    onClick={() => edit({ kind: 'increase', lineId: line.id })}>+</button>
                </div>
                <button type="button" className="text-button remove" disabled={busy}
                  aria-label={`Remove ${line.name}`} onClick={() => edit({ kind: 'remove', lineId: line.id })}>Remove</button>
              </div>
            </div>
          )) : (
            <div className="empty-cart">
              <span className="empty-ticket-icon" aria-hidden="true" />
              <strong>This ticket is empty</strong>
              <p>Choose a menu item to add it here.</p>
            </div>
          )}
        </div>
        <div className="ticket-footer">
          <TotalRows totals={draftTotals} taxConfigured={catalog.taxMilliPercent !== null} />
          {catalog.taxMilliPercent === null && draft.lines.length > 0 && (
            <button type="button" className="text-button" onClick={openMenu}>Set a tax rate in Menu before checkout.</button>
          )}
          <button type="button" className="primary finish-button" disabled={busy || !draft.lines.length || catalog.taxMilliPercent === null}
            onClick={finish}>
            <span>{draft.details.kind === 'phonePickup' ? 'Send to kitchen' : 'Take payment'}</span>
            <strong>{money(draftTotals.total)}</strong>
          </button>
        </div>
      </section>
    </main>
  )
}

function PickupFields({ details, edit, busy }: { details: PickupDetails; edit: CheckoutProps['edit']; busy: boolean }) {
  const [fields, setFields] = useState(details)

  function update(change: Partial<PickupDetails>) {
    const next = { ...fields, ...change }
    setFields(next)
    edit({ kind: 'pickupDetails', name: next.name, phone: next.phone, promisedAt: next.promisedAt })
  }

  return (
    <div className="pickup-fields">
      <label>Pickup name<input value={fields.name} maxLength={80}
        onChange={(event) => update({ name: event.target.value })} disabled={busy} /></label>
      <label>Callback number<input type="tel" value={fields.phone} maxLength={40}
        onChange={(event) => update({ phone: event.target.value })} disabled={busy} /></label>
      <label className="promised">Promised pickup <span className="muted">(optional)</span>
        <input type="datetime-local" value={toLocalInput(fields.promisedAt)}
          onChange={(event) => {
            const date = event.target.value ? new Date(event.target.value) : null
            if (date === null || Number.isFinite(date.getTime())) update({ promisedAt: date?.toISOString() ?? null })
          }} disabled={busy} />
      </label>
    </div>
  )
}

export function TotalRows({ totals, taxConfigured = true }: { totals: Totals; taxConfigured?: boolean }) {
  return (
    <dl className="total-rows">
      <div><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div>
      <div><dt>Tax</dt><dd>{taxConfigured ? money(totals.tax) : '—'}</dd></div>
      <div className="total"><dt>Total</dt><dd>{money(totals.total)}</dd></div>
    </dl>
  )
}

export function ModifierDialog({ item, busy, error, close, add }: {
  item: MenuItem; busy: boolean; error: string | null; close: () => void; add: (options: string[]) => void
}) {
  const [choices, setChoices] = useState<Record<string, string>>({})
  const ready = item.groups.every((group) => !group.required || choices[group.id])
  const price: Cents = item.groups.reduce(
    (total, group) => total + (group.options.find((option) => option.id === choices[group.id])?.price ?? 0),
    item.price
  )

  function submit(event: FormEvent) {
    event.preventDefault()
    if (ready) add(Object.values(choices).filter(Boolean))
  }

  return (
    <Dialog title={item.name} onClose={close} busy={busy} error={error}>
      <form className="dialog-body" onSubmit={submit}>
        {item.groups.map((group, index) => (
          <fieldset key={group.id} className="modifier-group">
            <legend>{group.name} <span className="muted">{group.required ? 'Required' : 'Optional'}</span></legend>
            {!group.required && (
              <label className="modifier-option">
                <input type="radio" name={group.id} value="" checked={!choices[group.id]}
                  onChange={() => setChoices({ ...choices, [group.id]: '' })} />
                <span>No selection</span>
              </label>
            )}
            {group.options.map((option, optionIndex) => (
              <label className="modifier-option" key={option.id}>
                <input type="radio" name={group.id} value={option.id} checked={choices[group.id] === option.id}
                  data-autofocus={index === 0 && optionIndex === 0 ? true : undefined}
                  onChange={() => setChoices({ ...choices, [group.id]: option.id })} />
                <span>{option.name}</span>
                {option.price > 0 && <span className="muted">+{money(option.price)}</span>}
              </label>
            ))}
          </fieldset>
        ))}
        <button type="submit" className="primary wide" disabled={busy || !ready}>Add to ticket · {money(price)}</button>
      </form>
    </Dialog>
  )
}

export type CheckoutTarget = { id: Draft['id']; total: Cents; number?: number }
