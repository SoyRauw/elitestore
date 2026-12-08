import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const CACHE_TTL = 30 * 1000
let cache = null
let cacheAt = 0

async function loadMenStatus() {
  const { data, error } = await supabase
    .from('products')
    .select('id')
    .eq('store_id', 'men')
    .eq('active', true)
    .limit(1)

  return {
    loading: false,
    hasProducts: !error && (data?.length || 0) > 0,
  }
}

export function useMenStoreStatus() {
  const [status, setStatus] = useState(() => (
    cache || { loading: true, hasProducts: false }
  ))

  useEffect(() => {
    let active = true

    if (cache && Date.now() - cacheAt < CACHE_TTL) {
      setStatus(cache)
      return () => { active = false }
    }

    loadMenStatus().then((next) => {
      if (!active) return
      cache = next
      cacheAt = Date.now()
      setStatus(next)
    })

    return () => { active = false }
  }, [])

  return status
}

export function clearMenStoreStatusCache() {
  cache = null
  cacheAt = 0
}
