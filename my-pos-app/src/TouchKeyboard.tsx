import { useEffect, useRef } from 'react'
import Keyboard from 'simple-keyboard'
import 'simple-keyboard/build/css/index.css'
import { STRINGS } from './i18n'
import type { Lang } from './i18n'

interface TouchKeyboardProps {
  value: string
  lang: Lang
  onChange: (next: string) => void
  onEnter: () => void
}

export default function TouchKeyboard({ value, lang, onChange, onEnter }: TouchKeyboardProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const kbRef = useRef<Keyboard | null>(null)
  const callbacks = useRef({ onChange, onEnter })
  callbacks.current = { onChange, onEnter }

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const kb = new Keyboard(el, {
      theme: 'hg-theme-default pos-simple-kb',
      layoutName: 'shift',
      physicalKeyboardHighlight: false,
      layout: {
        default: [
          'q w e r t y u i o p {clear} 7 8 9',
          'a s d f g h j k l {bksp} 4 5 6',
          'z x c v b n m , ñ @ 1 2 3',
          '{shift} - / # {space} 0 {enter}'
        ],
        shift: [
          'Q W E R T Y U I O P {clear} 7 8 9',
          'A S D F G H J K L {bksp} 4 5 6',
          'Z X C V B N M , Ñ @ 1 2 3',
          '{shift} - / # {space} 0 {enter}'
        ]
      },
      display: {
        '{bksp}': STRINGS[lang].customer.backspace,
        '{clear}': STRINGS[lang].customer.clear,
        '{shift}': STRINGS[lang].customer.upperCase,
        '{space}': STRINGS[lang].customer.space,
        '{enter}': STRINGS[lang].customer.enter
      },
      buttonTheme: [
        { class: 'pos-kb-num', buttons: '0 1 2 3 4 5 6 7 8 9' },
        { class: 'pos-kb-wide', buttons: '{clear} {bksp} {shift} {enter}' },
        { class: 'pos-kb-space', buttons: '{space}' }
      ],
      onChange: (input) => {
        callbacks.current.onChange(input)
      },
      onKeyPress: (button) => {
        if (button === '{shift}') {
          const nextLayout = kb.options.layoutName === 'default' ? 'shift' : 'default'
          kb.setOptions({ layoutName: nextLayout })
        } else if (button === '{clear}') {
          kb.clearInput()
          callbacks.current.onChange('')
        } else if (button === '{enter}') {
          callbacks.current.onEnter()
        }
      }
    })
    kb.setInput(value)
    kbRef.current = kb
    return () => {
      kb.destroy()
      kbRef.current = null
    }
    // Re-create keyboard only when language changes so button labels update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  useEffect(() => {
    const kb = kbRef.current
    if (kb && kb.getInput() !== value) {
      kb.setInput(value)
    }
  }, [value])

  return <div ref={hostRef} className="pos-kb-host" />
}
