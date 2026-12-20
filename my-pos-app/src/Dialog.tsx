import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  busy?: boolean
  error?: string | null
  className?: string
  children: ReactNode
}

export default function Dialog({ title, onClose, busy, error, className, children }: Props) {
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
    <dialog
      ref={ref}
      className={className ? `pos-dialog ${className}` : 'pos-dialog'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <header className="pos-dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="pos-dialog-x" aria-label="Close" onClick={onClose} disabled={busy}>
          ×
        </button>
      </header>
      {error && (
        <p role="alert" className="pos-alert">
          {error}
        </p>
      )}
      {children}
    </dialog>
  )
}
