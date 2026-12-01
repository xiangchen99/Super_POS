import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Catalog, Category, MenuItem, ModifierGroup, ModifierOption } from './contracts'
import { messageFor, money, nextId, parseMoney, parseTaxPercent } from './register'

type DraftOption = Omit<ModifierOption, 'price'> & { price: string }
type DraftGroup = Omit<ModifierGroup, 'options'> & { options: DraftOption[] }
type DraftItem = Omit<MenuItem, 'price' | 'groups'> & { price: string; groups: DraftGroup[] }
type MenuDraft = { tax: string; categories: Category[]; items: DraftItem[] }

interface Props {
  catalog: Catalog
  busy: boolean
  path: string
  save: (catalog: Catalog) => void
  backup: () => void
}

const formatAmount = (amount: number): string => (amount / 100).toFixed(2)

function toDraft(catalog: Catalog): MenuDraft {
  return {
    tax: catalog.taxMilliPercent === null ? '' : String(catalog.taxMilliPercent / 1_000),
    categories: catalog.categories,
    items: catalog.items.map((item) => ({
      ...item,
      price: formatAmount(item.price),
      groups: item.groups.map((group) => ({
        ...group,
        options: group.options.map((option) => ({ ...option, price: formatAmount(option.price) }))
      }))
    }))
  }
}

function priceOf(input: string, label: string): number {
  const price = parseMoney(input)
  if (price === null || price > 1_000_000) throw new Error(`Enter a price for ${label} between $0.00 and $10,000.00.`)
  return price
}

function toCatalog(draft: MenuDraft): Catalog {
  const taxMilliPercent = parseTaxPercent(draft.tax)
  if (taxMilliPercent === null || taxMilliPercent > 100_000) {
    throw new Error('Enter a tax rate from 0 to 100 with up to three decimal places.')
  }
  return {
    taxMilliPercent,
    categories: draft.categories.map(({ id, name }) => ({ id, name: name.trim() })),
    items: draft.items.map((item) => ({
      ...item,
      name: item.name.trim(),
      price: priceOf(item.price, item.name || 'the unnamed item'),
      groups: item.groups.map((group) => ({
        ...group,
        name: group.name.trim(),
        options: group.options.map((option) => ({
          ...option,
          name: option.name.trim(),
          price: priceOf(option.price, option.name || 'the unnamed option')
        }))
      }))
    }))
  }
}

export default function MenuEditor({ catalog, busy, save, backup, path }: Props) {
  const [draft, setDraft] = useState(() => toDraft(catalog))
  const [itemId, setItemId] = useState<string | null>(null)
  const [categoryId, setCategoryId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const item = draft.items.find(({ id }) => id === itemId)
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(catalog))

  function saveMenu(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      const next = toCatalog(draft)
      setDraft(toDraft(next))
      save(next)
    } catch (reason) {
      setError(messageFor(reason))
    }
  }

  function updateItem(change: Partial<DraftItem>) {
    setDraft({ ...draft, items: draft.items.map((entry) => entry.id === itemId ? { ...entry, ...change } : entry) })
  }

  function createItem() {
    const category = draft.categories.find(({ id }) => id === categoryId) ?? draft.categories[0]
    if (!category) return
    const newItem: DraftItem = {
      id: nextId(), categoryId: category.id, name: '', price: '0.00', taxable: true, soldOut: false, groups: []
    }
    setDraft({ ...draft, items: [...draft.items, newItem] })
    setItemId(newItem.id)
  }

  return (
    <main className="menu-editor">
      <form onSubmit={saveMenu}>
        <div className="page-heading editor-heading">
          <h1>Menu setup</h1>
          <div className="editor-toolbar">
            {dirty && <span className="muted">Unsaved changes</span>}
            <button type="button" disabled={!dirty || busy} onClick={() => { setDraft(toDraft(catalog)); setError(null) }}>Discard edits</button>
            <button type="submit" className="primary" disabled={!dirty || busy}>Save menu</button>
          </div>
        </div>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="setup-layout">
          <section className="setup-panel" aria-label="Categories and tax">
            <h2>Categories</h2>
            <div className="category-editor">
              {draft.categories.map((category, index) => (
                <div className="field-row" key={category.id}>
                  <input aria-label={`Category ${index + 1} name`} maxLength={80} required value={category.name}
                    onChange={(event) => setDraft({
                      ...draft,
                      categories: draft.categories.map((entry) => entry.id === category.id ? { ...entry, name: event.target.value } : entry)
                    })} />
                  <button type="button" disabled={draft.items.some((entry) => entry.categoryId === category.id)}
                    aria-label={`Remove category ${category.name || index + 1}`}
                    onClick={() => {
                      setDraft({ ...draft, categories: draft.categories.filter(({ id }) => id !== category.id) })
                      if (category.id === categoryId) setCategoryId('')
                    }}>×</button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setDraft({
              ...draft, categories: [...draft.categories, { id: nextId(), name: '' }]
            })}>Add category</button>
            <label className="tax-field">Store tax rate (%)
              <input type="text" value={draft.tax} onChange={(event) => setDraft({ ...draft, tax: event.target.value })}
                inputMode="decimal" placeholder="0.00" />
            </label>
            {catalog.taxMilliPercent === null && <p className="muted">Set the rate before taking live orders. Enter 0 if no tax applies.</p>}
          </section>

          <section className="setup-panel" aria-label="Menu items">
            <div className="section-heading"><h2>Items</h2>
              <button type="button" onClick={createItem} disabled={!draft.categories.length}>Add item</button>
            </div>
            <label>Filter by category
              <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">All categories</option>
                {draft.categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name || 'Untitled category'}</option>)}
              </select>
            </label>
            <div className="editor-item-list">
              {draft.items.filter((entry) => !categoryId || categoryId === entry.categoryId)
                .map((entry) => (
                  <button type="button" key={entry.id} aria-pressed={entry.id === itemId} onClick={() => setItemId(entry.id)}>
                    <span>{entry.name || 'New item'}{entry.soldOut && <small>Sold out</small>}</span>
                    <strong>{money(parseMoney(entry.price) ?? 0)}</strong>
                  </button>
                ))}
            </div>
            {!draft.items.length && <p className="muted">Add a category, then add your first item.</p>}
          </section>

          <section className="setup-panel item-editor" aria-label="Edit item">
            {item ? <ItemEditor key={item.id} item={item} categories={draft.categories} update={updateItem} /> : (
              <><h2>Edit item</h2><p className="muted">Select an item to edit its price, availability, and modifiers.</p></>
            )}
          </section>
        </div>
      </form>
      <section className="setup-panel backup-panel" aria-label="Register backup">
        <div>
          <h2>Register backup</h2>
          <p className="muted">Save a copy of the menu, current ticket, and order history.</p>
          <p className="database-path">{path}</p>
        </div>
        <button type="button" disabled={busy} onClick={backup}>Save backup…</button>
      </section>
    </main>
  )
}

