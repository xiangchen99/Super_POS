import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Catalog, Category, MenuItem, ModifierGroup, ModifierOption, PrinterSettings } from './contracts'
import { STRINGS, localizedName } from './i18n'
import type { Lang } from './i18n'
import { listPrinters, messageFor, money, nextId, openCashDrawer, parseMoney, parseTaxPercent, testPrinter } from './register'
import { UpdaterNotConfiguredError, checkForUpdate } from './updater'
import type { AvailableUpdate } from './updater'

type DraftOption = Omit<ModifierOption, 'price'> & { price: string }
type DraftGroup = Omit<ModifierGroup, 'options'> & { options: DraftOption[] }
type DraftItem = Omit<MenuItem, 'price' | 'groups'> & { price: string; groups: DraftGroup[] }
type MenuDraft = { tax: string; categories: Category[]; items: DraftItem[]; printers: PrinterSettings }

const emptyPrinters = (): PrinterSettings => ({ receiptPrinter: '', kitchenPrinter: '', autoOpenDrawerOnCash: false })

interface Props {
  catalog: Catalog
  lang: Lang
  busy: boolean
  path: string
  version: string
  hasPendingCard: boolean
  save: (catalog: Catalog) => void
  backup: () => void
  close: () => void
  onNotice: (message: string) => void
}

