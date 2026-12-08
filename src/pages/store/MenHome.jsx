import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BadgeCheck,
  RotateCcw,
  Sparkles,
  Truck,
} from 'lucide-react'
import { useProducts, useCategories } from '../../hooks/useProducts'
import { getVariantModels } from '../../lib/sku'
import { usePageMeta } from '../../lib/seo'
import ProductCard from '../../components/store/ProductCard'
import CategoryArtwork from '../../components/store/CategoryArtwork'
import { MEN_PREVIEW_CATEGORIES, MEN_PREVIEW_PRODUCTS } from '../../lib/menPreview'
import menLogo from '../../assets/portal/men-logo-light.png'
import styles from './MenHome.module.css'

const FEATURED_COUNT = 8

export default function MenHome({ preview = false }) {
  const { products, loading } = useProducts({ storeId: 'men' })
  const { categories } = useCategories('men')

  usePageMeta({
    title: preview
      ? "Vista previa | Elite Store Men's"
      : "Elite Store Men's | Estilo masculino",
    description: preview
      ? 'Vista previa del diseño de Elite Store Men\'s. Productos de muestra.'
      : 'Franelas, camisas, jeans, pantalones, shorts, chaquetas y calzado para hombre. Estilo masculino en Elite Store Men\'s.',
    path: preview ? '/men/preview' : '/men',
    noindex: preview,
  })

  const displayProducts = useMemo(() => {
    if (preview) return MEN_PREVIEW_PRODUCTS
    return products.filter((product) => getVariantModels(product).length > 0)
  }, [preview, products])

  const displayCategories = useMemo(() => {
    if (preview) return MEN_PREVIEW_CATEGORIES
    const counts = new Map()
    displayProducts.forEach((product) => {
      if (product.category_id) {
        counts.set(product.category_id, (counts.get(product.category_id) || 0) + 1)
      }
    })
    return categories
      .filter((category) => counts.has(category.id))
      .map((category) => ({ ...category, count: counts.get(category.id) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
  }, [preview, displayProducts, categories])

  const featuredProducts = useMemo(
    () => [...displayProducts].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, FEATURED_COUNT),
    [displayProducts]
  )

  const catalogHref = preview ? '/men/preview' : '/men/catalog'

  return (
    <main className={styles.page}>
      {preview && (
        <div className={styles.previewBar}>
          <span>Vista previa de diseño</span>
          <span>Los productos son de muestra y no están a la venta</span>
        </div>
      )}

      <section className={styles.hero}>
        <span className={styles.heroPattern} aria-hidden="true" />
        <span className={styles.heroGlow} aria-hidden="true" />

        <div className={styles.heroInner}>
          <motion.div
            className={styles.heroCopy}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className={styles.eyebrow}>
              <Sparkles size={14} /> ELITE STORE MEN&apos;S
            </span>
            <h1 className={styles.title}>
              Estilo que <span className={styles.titleAccent}>se siente</span>
            </h1>
            <p className={styles.subtitle}>
              Básicos, denim y capas para todos los días. Una colección masculina
              pensada para verse bien sin esfuerzo.
            </p>

            <div className={styles.heroActions}>
              <Link to={catalogHref} className={styles.primaryBtn}>
                Ver colección <ArrowRight size={16} />
              </Link>
              <a href="#categorias" className={styles.secondaryBtn}>
                Explorar categorías
              </a>
            </div>

            <div className={styles.heroStats}>
              <span><strong>Edición</strong> limitada</span>
              <span><strong>Calidad</strong> premium</span>
              <span><strong>Estilo</strong> sin esfuerzo</span>
            </div>
          </motion.div>

          <motion.div
            className={styles.logoStage}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className={styles.logoHalo} aria-hidden="true" />
            <img src={menLogo} alt="Elite Store Men's" className={styles.heroLogo} />
            <span className={styles.onlineBadge}>NUEVA COLECCIÓN</span>
          </motion.div>
        </div>
      </section>

      <section className={styles.section} id="categorias">
        <div className={styles.sectionHeader}>
          <div>
            <span className={styles.sectionEyebrow}>Compra por categoría</span>
            <h2 className={styles.sectionTitle}>Tu uniforme diario</h2>
          </div>
          <Link to={catalogHref} className={styles.sectionLink}>
            Ver todo <ArrowRight size={15} />
          </Link>
        </div>

        <div className={styles.categoryGrid}>
          {displayCategories.map((category) => {
            const content = (
              <>
                <CategoryArtwork
                  category={category.name}
                  label={category.name}
                  size="categoryCard"
                  variant="men"
                />
                <span className={styles.categoryShade} aria-hidden="true" />
                <span className={styles.categoryMeta}>
                  {category.count > 0 ? `${category.count} piezas` : 'Ver'}
                </span>
              </>
            )

            return preview ? (
              <div key={category.id} className={styles.categoryCard}>{content}</div>
            ) : (
              <Link
                key={category.id}
                to={`/men/catalog?category=${category.id}`}
                className={styles.categoryCard}
              >
                {content}
              </Link>
            )
          })}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <div>
            <span className={styles.sectionEyebrow}>Selección Men&apos;s</span>
            <h2 className={styles.sectionTitle}>Lo que estás buscando</h2>
          </div>
          <Link to={catalogHref} className={styles.sectionLink}>
            Ver catálogo <ArrowRight size={15} />
          </Link>
        </div>

        {loading && !preview ? (
          <div className={styles.productsGrid}>
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className={`skeleton ${styles.productSkeleton}`} />
            ))}
          </div>
        ) : (
          <div className={styles.productsGrid}>
            {featuredProducts.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} preview={preview} />
            ))}
          </div>
        )}
      </section>

      <section className={styles.benefits}>
        <div className={styles.benefit}>
          <Truck size={22} />
          <div>
            <strong>Entrega coordinada</strong>
            <span>Te acompañamos con el envío y la entrega.</span>
          </div>
        </div>
        <div className={styles.benefit}>
          <BadgeCheck size={22} />
          <div>
            <strong>Selección cuidada</strong>
            <span>Piezas pensadas para combinar entre sí.</span>
          </div>
        </div>
        <div className={styles.benefit}>
          <RotateCcw size={22} />
          <div>
            <strong>Compra sin complicaciones</strong>
            <span>Te ayudamos por WhatsApp si tienes dudas.</span>
          </div>
        </div>
      </section>

      <section className={styles.ctaBand}>
        <span className={styles.ctaEyebrow}>ELITE STORE MEN&apos;S</span>
        <h2>Viste tu propio ritmo.</h2>
        <p>Explora la colección completa y encuentra tus próximos básicos.</p>
        <Link to={catalogHref} className={styles.ctaBtn}>
          Entrar al catálogo <ArrowRight size={16} />
        </Link>
      </section>
    </main>
  )
}