function ItemEditor({ item, categories, update }: { item: DraftItem; categories: Category[]; update: (change: Partial<DraftItem>) => void }) {
  function updateGroup(groupId: string, change: Partial<DraftGroup>) {
    update({
      groups: item.groups.map((group) => group.id === groupId ? { ...group, ...change } : group)
    })
  }

  return (
    <>
      <h2>{item.name || 'New item'}</h2>
      <div className="item-fields">
        <label>Item name<input required maxLength={80} value={item.name} onChange={(event) => update({ name: event.target.value })} /></label>
        <div className="inline-fields">
          <label>Category<select value={item.categoryId} onChange={(event) => update({ categoryId: event.target.value })}>
            {categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name || 'Untitled category'}</option>)}
          </select></label>
          <label>Price ($)<input value={item.price} inputMode="decimal" onChange={(event) => update({ price: event.target.value })} /></label>
        </div>
        <div className="inline-checks">
          <label><input type="checkbox" checked={item.taxable} onChange={(event) => update({ taxable: event.target.checked })} /> Taxable</label>
          <label><input type="checkbox" checked={item.soldOut} onChange={(event) => update({ soldOut: event.target.checked })} /> Sold out</label>
        </div>
        <h3>Modifiers</h3>
        {item.groups.map((group, index) => (
          <fieldset key={group.id} className="editor-modifiers">
            <legend>{group.name || `Group ${index + 1}`}</legend>
            <label>Group name<input required maxLength={80} value={group.name} onChange={(event) => updateGroup(group.id, { name: event.target.value })} /></label>
            <label className="checkbox-line">
              <input type="checkbox" checked={group.required} onChange={(event) => updateGroup(group.id, { required: event.target.checked })} />
              Require one option
            </label>
            {group.options.map((option) => (
              <div className="option-editor" key={option.id}>
                <label>Option name<input required maxLength={80} value={option.name} onChange={(event) => {
                  const name = event.target.value
                  updateGroup(group.id, { options: group.options.map((entry) => entry.id === option.id ? { ...entry, name } : entry) })
                }} /></label>
                <label>Add ($)<input value={option.price} inputMode="decimal" onChange={(event) => {
                  const price = event.target.value
                  updateGroup(group.id, { options: group.options.map((entry) => entry.id === option.id ? { ...entry, price } : entry) })
                }} /></label>
                <button type="button" aria-label={`Remove option ${option.name}`} disabled={group.options.length === 1}
                  onClick={() => updateGroup(group.id, { options: group.options.filter(({ id }) => id !== option.id) })}>×</button>
              </div>
            ))}
            <div className="editor-toolbar">
              <button type="button" onClick={() => updateGroup(group.id, {
                options: [...group.options, { id: nextId(), name: '', price: '0.00' }]
              })}>Add option</button>
              <button type="button" className="text-button" onClick={() => update({
                groups: item.groups.filter(({ id }) => id !== group.id)
              })}>Remove group</button>
            </div>
          </fieldset>
        ))}
        <button type="button" disabled={item.groups.length >= 10} onClick={() => update({
          groups: [...item.groups, {
            id: nextId(), name: '', required: false, options: [{ id: nextId(), name: '', price: '0.00' }]
          }]
        })}>Add modifier group</button>
      </div>
    </>
  )
}
