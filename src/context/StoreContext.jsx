import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth'

const StoreContext = createContext(null)
const STORAGE_KEY = 'elite-admin-store'

export const STORES = [
  { id: 'all', label: 'Todas las tiendas', short: 'Todas' },
  { id: 'elite', label: 'Elite Store', short: 'Elite' },
  { id: 'usa', label: 'USA Super Store', short: 'USA' },
  { id: 'men', label: "Elite Store Men's", short: 'Men' },
]

export function StoreProvider({ children }) {
  const { storeScope } = useAuth()

  // Un usuario con alcance fijo no puede cambiarse a otra tienda.
  const forcedStore = storeScope === 'usa'
    ? 'usa'
    : storeScope === 'elite'
      ? 'elite'
      : null

  const availableStores = useMemo(
    () => (forcedStore ? STORES.filter((item) => item.id === forcedStore) : STORES),
    [forcedStore]
  )

  const [store, setStoreState] = useState(() => {
    if (forcedStore) return forcedStore
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      return STORES.some((item) => item.id === saved) ? saved : 'all'
    } catch {
      return 'all'
    }
  })

  useEffect(() => {
    if (forcedStore && store !== forcedStore) {
      setStoreState(forcedStore)
    }
  }, [forcedStore, store])

  useEffect(() => {
    if (forcedStore) return
    try {
      window.localStorage.setItem(STORAGE_KEY, store)
    } catch {
      // ignore
    }
  }, [store, forcedStore])

  const setStore = useCallback((next) => {
    if (forcedStore && next !== forcedStore) return
    setStoreState(next)
  }, [forcedStore])

  const effectiveStore = forcedStore || store

  const value = useMemo(() => {
    const current = STORES.find((item) => item.id === effectiveStore) || STORES[0]
    return {
      store: effectiveStore,
      setStore,
      storeLabel: current.label,
      storeShort: current.short,
      isAllStores: effectiveStore === 'all',
      availableStores,
      canSwitchStore: !forcedStore,
    }
  }, [effectiveStore, setStore, availableStores, forcedStore])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const context = useContext(StoreContext)
  if (!context) {
    throw new Error('useStore must be used inside StoreProvider')
  }
  return context
}
