import { supabase } from '../lib/supabase'
import { useState, useEffect, createContext, useContext } from 'react'

const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = async (userId) => {
    if (!userId) {
      setProfile(null)
      return
    }

    const baseSelect = 'id, username, name, email, role'
    let { data, error } = await supabase
      .from('profiles')
      .select(`${baseSelect}, store_scope, cash_box`)
      .eq('id', userId)
      .maybeSingle()

    // Compatibilidad mientras se aplica la migración de cajas.
    if (error && (/cash_box/i.test(error.message || '') || error.code === '42703')) {
      const retry = await supabase
        .from('profiles')
        .select(`${baseSelect}, store_scope`)
        .eq('id', userId)
        .maybeSingle()
      data = retry.data ? { ...retry.data, cash_box: null } : null
      error = retry.error
    }

    // Compatibilidad mientras se aplica la migración de store_scope.
    if (error && (/store_scope/i.test(error.message || '') || error.code === '42703')) {
      const retry = await supabase
        .from('profiles')
        .select(baseSelect)
        .eq('id', userId)
        .maybeSingle()
      data = retry.data ? { ...retry.data, store_scope: 'all', cash_box: null } : null
      error = retry.error
    }

    if (error) {
      console.error('Error cargando perfil:', error)
      setProfile(null)
      return
    }
    setProfile(data || null)
  }

  useEffect(() => {
    let active = true

    const applySession = async (session, showLoading) => {
      if (!active) return
      if (showLoading) setLoading(true)
      setUser(session?.user ?? null)
      await loadProfile(session?.user?.id)
      if (active) setLoading(false)
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      applySession(session, true)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase vuelve a emitir SIGNED_IN al recuperar el foco de la pestaña.
      // No debemos mostrar la pantalla de carga ni desmontar la ruta en ese caso:
      // eso borraba formularios abiertos (por ejemplo, un producto a medio crear).
      const showLoading = event === 'SIGNED_OUT'
      applySession(session, showLoading)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const signIn = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  const value = {
    user,
    profile,
    role: profile?.role || null,
    storeScope: profile?.store_scope || 'all',
    cashBox: profile?.cash_box || null,
    isAdmin: profile?.role === 'admin',
    isSuperAdmin: profile?.role === 'admin' && (profile?.store_scope || 'all') === 'all',
    isSeller: profile?.role === 'seller',
    loading,
    signIn,
    signOut,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
