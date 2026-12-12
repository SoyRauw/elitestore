import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, X } from 'lucide-react'
import { useCashTransfers } from '../../context/CashTransferContext'
import { transferTargetLabel } from '../../lib/cashTransfers'
import styles from './AdminLayout.module.css'

export default function CashTransferNotifier() {
  const { requests } = useCashTransfers()
  const [queue, setQueue] = useState([])
  const seenRef = useRef(new Set())

  useEffect(() => {
    setQueue((prev) => {
      const stillPending = prev.filter((item) => requests.some((next) => next.id === item.id))
      const newOnes = requests.filter((item) => (
        !seenRef.current.has(item.id) &&
        !stillPending.some((queued) => queued.id === item.id)
      ))
      for (const item of newOnes) seenRef.current.add(item.id)
      return [...stillPending, ...newOnes]
    })
  }, [requests])

  const request = queue[0]
  const extra = Math.max(0, queue.length - 1)

  if (!request) return null

  const dismiss = () => setQueue((prev) => prev.slice(1))

  return (
    <div className={styles.cashTransferToast} role="status" aria-live="polite">
      <ArrowLeftRight size={18} />
      <div>
        <strong>
          Solicitud de efectivo
          {extra > 0 && <span className={styles.cashTransferExtra}> +{extra} más</span>}
        </strong>
        <p>
          {transferTargetLabel(request)} solicita ${Number(request.requested_amount).toFixed(2)} a tu caja.
        </p>
        <Link to="/admin/cash" onClick={dismiss}>Ver caja</Link>
      </div>
      <button type="button" onClick={dismiss} aria-label="Cerrar aviso">
        <X size={16} />
      </button>
    </div>
  )
}
