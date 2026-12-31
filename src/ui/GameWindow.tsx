import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CircleHelp, X } from 'lucide-react'

interface WindowProps {
  title: string
  help: string
  children: ReactNode
  onClose: () => void
}

export function GameWindow({ title, help, children, onClose }: WindowProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const [explaining, setExplaining] = useState(false)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog ref={ref} className="market-window" aria-label={title} onCancel={onClose}>
      <div className="panel-heading">
        <button aria-label="Help" aria-expanded={explaining} onClick={() => setExplaining(!explaining)}><CircleHelp /></button>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={onClose}><X /></button>
      </div>
      {explaining && <p className="window-help">{help}</p>}
      {children}
    </dialog>
  )
}
