import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { fetchPendingCashTransfers, transferTargetLabel } from '../../lib/cashTransfers'
import styles from './AdminLayout.module.css'

export default function CashTransferNotifier() {
  const { isAdmin, cashBox } = useAuth()
  const [request, setRequest] = useState(null)
  const seenRef = useRef(new Set())

  const check = useCallback(async () => {
    try {
      const pending = await fetchPendingCashTransfers()
      const relevant = pending.filter((item) => (
        isAdmin || item.from_store_id === cashBox
      ))
      const unseen = relevant.find((item) => !seenRef.current.has(item.id))
      for (const item of relevant) seenRef.current.add(item.id)
      if (unseen) setRequest(unseen)
    } catch (error) {
      console.error('No se pudieron revisar las solicitudes de efectivo:', error)
    }
  }, [cashBox, isAdmin])

  useEffect(() => {
    check()
    const interval = setInterval(check, 15000)
    const onFocus = () => check()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
    }
  }, [check])

  if (!request) return null

  return (
    <div className={styles.cashTransferToast} role="status">
      <ArrowLeftRight size={18} />
      <div>
        <strong>Solicitud de efectivo</strong>
        <p>
          {transferTargetLabel(request)} solicita ${Number(request.requested_amount).toFixed(2)} a tu caja.
        </p>
        <Link to="/admin/cash" onClick={() => setRequest(null)}>Ver caja</Link>
      </div>
      <button type="button" onClick={() => setRequest(null)} aria-label="Cerrar aviso">
        <X size={16} />
      </button>
    </div>
  )
}