const formatAmount = (amount: number): string => (amount / 100).toFixed(2)
const optionalZh = (value?: string): string | undefined => {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

function toDraft(catalog: Catalog): MenuDraft {
  return {
    tax: catalog.taxMilliPercent === null ? '' : String(catalog.taxMilliPercent / 1_000),
    printers: { ...emptyPrinters(), ...(catalog.printers ?? {}) },
    categories: catalog.categories.map((cat) => ({ ...cat, nameZh: cat.nameZh ?? '' })),
    items: catalog.items.map((item) => ({
      ...item,
      nameZh: item.nameZh ?? '',
      price: formatAmount(item.price),
      groups: item.groups.map((group) => ({
        ...group,
        nameZh: group.nameZh ?? '',
        options: group.options.map((option) => ({
          ...option,
          nameZh: option.nameZh ?? '',
          price: formatAmount(option.price)
        }))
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
    printers: {
      receiptPrinter: draft.printers.receiptPrinter.trim(),
      kitchenPrinter: draft.printers.kitchenPrinter.trim(),
      autoOpenDrawerOnCash: draft.printers.autoOpenDrawerOnCash
    },
    categories: draft.categories.map(({ id, name, nameZh }) => ({
      id,
      name: name.trim(),
      nameZh: optionalZh(nameZh)
    })),
    items: draft.items.map((item) => ({
      id: item.id,
      categoryId: item.categoryId,
      name: item.name.trim(),
      nameZh: optionalZh(item.nameZh),
      price: priceOf(item.price, item.name || 'the unnamed item'),
      taxable: item.taxable,
      soldOut: item.soldOut,
      groups: item.groups.map((group) => ({
        id: group.id,
        name: group.name.trim(),
        nameZh: optionalZh(group.nameZh),
        required: group.required,
        options: group.options.map((option) => ({
          id: option.id,
          name: option.name.trim(),
          nameZh: optionalZh(option.nameZh),
          price: priceOf(option.price, option.name || 'the unnamed option')
        }))
      }))
    }))
  }
}

export default function MenuEditor({ catalog, lang, busy, save, backup, close, path, version, hasPendingCard, onNotice }: Props) {
  const t = STRINGS[lang].menu
  const u = STRINGS[lang].updates
  const p4 = STRINGS[lang].phase4
  const [draft, setDraft] = useState(() => toDraft(catalog))
  const [itemId, setItemId] = useState<string | null>(null)
  const [categoryId, setCategoryId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [detectedPrinters, setDetectedPrinters] = useState<string[] | null>(null)
  const [printerBusy, setPrinterBusy] = useState(false)
  const [printerMessage, setPrinterMessage] = useState<string | null>(null)
  const [printerError, setPrinterError] = useState<string | null>(null)
  const [updateState, setUpdateState] = useState<
    | { kind: 'idle' }
    | { kind: 'checking' }
    | { kind: 'upToDate' }
    | { kind: 'available'; update: AvailableUpdate }
    | { kind: 'working'; stage: 'backingUp' | 'downloading' | 'installing'; percent: number | null }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' })
  const item = draft.items.find(({ id }) => id === itemId)
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(catalog))
  const updateBusy = updateState.kind === 'checking' || updateState.kind === 'working'

  async function handleCheckUpdate() {
    setUpdateState({ kind: 'checking' })
    try {
      const available = await checkForUpdate()
      setUpdateState(available ? { kind: 'available', update: available } : { kind: 'upToDate' })
    } catch (reason) {
      setUpdateState({
        kind: 'error',
        message: reason instanceof UpdaterNotConfiguredError ? u.notConfigured : messageFor(reason)
      })
    }
  }

  async function handleInstallUpdate(update: AvailableUpdate) {
    if (hasPendingCard) {
      setUpdateState({ kind: 'error', message: u.blockedPendingCard })
      return
    }
    setUpdateState({ kind: 'working', stage: 'backingUp', percent: null })
    try {
      await update.install((stage, percent) => setUpdateState({ kind: 'working', stage, percent }))
    } catch (reason) {
      setUpdateState({
        kind: 'error',
        message: reason instanceof UpdaterNotConfiguredError ? u.notConfigured : messageFor(reason)
      })
    }
  }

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
    setDraft({ ...draft, items: draft.items.map((entry) => (entry.id === itemId ? { ...entry, ...change } : entry)) })
  }

  function createItem() {
    const category = draft.categories.find(({ id }) => id === categoryId) ?? draft.categories[0]
    if (!category) return
    const newItem: DraftItem = {
      id: nextId(),
      categoryId: category.id,
      name: '',
      nameZh: '',
      price: '0.00',
      taxable: true,
      soldOut: false,
      groups: []
    }
    setDraft({ ...draft, items: [...draft.items, newItem] })
    setItemId(newItem.id)
  }

  return (
    <main className="menu-pos">
      <form onSubmit={saveMenu} className="menu-pos-form">
        <header className="menu-pos-header">
          <h1>{t.title}</h1>
          <div className="menu-pos-toolbar">
            {dirty && <span className="menu-dirty-tag">{t.unsaved}</span>}
            <button
              type="button"
              className="silver-btn menu-tb-btn"
              disabled={!dirty || busy}
              onClick={() => {
                setDraft(toDraft(catalog))
                setError(null)
              }}
            >
              {t.discard}
            </button>
            <button type="submit" className="green-pay-btn menu-tb-btn" disabled={!dirty || busy}>
              {t.save}
            </button>
            <button type="button" className="red-pos-btn menu-tb-btn" disabled={busy} onClick={close}>
              {t.close}
            </button>
          </div>
        </header>

        {error && <p className="pos-alert" role="alert">{error}</p>}

        <div className="menu-pos-columns">
          <section className="menu-pos-panel" aria-label={t.categories}>
            <h2>{t.categories}</h2>
            <div className="menu-cat-list">
              {draft.categories.map((category, index) => (
                <div className="menu-cat-row" key={category.id}>
                  <input
                    aria-label={`${t.categoryEn} ${index + 1}`}
                    placeholder={t.categoryEn}
                    maxLength={80}
                    required
                    value={category.name}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        categories: draft.categories.map((entry) =>
                          entry.id === category.id ? { ...entry, name: event.target.value } : entry
                        )
                      })
                    }
                  />
                  <input
                    aria-label={`${t.categoryZh} ${index + 1}`}
                    placeholder={t.categoryZh}
                    maxLength={80}
                    value={category.nameZh ?? ''}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        categories: draft.categories.map((entry) =>
                          entry.id === category.id ? { ...entry, nameZh: event.target.value } : entry
                        )
                      })
                    }
                  />
                  <button
                    type="button"
                    className="silver-btn menu-x-btn"
                    disabled={draft.items.some((entry) => entry.categoryId === category.id)}
                    aria-label={`${t.removeCategory} ${category.name || index + 1}`}
                    onClick={() => {
                      setDraft({ ...draft, categories: draft.categories.filter(({ id }) => id !== category.id) })
                      if (category.id === categoryId) setCategoryId('')
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="teal-btn menu-add-btn"
              onClick={() =>
                setDraft({
                  ...draft,
                  categories: [...draft.categories, { id: nextId(), name: '', nameZh: '' }]
                })
              }
            >
              {t.addCategory}
            </button>

            <label className="menu-tax-field">
              <span>{t.taxRate}</span>
              <input
                type="text"
                value={draft.tax}
                onChange={(event) => setDraft({ ...draft, tax: event.target.value })}
                inputMode="decimal"
                placeholder="0.00"
              />
            </label>
            {catalog.taxMilliPercent === null && <p className="menu-hint">{t.taxHint}</p>}
          </section>

          <section className="menu-pos-panel" aria-label={t.items}>
            <div className="menu-panel-head">
              <h2>{t.items}</h2>
              <button type="button" className="orange-tab-btn active menu-sm-btn" onClick={createItem} disabled={!draft.categories.length}>
                {t.addItem}
              </button>
            </div>
            <label className="menu-filter-label">
              <span>{t.filterCategory}</span>
              <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">{t.allCategories}</option>
                {draft.categories.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name ? localizedName(entry, lang) : t.untitledCategory}
                  </option>
                ))}
              </select>
            </label>
            <div className="menu-item-list">
              {draft.items
                .filter((entry) => !categoryId || categoryId === entry.categoryId)
                .map((entry) => (
                  <button
                    type="button"
                    key={entry.id}
                    className={entry.id === itemId ? 'menu-item-row active' : 'menu-item-row'}
                    onClick={() => setItemId(entry.id)}
                  >
                    <span>
                      {entry.name || t.newItem}
                      {entry.nameZh ? <small className="menu-zh-sub">{entry.nameZh}</small> : null}
                      {entry.soldOut && <small className="menu-sold-tag">{t.soldOut}</small>}
                    </span>
                    <strong>{money(parseMoney(entry.price) ?? 0)}</strong>
                  </button>
                ))}
            </div>
            {!draft.items.length && <p className="menu-hint">{t.emptyItems}</p>}
          </section>

          <section className="menu-pos-panel menu-item-editor" aria-label={t.editItem}>
            {item ? (
              <ItemEditor key={item.id} item={item} categories={draft.categories} lang={lang} update={updateItem} />
            ) : (
              <>
                <h2>{t.editItem}</h2>
                <p className="menu-hint">{t.selectItemHint}</p>
              </>
            )}
          </section>
        </div>
      </form>

      <div className="menu-footer-grid">
        <section className="menu-printer-bar" aria-label={p4.printersTitle}>
          <div className="menu-printer-top">
            <div>
              <strong>{p4.printersTitle}</strong>
              <span className="menu-hint"> · {p4.savePrintersHint}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="silver-btn menu-sm-btn"
                disabled={busy || printerBusy}
                onClick={async () => {
                  setPrinterBusy(true)
                  setPrinterError(null)
                  setPrinterMessage(null)
                  try {
                    setDetectedPrinters(await listPrinters())
                  } catch (reason) {
                    setPrinterError(messageFor(reason))
                  } finally {
                    setPrinterBusy(false)
                  }
                }}
              >
                {p4.detectPrinters}
              </button>
              <button
                type="button"
                className="teal-btn menu-sm-btn"
                disabled={busy || printerBusy}
                onClick={async () => {
                  const target = draft.printers.receiptPrinter.trim() || draft.printers.kitchenPrinter.trim()
                  if (!target) {
                    setPrinterError(p4.enterPrinterFirst)
                    return
                  }
                  setPrinterBusy(true)
                  setPrinterError(null)
                  setPrinterMessage(null)
                  try {
                    await testPrinter(target)
                    const msg = p4.testPrintSentNotice(target)
                    setPrinterMessage(msg)
                    onNotice(msg)
                  } catch (reason) {
                    setPrinterError(messageFor(reason))
                  } finally {
                    setPrinterBusy(false)
                  }
                }}
              >
                {p4.testPrint}
              </button>
              <button
                type="button"
                className="orange-tab-btn active menu-sm-btn"
                disabled={busy || printerBusy}
                onClick={async () => {
                  setPrinterBusy(true)
                  setPrinterError(null)
                  setPrinterMessage(null)
                  try {
                    await openCashDrawer()
                    setPrinterMessage(p4.drawerOpenedNotice)
                    onNotice(p4.drawerOpenedNotice)
                  } catch (reason) {
                    setPrinterError(messageFor(reason))
                  } finally {
                    setPrinterBusy(false)
                  }
                }}
              >
                {p4.openDrawer}
              </button>
            </div>
          </div>

          <div className="menu-printer-grid">
            <label className="flex flex-col gap-0.5 text-xs font-bold">
              <span>{p4.receiptPrinter}</span>
              <input
                id="printer-receipt"
                type="text"
                maxLength={120}
                className="menu-printer-input"
                placeholder={p4.printerPlaceholder}
                value={draft.printers.receiptPrinter}
                onChange={(e) => setDraft({ ...draft, printers: { ...draft.printers, receiptPrinter: e.target.value } })}
              />
            </label>
            <label className="flex flex-col gap-0.5 text-xs font-bold">
              <span>{p4.kitchenPrinter}</span>
              <input
                id="printer-kitchen"
                type="text"
                maxLength={120}
                className="menu-printer-input"
                placeholder={p4.printerPlaceholder}
                value={draft.printers.kitchenPrinter}
                onChange={(e) => setDraft({ ...draft, printers: { ...draft.printers, kitchenPrinter: e.target.value } })}
              />
            </label>
            <label className="flex items-center gap-1.5 h-8 text-xs font-bold whitespace-nowrap">
              <input
                id="printer-auto-drawer"
                type="checkbox"
                checked={draft.printers.autoOpenDrawerOnCash}
                onChange={(e) =>
                  setDraft({ ...draft, printers: { ...draft.printers, autoOpenDrawerOnCash: e.target.checked } })
                }
              />
              <span>{p4.autoOpenDrawer}</span>
            </label>
          </div>

          {detectedPrinters !== null && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-bold">{p4.detectedPrinters}</span>
              {detectedPrinters.length === 0 ? (
                <span className="menu-hint">{p4.noPrintersDetected}</span>
              ) : (
                detectedPrinters.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="silver-btn px-2 py-0.5 text-xs"
                    onClick={() => setDraft({ ...draft, printers: { ...draft.printers, receiptPrinter: name } })}
                  >
                    {name}
                  </button>
                ))
              )}
            </div>
          )}
          {printerMessage && <div className="text-xs font-bold text-emerald-800">{printerMessage}</div>}
          {printerError && <div className="menu-update-err" role="alert">{printerError}</div>}
        </section>

        <section className="menu-backup-bar" aria-label={t.backupTitle}>
          <div>
            <strong>{t.backupTitle}</strong>
            <span className="menu-hint"> · {t.backupHint}</span>
            <div className="menu-db-path">{path}</div>
          </div>
          <button type="button" className="silver-btn menu-tb-btn" disabled={busy || updateBusy} onClick={backup}>
            {t.saveBackup}
          </button>
        </section>

        <section className="menu-backup-bar menu-update-bar" aria-label={u.title}>
          <div className="menu-update-info">
            <div>
              <strong>{u.title}</strong>
              {version && <span className="menu-hint"> · {u.versionLabel(version)}</span>}
            </div>
            {updateState.kind === 'upToDate' && <div className="menu-hint">{u.upToDate}</div>}
            {updateState.kind === 'available' && (
              <div className="menu-update-ready">
                {u.available(updateState.update.version)}
                {hasPendingCard && <span className="menu-sold-tag">{u.blockedPendingCard}</span>}
              </div>
            )}
            {updateState.kind === 'working' && (
              <div className="menu-update-progress">
                <span>
                  {updateState.stage === 'backingUp'
                    ? u.backingUp
                    : updateState.stage === 'installing'
                      ? u.installing
                      : u.downloading(updateState.percent)}
                </span>
                {updateState.stage === 'downloading' && updateState.percent !== null && (
                  <progress className="pos-progress" value={updateState.percent} max={100} />
                )}
              </div>
            )}
            {updateState.kind === 'error' && <div className="menu-update-err" role="alert">{updateState.message}</div>}
          </div>
          <div className="menu-pos-toolbar">
            {updateState.kind === 'available' && (
              <button
                type="button"
                className="green-pay-btn menu-tb-btn"
                disabled={busy || hasPendingCard}
                onClick={() => void handleInstallUpdate(updateState.update)}
              >
                {u.installAndRestart}
              </button>
            )}
            <button
              type="button"
              className="silver-btn menu-tb-btn"
              disabled={busy || updateBusy}
              onClick={() => void handleCheckUpdate()}
            >
              {updateState.kind === 'checking' ? u.checking : u.check}
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}

