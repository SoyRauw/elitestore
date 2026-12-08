import { supabase } from '../lib/supabase'
import { useState, useEffect } from 'react'

// Solo lo necesario para cards/carrusel: sin costos, sin galerías completas
// ni campos que no se muestran. El detalle sigue usando useProduct con *.
const CARD_SELECT = `
  id, name, price, store_id, created_at, featured, images, category_id,
  categories(*),
  product_variants(id, sku, color, variant_name, size, price, stock, image, active, created_at)
`

export const useProducts = ({ category_id, featured, limit, storeId = 'elite', storeIds = null } = {}) => {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const fetch = async () => {
      setLoading(true)
      try {
        let query = supabase
          .from('products')
          .select(CARD_SELECT)
          .eq('active', true)
          .order('created_at', { ascending: false })

        if (storeIds?.length) {
          query = query.in('store_id', storeIds)
        } else {
          query = query.eq('store_id', storeId)
        }

        if (category_id) query = query.eq('category_id', category_id)
        if (featured) query = query.eq('featured', true)
        if (limit)    query = query.limit(limit)

        const { data, error } = await query
        if (error) throw error
        setProducts(data || [])
      } catch (e) {
        setError(e)
      } finally {
        setLoading(false)
      }
    }
    fetch()
  }, [category_id, featured, limit, storeId, storeIds])

  return { products, loading, error }
}

export const useProduct = (id, storeId = 'elite') => {
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }
    const fetch = async () => {
      setLoading(true)
      try {
        const { data, error } = await supabase
          .from('products')
          .select('*, categories(*), product_variants(*)')
          .eq('id', id)
          .eq('active', true)
          .eq('store_id', storeId)
          .single()
        if (error) throw error
        setProduct(data)
      } catch (e) {
        setError(e)
      } finally {
        setLoading(false)
      }
    }
    fetch()
  }, [id, storeId])

  return { product, loading, error }
}

export const useCategories = (storeId = 'elite', { includeUsaClothing = false } = {}) => {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetch = async () => {
      let query = supabase
        .from('categories')
        .select('*')

      if (includeUsaClothing) {
        query = query.in('store_id', [storeId, 'both', 'usa'])
      } else {
        query = query.in('store_id', [storeId, 'both'])
      }

      const { data } = await query.order('name')
      const list = includeUsaClothing
        ? (data || []).filter((category) => (
            category.store_id !== 'usa' || category.catalog_section === 'ropa'
          ))
        : (data || [])

      setCategories(list)
      setLoading(false)
    }
    fetch()
  }, [storeId, includeUsaClothing])

  return { categories, loading }
}
