import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { fetchPendingCashTransfers } from '../lib/cashTransfers'

const CashTransferContext = createContext(null)

export function CashTransferProvider({ children }) {
  const { isAdmin, cashBox } = useAuth()
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const pending = await fetchPendingCashTransfers()
      const relevant = pending.filter((item) => isAdmin || item.from_store_id === cashBox)
      setRequests(relevant)
    } catch (error) {
      console.error('No se pudieron revisar las solicitudes de efectivo:', error)
    } finally {
      setLoading(false)
    }
  }, [cashBox, isAdmin])

  useEffect(() => {
    refresh()
    const interval = setInterval(refresh, 10000)
    const onFocus = () => refresh()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh])

  return (
    <CashTransferContext.Provider value={{ requests, count: requests.length, loading, refresh }}>
      {children}
    </CashTransferContext.Provider>
  )
}

export function useCashTransfers() {
  const context = useContext(CashTransferContext)
  if (!context) throw new Error('useCashTransfers debe usarse dentro de CashTransferProvider')
  return context
}