function ItemEditor({
  item,
  categories,
  lang,
  update
}: {
  item: DraftItem
  categories: Category[]
  lang: Lang
  update: (change: Partial<DraftItem>) => void
}) {
  const t = STRINGS[lang].menu

  function updateGroup(groupId: string, change: Partial<DraftGroup>) {
    update({
      groups: item.groups.map((group) => (group.id === groupId ? { ...group, ...change } : group))
    })
  }

  return (
    <>
      <h2>{item.name ? localizedName(item, lang) : t.newItem}</h2>
      <div className="menu-edit-fields">
        <div className="menu-inline-2">
          <label>
            <span>{t.itemNameEn}</span>
            <input required maxLength={80} value={item.name} onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label>
            <span>{t.itemNameZh}</span>
            <input maxLength={80} value={item.nameZh ?? ''} onChange={(event) => update({ nameZh: event.target.value })} />
          </label>
        </div>
        <div className="menu-inline-2">
          <label>
            <span>{t.category}</span>
            <select value={item.categoryId} onChange={(event) => update({ categoryId: event.target.value })}>
              {categories.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name ? localizedName(entry, lang) : t.untitledCategory}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t.price}</span>
            <input value={item.price} inputMode="decimal" onChange={(event) => update({ price: event.target.value })} />
          </label>
        </div>
        <div className="menu-checks">
          <label>
            <input type="checkbox" checked={item.taxable} onChange={(event) => update({ taxable: event.target.checked })} /> {t.taxable}
          </label>
          <label>
            <input type="checkbox" checked={item.soldOut} onChange={(event) => update({ soldOut: event.target.checked })} /> {t.soldOut}
          </label>
        </div>

        <h3>{t.modifiers}</h3>
        {item.groups.map((group, index) => (
          <fieldset key={group.id} className="menu-mod-box">
            <legend>{group.name || t.groupFallback(index)}</legend>
            <div className="menu-inline-2">
              <label>
                <span>{t.groupNameEn}</span>
                <input required maxLength={80} value={group.name} onChange={(event) => updateGroup(group.id, { name: event.target.value })} />
              </label>
              <label>
                <span>{t.groupNameZh}</span>
                <input maxLength={80} value={group.nameZh ?? ''} onChange={(event) => updateGroup(group.id, { nameZh: event.target.value })} />
              </label>
            </div>
            <label className="menu-check-line">
              <input type="checkbox" checked={group.required} onChange={(event) => updateGroup(group.id, { required: event.target.checked })} />
              {t.requireOne}
            </label>
            {group.options.map((option) => (
              <div className="menu-opt-row" key={option.id}>
                <input
                  aria-label={t.optionNameEn}
                  placeholder={t.optionNameEn}
                  required
                  maxLength={80}
                  value={option.name}
                  onChange={(event) => {
                    const name = event.target.value
                    updateGroup(group.id, {
                      options: group.options.map((entry) => (entry.id === option.id ? { ...entry, name } : entry))
                    })
                  }}
                />
                <input
                  aria-label={t.optionNameZh}
                  placeholder={t.optionNameZh}
                  maxLength={80}
                  value={option.nameZh ?? ''}
                  onChange={(event) => {
                    const nameZh = event.target.value
                    updateGroup(group.id, {
                      options: group.options.map((entry) => (entry.id === option.id ? { ...entry, nameZh } : entry))
                    })
                  }}
                />
                <input
                  aria-label={t.addPrice}
                  placeholder="0.00"
                  value={option.price}
                  inputMode="decimal"
                  onChange={(event) => {
                    const price = event.target.value
                    updateGroup(group.id, {
                      options: group.options.map((entry) => (entry.id === option.id ? { ...entry, price } : entry))
                    })
                  }}
                />
                <button
                  type="button"
                  className="silver-btn menu-x-btn"
                  disabled={group.options.length === 1}
                  onClick={() => updateGroup(group.id, { options: group.options.filter(({ id }) => id !== option.id) })}
                >
                  ×
                </button>
              </div>
            ))}
            <div className="menu-mod-actions">
              <button
                type="button"
                className="teal-btn menu-sm-btn"
                onClick={() =>
                  updateGroup(group.id, {
                    options: [...group.options, { id: nextId(), name: '', nameZh: '', price: '0.00' }]
                  })
                }
              >
                {t.addOption}
              </button>
              <button
                type="button"
                className="silver-btn menu-sm-btn"
                onClick={() => update({ groups: item.groups.filter(({ id }) => id !== group.id) })}
              >
                {t.removeGroup}
              </button>
            </div>
          </fieldset>
        ))}
        <button
          type="button"
          className="silver-btn menu-add-btn"
          disabled={item.groups.length >= 10}
          onClick={() =>
            update({
              groups: [
                ...item.groups,
                {
                  id: nextId(),
                  name: '',
                  nameZh: '',
                  required: false,
                  options: [{ id: nextId(), name: '', nameZh: '', price: '0.00' }]
                }
              ]
            })
          }
        >
          {t.addGroup}
        </button>
      </div>
    </>
  )
}
