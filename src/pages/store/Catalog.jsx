import { useState, useEffect, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import { useSearchParams, useLocation, useNavigationType } from 'react-router-dom'
import { ShoppingBag, Search, SlidersHorizontal, X } from 'lucide-react'
import { useProducts, useCategories } from '../../hooks/useProducts'
import { formatVariantLabel, getVariantModels } from '../../lib/sku'
import { useStorefront } from '../../context/StorefrontContext'
import ProductCard from '../../components/store/ProductCard'
import CatalogFilters from '../../components/store/CatalogFilters'
import DayDiscountsBanner from '../../components/store/DayDiscountsBanner'
import { usePageMeta } from '../../lib/seo'
import styles from './Catalog.module.css'

const PRODUCTS_PER_PAGE = 24
const ELITE_STORES = ['elite', 'usa']

export default function Catalog() {
  const storefront = useStorefront()
  const location = useLocation()
  const navigationType = useNavigationType()
  const [searchParams, setSearchParams] = useSearchParams()
  const isElite = storefront.id === 'elite'
  const isUsa = storefront.id === 'usa'
  const isMen = storefront.theme === 'men'

  usePageMeta({
    title: storefront.catalogSeoTitle,
    description: storefront.catalogSeoDescription,
    path: storefront.catalogPath,
  })

  // Al volver del detalle se restauran los filtros desde la URL y el scroll
  // desde sessionStorage. La clave incluye la URL para no mezclar listas.
  const catalogKey = `catalog:${location.pathname}${location.search}`
  const [initialSavedState] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(catalogKey) || 'null') || {}
    } catch {
      return {}
    }
  })

  const shouldRestoreOnMount = navigationType === 'POP'

  const [selectedCategory, setSelectedCategory] = useState(() => searchParams.get('category') || '')
  const [selectedSize, setSelectedSize] = useState(() => searchParams.get('size') || '')
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '')
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '')
  const [sortBy, setSortBy] = useState(() => searchParams.get('sort') || 'newest')
  const [minPrice, setMinPrice] = useState(() => searchParams.get('min') || '')
  const [maxPrice, setMaxPrice] = useState(() => searchParams.get('max') || '')
  const [section, setSection] = useState(() => (
    isUsa ? (searchParams.get('section') || 'todo') : 'todo'
  ))
  const [visibleCount, setVisibleCount] = useState(() => {
    const saved = shouldRestoreOnMount ? initialSavedState : null
    return Number(saved?.visibleCount) > 0 ? Number(saved.visibleCount) : PRODUCTS_PER_PAGE
  })
  const [filtersOpen, setFiltersOpen] = useState(false)

  const savedStateRef = useRef(initialSavedState)
  const lastSyncedSearchRef = useRef(searchParams.toString())
  const didMountRef = useRef(false)
  const scrollRestoredRef = useRef(false)
  const initialScrollTargetRef = useRef(
    shouldRestoreOnMount ? Number(initialSavedState?.scrollY) || 0 : 0
  )
  const canPersistScrollRef = useRef(false)

  const { categories } = useCategories(storefront.id, { includeUsaClothing: isElite })
  const { products, loading } = useProducts({
    storeIds: isElite ? ELITE_STORES : null,
    storeId: storefront.id,
  })
  const hasCatalogSections = useMemo(
    () => categories.some((category) => category.catalog_section),
    [categories]
  )

  // Mantiene los filtros en la URL para que "atrás" reconstruya la misma lista.
  useEffect(() => {
    const params = new URLSearchParams()
    if (selectedCategory) params.set('category', selectedCategory)
    if (selectedSize) params.set('size', selectedSize)
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim())
    if (sortBy !== 'newest') params.set('sort', sortBy)
    if (minPrice) params.set('min', minPrice)
    if (maxPrice) params.set('max', maxPrice)
    if (isUsa && hasCatalogSections && section !== 'todo') params.set('section', section)
    const next = params.toString()
    if (next === lastSyncedSearchRef.current) return
    lastSyncedSearchRef.current = next
    setSearchParams(params, { replace: true })
  }, [selectedCategory, selectedSize, debouncedSearch, sortBy, minPrice, maxPrice, isUsa, hasCatalogSections, section, setSearchParams])

  // Si la URL cambia por un link externo o por atrás/adelante, rehidrata filtros.
  useEffect(() => {
    const incoming = searchParams.toString()
    if (incoming === lastSyncedSearchRef.current) return
    lastSyncedSearchRef.current = incoming
    setSelectedCategory(searchParams.get('category') || '')
    setSelectedSize(searchParams.get('size') || '')
    const query = searchParams.get('q') || ''
    setSearchQuery(query)
    setDebouncedSearch(query)
    setSortBy(searchParams.get('sort') || 'newest')
    setMinPrice(searchParams.get('min') || '')
    setMaxPrice(searchParams.get('max') || '')
    setSection(isUsa ? (searchParams.get('section') || 'todo') : 'todo')
  }, [searchParams, isUsa])

  const sentinelRef = useRef(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 250)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const availableProducts = useMemo(
    () => products.filter((product) => {
      if (getVariantModels(product).length === 0) return false
      if (isElite && product.store_id === 'usa') {
        return product.categories?.catalog_section === 'ropa'
      }
      return true
    }),
    [products, isElite]
  )

  const categoryIdsWithProducts = useMemo(
    () => new Set(availableProducts.map((product) => product.category_id).filter(Boolean)),
    [availableProducts]
  )

  const visibleCategories = useMemo(() => {
    let list = categories
    if (storefront.id === 'usa' || storefront.id === 'men') {
      list = list.filter((category) => categoryIdsWithProducts.has(category.id))
    }
    if (isUsa && hasCatalogSections && section !== 'todo') {
      list = list.filter((category) => category.catalog_section === section)
    }
    return list
  }, [categories, categoryIdsWithProducts, storefront.id, isUsa, hasCatalogSections, section])

  const sizesByCategory = useMemo(() => {
    const disabled = new Set(
      categories.filter((category) => category.sizes_enabled === false).map((category) => category.id)
    )
    const map = {}
    availableProducts.forEach((product) => {
      if (disabled.has(product.category_id)) return
      const set = map[product.category_id] || (map[product.category_id] = new Set())
      ;(product.product_variants || []).forEach((variant) => {
        if (variant.active !== false && variant.size && (variant.stock || 0) > 0) set.add(variant.size)
      })
    })
    const result = {}
    Object.entries(map).forEach(([categoryId, set]) => {
      result[categoryId] = [...set].sort((a, b) =>
        String(a).localeCompare(String(b), 'es', { numeric: true })
      )
    })
    return result
  }, [availableProducts, categories])

  const selectedCategoryData = visibleCategories.find((category) => category.id === selectedCategory)
  const selectedCategorySizes = useMemo(
    () => (selectedCategory ? (sizesByCategory[selectedCategory] || []) : []),
    [selectedCategory, sizesByCategory]
  )
  const selectedSizeLabel = selectedCategoryData?.size_label || 'Talla'

  useEffect(() => {
    if (loading) return
    if (!selectedCategory) {
      if (selectedSize) setSelectedSize('')
      return
    }
    if (selectedCategoryData?.sizes_enabled === false) {
      if (selectedSize) setSelectedSize('')
      return
    }
    if (selectedSize && !selectedCategorySizes.includes(selectedSize)) {
      setSelectedSize('')
    }
  }, [loading, selectedCategory, selectedSize, selectedCategoryData, selectedCategorySizes])

  const filtered = useMemo(() => {
    let list = [...availableProducts]

    if (isUsa && hasCatalogSections && section !== 'todo') {
      list = list.filter((product) => product.categories?.catalog_section === section)
    }

    if (selectedCategory) {
      list = list.filter((product) => product.category_id === selectedCategory)
    }

    if (selectedSize) {
      list = list.filter((product) =>
        (product.product_variants || []).some(
          (variant) => variant.size === selectedSize && (variant.stock || 0) > 0
        )
      )
    }

    const query = debouncedSearch.trim().toLowerCase()
    if (query) {
      list = list.filter((product) => {
        const matchesName = product.name?.toLowerCase().includes(query)
        const matchesSku = product.sku?.toLowerCase().includes(query)
        const matchesVariant = (product.product_variants || []).some((variant) => {
          const label = formatVariantLabel(variant, product.categories?.size_label).toLowerCase()
          return label.includes(query) || variant.sku?.toLowerCase().includes(query)
        })
        return matchesName || matchesSku || matchesVariant
      })
    }

    const min = parseFloat(minPrice)
    const max = parseFloat(maxPrice)
    if (!Number.isNaN(min) || !Number.isNaN(max)) {
      list = list.filter((product) => {
        const variants = product.product_variants || []
        const prices = variants.length > 0
          ? variants.map((variant) => variant.price).filter(Boolean)
          : [product.price].filter(Boolean)
        return prices.some((price) => {
          if (!Number.isNaN(min) && price < min) return false
          if (!Number.isNaN(max) && price > max) return false
          return true
        })
      })
    }

    list.sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.created_at || 0) - new Date(a.created_at || 0)
      }
      const minPriceOf = (product) => {
        const variants = product.product_variants || []
        const prices = variants.length > 0
          ? variants.map((variant) => variant.price).filter(Boolean)
          : [product.price].filter(Boolean)
        return prices.length ? Math.min(...prices) : 0
      }
      const priceA = minPriceOf(a)
      const priceB = minPriceOf(b)
      if (sortBy === 'price_asc') return priceA - priceB
      if (sortBy === 'price_desc') return priceB - priceA
      return 0
    })

    return list
  }, [
    availableProducts,
    isUsa,
    hasCatalogSections,
    section,
    selectedCategory,
    selectedSize,
    debouncedSearch,
    minPrice,
    maxPrice,
    sortBy,
  ])

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true
      return
    }
    setVisibleCount(PRODUCTS_PER_PAGE)
  }, [selectedCategory, selectedSize, debouncedSearch, minPrice, maxPrice, sortBy, section])

  // Guarda cuántos productos están visibles y la posición del scroll para
  // restaurarlos cuando el usuario vuelve del detalle.
  useEffect(() => {
    const saved = { ...(savedStateRef.current || {}), visibleCount }
    savedStateRef.current = saved
    try {
      sessionStorage.setItem(catalogKey, JSON.stringify(saved))
    } catch {
      /* sessionStorage no disponible */
    }
  }, [visibleCount, catalogKey])

  useEffect(() => {
    let frame = 0
    const handleScroll = () => {
      if (!canPersistScrollRef.current || frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const saved = { ...(savedStateRef.current || {}), scrollY: window.scrollY }
        savedStateRef.current = saved
        try {
          sessionStorage.setItem(catalogKey, JSON.stringify(saved))
        } catch {
          /* sessionStorage no disponible */
        }
      })
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [catalogKey])

  useEffect(() => {
    if (loading || scrollRestoredRef.current) return
    scrollRestoredRef.current = true
    const target = initialScrollTargetRef.current
    let innerFrame = 0
    const outerFrame = requestAnimationFrame(() => {
      if (target > 0) window.scrollTo({ top: target, behavior: 'instant' })
      innerFrame = requestAnimationFrame(() => {
        canPersistScrollRef.current = true
      })
    })
    return () => {
      cancelAnimationFrame(outerFrame)
      cancelAnimationFrame(innerFrame)
    }
  }, [loading])

  useEffect(() => {
    if (!sentinelRef.current || loading || visibleCount >= filtered.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PRODUCTS_PER_PAGE, filtered.length))
        }
      },
      { rootMargin: '900px' }
    )
    observer.observe(sentinelRef.current)
    return () => observer.disconnect()
  }, [filtered.length, visibleCount, loading])

  const categoryName = visibleCategories.find((category) => category.id === selectedCategory)?.name
  const activeFilterCount = [selectedCategory, selectedSize, minPrice, maxPrice].filter(Boolean).length
  const hasActiveFilters = activeFilterCount > 0 || sortBy !== 'newest'

  const clearFilters = () => {
    setSelectedCategory('')
    setSelectedSize('')
    setSortBy('newest')
    setMinPrice('')
    setMaxPrice('')
    setSearchQuery('')
    if (isUsa) setSection('todo')
  }

  const changeSection = (next) => {
    setSection(next)
    if (next !== 'todo' && selectedCategory) {
      const category = categories.find((item) => item.id === selectedCategory)
      if (category?.catalog_section !== next) {
        setSelectedCategory('')
        setSelectedSize('')
      }
    }
  }

  const applyFilters = (draft) => {
    const nextCategory = draft.category || ''
    const nextSizes = nextCategory ? (sizesByCategory[nextCategory] || []) : []
    const nextSize = nextCategory && nextSizes.includes(draft.size) ? draft.size : ''
    setSelectedCategory(nextCategory)
    setSelectedSize(nextSize)
    setMinPrice(draft.minPrice ?? '')
    setMaxPrice(draft.maxPrice ?? '')
    setSortBy(draft.sort || 'newest')
  }

  const visibleProducts = filtered.slice(0, visibleCount)
  const hasMore = visibleCount < filtered.length

  return (
    <main className={`${styles.page} ${storefront.id === 'usa' ? styles.usa : ''} ${isMen ? styles.men : ''}`}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>{storefront.catalogTitle}</h1>
        <p className={styles.pageSubtitle}>{storefront.catalogSubtitle}</p>
      </div>

      <DayDiscountsBanner />

      <div className={styles.filters}>
        {isUsa && hasCatalogSections && (
          <div className={styles.sectionTabs} role="tablist" aria-label="Filtrar por sección">
            {[
              { id: 'todo', label: 'Todo' },
              { id: 'ropa', label: 'Ropa' },
              { id: 'productos', label: 'Productos' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={section === item.id}
                className={`${styles.sectionTab} ${section === item.id ? styles.sectionTabActive : ''}`}
                onClick={() => changeSection(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className={styles.topBar}>
          <div className={styles.searchWrap}>
            <Search size={16} className={styles.searchIcon} />
            <input
              className={`input ${styles.searchInput}`}
              placeholder={
                storefront.id === 'usa'
                  ? 'Buscar en USA Super Store...'
                  : isMen
                    ? "Buscar en Men's..."
                    : 'Buscar por nombre, SKU o variante...'
              }
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              id="catalog-search"
            />
          </div>
          <button
            type="button"
            className={styles.filterBtn}
            onClick={() => setFiltersOpen(true)}
          >
            <SlidersHorizontal size={16} />
            Filtros
            {activeFilterCount > 0 && <span className={styles.filterCount}>{activeFilterCount}</span>}
          </button>
        </div>

        {hasActiveFilters && (
          <div className={styles.activeFilters}>
            {selectedCategory && (
              <button
                type="button"
                className={styles.activeChip}
                onClick={() => { setSelectedCategory(''); setSelectedSize('') }}
              >
                {categoryName || 'Categoría'} <X size={12} />
              </button>
            )}
            {selectedSize && (
              <button type="button" className={styles.activeChip} onClick={() => setSelectedSize('')}>
                {selectedSizeLabel} {selectedSize} <X size={12} />
              </button>
            )}
            {(minPrice || maxPrice) && (
              <button
                type="button"
                className={styles.activeChip}
                onClick={() => { setMinPrice(''); setMaxPrice('') }}
              >
                ${minPrice || '0'} – ${maxPrice || '∞'} <X size={12} />
              </button>
            )}
            <button type="button" className={styles.clearAll} onClick={clearFilters}>
              Limpiar todo
            </button>
          </div>
        )}

        <p className={styles.resultsCount}>
          {loading ? 'Cargando...' : `${filtered.length} producto${filtered.length !== 1 ? 's' : ''}`}
        </p>
      </div>

      {loading ? (
        <div className={styles.grid}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className={`skeleton ${styles.skeletonCard}`} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <motion.div className={styles.empty} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <ShoppingBag size={48} className={styles.emptyIcon} />
          <p>No hay productos para los filtros seleccionados</p>
          <button className={styles.emptyCta} onClick={clearFilters}>Limpiar filtros</button>
        </motion.div>
      ) : (
        <>
          <div className={styles.grid}>
            {visibleProducts.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} fromCatalog />
            ))}
            {hasMore && [1, 2, 3, 4].map((i) => (
              <div key={`skeleton-${i}`} className={`skeleton ${styles.skeletonCard}`} aria-hidden="true" />
            ))}
          </div>
          {hasMore && (
            <div ref={sentinelRef} className={styles.sentinel}>
              <span>Cargando más productos...</span>
            </div>
          )}
        </>
      )}

      <CatalogFilters
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        categories={visibleCategories}
        sizesByCategory={sizesByCategory}
        theme={storefront.id === 'usa' ? 'usa' : isMen ? 'men' : 'women'}
        value={{
          category: selectedCategory,
          size: selectedSize,
          minPrice,
          maxPrice,
          sort: sortBy,
        }}
        onApply={applyFilters}
      />
    </main>
  )
}
