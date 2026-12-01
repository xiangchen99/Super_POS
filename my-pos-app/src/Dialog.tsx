import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  busy?: boolean
  error?: string | null
  children: ReactNode
}

export default function Dialog({ title, onClose, busy, error, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const focused = useRef(false)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || busy || focused.current) return
    const frame = requestAnimationFrame(() => {
      if (!dialog.open) return
      dialog.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)')?.focus()
      focused.current = true
    })
    return () => cancelAnimationFrame(frame)
  }, [busy])

  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(event) => {
      event.preventDefault()
      if (!busy) onClose()
    }}>
      <header className="dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="close-button" aria-label="Close dialog" onClick={onClose} disabled={busy}>×</button>
      </header>
      {error && <p role="alert" className="alert">{error}</p>}
      {children}
    </dialog>
  )
}
