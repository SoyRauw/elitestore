import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUpRight,
  MessageCircle,
  ShieldCheck,
  Truck,
} from 'lucide-react'
import { useProducts, useCategories } from '../../hooks/useProducts'
import { getVariantModels, getProductPriceRange } from '../../lib/sku'
import { WHATSAPP_NUMBER } from '../../lib/whatsapp'
import { usePageMeta } from '../../lib/seo'
import ProductCard from '../../components/store/ProductCard'
import { MEN_PREVIEW_CATEGORIES, MEN_PREVIEW_PRODUCTS } from '../../lib/menPreview'
import menMark from '../../assets/portal/men-mark-light.png'
import styles from './MenHome.module.css'

const MAX_SIZES = 6

const formatPrice = (value) => `$${Number(value || 0).toFixed(2)}`

const imageForProduct = (product) => {
  if (!product) return null
  const model = getVariantModels(product)[0]
  return model?.image || product.images?.[0] || null
}

const priceLabelForProduct = (product) => {
  const range = getProductPriceRange(product)
  if (!range.min && !range.max) return null
  if (range.min === range.max) return formatPrice(range.min)
  return `${formatPrice(range.min)} – ${formatPrice(range.max)}`
}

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
      .slice(0, 8)
  }, [preview, displayProducts, categories])

  const leadProduct = displayProducts[0] || null
  const leadModels = useMemo(
    () => (leadProduct ? getVariantModels(leadProduct) : []),
    [leadProduct]
  )
  const leadModel = leadModels[0] || null
  const leadImage = leadModel?.image || leadProduct?.images?.[0] || null
  const leadSizes = leadModel?.sizes || []
  const leadPrice = useMemo(
    () => (leadProduct ? priceLabelForProduct(leadProduct) : null),
    [leadProduct]
  )
  const leadCategory = leadProduct?.categories?.name || null
  const leadHref = leadProduct && !preview ? `/men/product/${leadProduct.id}` : null

  const collectionProducts = displayProducts.length > 1 ? displayProducts : []
  const collectionCount = Math.min(collectionProducts.length, 4)

  const editorialImages = useMemo(() => {
    const images = []
    const seen = new Set()
    displayProducts.slice(1).forEach((product) => {
      const image = imageForProduct(product)
      if (image && !seen.has(image)) {
        seen.add(image)
        images.push(image)
      }
    })
    return images.slice(0, 2)
  }, [displayProducts])

  const hasEditorialPair = editorialImages.length >= 2
  const mainEditorialImage = hasEditorialPair ? editorialImages[0] : null
  const smallEditorialImage = hasEditorialPair
    ? editorialImages[1]
    : (editorialImages[0] || leadImage)

  const marqueeItems = useMemo(() => {
    const names = displayCategories.map((category) => category.name)
    const base = ["ELITE STORE MEN'S", ...names, 'DROP 001']
    return Array.from({ length: 3 }).flatMap(() => base)
  }, [displayCategories])

  const catalogHref = preview ? '#coleccion' : '/men/catalog'

  return (
    <main className={styles.page}>
      {preview && (
        <div className={styles.previewBar}>
          <span className={styles.previewTag}>
            <span className={styles.previewDot} aria-hidden="true" />
            Vista previa de diseño
          </span>
          <span className={styles.previewNote}>
            Productos de muestra · no están a la venta
          </span>
          <Link to="/men" className={styles.previewLink}>
            Ver tienda real <ArrowUpRight size={13} />
          </Link>
        </div>
      )}

      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <motion.div
            className={styles.heroCopy}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className={styles.heroKicker}>
              <span className={styles.kickerLine} aria-hidden="true" />
              Drop 001{leadCategory ? ` · ${leadCategory}` : ''}
            </span>

            <h1 className={styles.heroTitle}>
              Lo esencial,
              <span className={styles.titleAccent}>
                bien hecho<i className={styles.titleDot} aria-hidden="true" />
              </span>
            </h1>

            <p className={styles.heroText}>
              Piezas elegidas por corte, caída y calidad. Para vestir todos
              los días sin pensarlo demasiado.
            </p>

            {leadProduct && (
              <div className={styles.heroProduct}>
                <span className={styles.heroProductLabel}>En portada</span>
                <div className={styles.heroProductRow}>
                  {leadHref ? (
                    <Link to={leadHref} className={styles.heroProductName}>
                      {leadProduct.name}
                    </Link>
                  ) : (
                    <span className={styles.heroProductName}>{leadProduct.name}</span>
                  )}
                  {leadPrice && (
                    <span className={styles.heroProductPrice}>{leadPrice}</span>
                  )}
                </div>
                <div className={styles.heroProductMeta}>
                  {leadCategory && <span>{leadCategory}</span>}
                  {leadSizes.length > 0 && (
                    <span>
                      Tallas {leadSizes.slice(0, MAX_SIZES).join(' · ')}
                      {leadSizes.length > MAX_SIZES ? ' +' : ''}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className={styles.heroActions}>
              {preview ? (
                <a href={catalogHref} className={styles.primaryBtn}>
                  Ver la colección <ArrowRight size={15} />
                </a>
              ) : leadHref ? (
                <Link to={leadHref} className={styles.primaryBtn}>
                  Ver la pieza <ArrowRight size={15} />
                </Link>
              ) : (
                <Link to="/men/catalog" className={styles.primaryBtn}>
                  Ver catálogo <ArrowRight size={15} />
                </Link>
              )}
              <Link to={catalogHref} className={styles.ghostBtn}>
                Todo el catálogo <ArrowUpRight size={15} />
              </Link>
            </div>
          </motion.div>

          <motion.div
            className={styles.heroMedia}
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          >
            {leadImage ? (
              <img
                src={leadImage}
                alt={leadProduct?.name || "Elite Store Men's"}
                className={styles.heroImage}
                loading="eager"
                fetchPriority="high"
              />
            ) : (
              <div className={styles.heroFallback}>
                <img src={menMark} alt="" className={styles.heroFallbackMark} />
                <span>DROP 001</span>
              </div>
            )}

            <span className={styles.mediaShade} aria-hidden="true" />
            <span className={styles.mediaLabel}>Elite Store Men&apos;s — 001</span>
            <span className={styles.mediaIndex} aria-hidden="true">01</span>
            {leadCategory && <span className={styles.mediaTag}>{leadCategory}</span>}
            {preview && <span className={styles.mediaPreviewTag}>Muestra</span>}
            {leadHref && (
              <Link
                to={leadHref}
                className={styles.mediaLink}
                aria-label={`Ver ${leadProduct.name}`}
              />
            )}
          </motion.div>
        </div>
      </section>

      <div className={styles.marquee} aria-hidden="true">
        <div className={styles.marqueeTrack}>
          {[0, 1].map((group) => (
            <div className={styles.marqueeGroup} key={group}>
              {marqueeItems.map((item, index) => (
                <span className={styles.marqueeItem} key={`${group}-${index}`}>
                  {item}
                  <span className={styles.marqueeStar}>✦</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {displayCategories.length > 0 && (
        <section className={styles.categoryBand}>
          <div className={styles.container}>
            <div className={styles.categoryHead}>
              <span className={styles.eyebrow}>Categorías</span>
              <span className={styles.categoryCount}>
                {displayProducts.length} {displayProducts.length === 1 ? 'pieza' : 'piezas'} en tienda
              </span>
            </div>
            <div className={styles.categoryRail}>
              {displayCategories.map((category) => (
                preview ? (
                  <span key={category.id} className={styles.categoryChip}>
                    {category.name}
                    <span className={styles.categoryChipCount}>{category.count}</span>
                  </span>
                ) : (
                  <Link
                    key={category.id}
                    to={`/men/catalog?category=${category.id}`}
                    className={styles.categoryChip}
                  >
                    {category.name}
                    <span className={styles.categoryChipCount}>{category.count}</span>
                  </Link>
                )
              ))}
            </div>
          </div>
        </section>
      )}

      {(loading && !preview) || collectionProducts.length > 0 ? (
        <section className={styles.collection} id="coleccion">
          <div className={styles.container}>
            <header className={styles.sectionHead}>
              <div>
                <span className={styles.eyebrow}>En tienda</span>
                <h2 className={styles.sectionTitle}>La colección</h2>
              </div>
              <Link to={catalogHref} className={styles.sectionLink}>
                Ver catálogo <ArrowRight size={14} />
              </Link>
            </header>

            {loading && !preview ? (
              <div className={`${styles.productsGrid} ${styles.grid4}`}>
                {[1, 2, 3, 4].map((item) => (
                  <div key={item} className={`skeleton ${styles.productSkeleton}`} />
                ))}
              </div>
            ) : (
              <div
                className={`${styles.productsGrid} ${
                  styles[`grid${collectionCount}`] || styles.grid4
                }`}
              >
                {collectionProducts.map((product, index) => (
                  <ProductCard key={product.id} product={product} index={index} preview={preview} />
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}

      <section className={styles.editorial}>
        <div className={styles.container}>
          <div className={styles.editorialGrid}>
            <div className={styles.editorialCopy}>
              <span className={styles.eyebrow}>La selección</span>
              <h2 className={styles.editorialTitle}>
                Pocas piezas.
                <span>Las correctas.</span>
              </h2>
              <p className={styles.editorialText}>
                No llenamos la tienda de todo. Elegimos denim, básicos y calzado
                que combinan entre sí y aguantan el uso diario.
              </p>

              {displayCategories.length > 0 && (
                <ul className={styles.editorialList}>
                  {displayCategories.slice(0, 3).map((category, index) => (
                    <li key={category.id}>
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      {category.name}
                    </li>
                  ))}
                </ul>
              )}

              <Link to={catalogHref} className={styles.textLink}>
                Conocer la colección <ArrowRight size={14} />
              </Link>
            </div>

            <div className={styles.editorialVisualWrap}>
              {!mainEditorialImage && !smallEditorialImage ? (
                <div className={styles.brandPanel}>
                  <span className={styles.brandBoardTop}>Elite Store Men&apos;s</span>
                  <img src={menMark} alt="" className={styles.brandPanelMark} />
                  <div className={styles.brandBoardFoot}>
                    <span>Drop 001</span>
                    <span>Est. 2026</span>
                  </div>
                </div>
              ) : (
                <div className={styles.editorialVisual}>
                  {mainEditorialImage ? (
                    <figure className={styles.collageMain}>
                      <img src={mainEditorialImage} alt="" loading="lazy" decoding="async" />
                      <figcaption className={styles.collageCaption}>
                        <span>Drop 001</span>
                        <strong>Selección Men&apos;s</strong>
                      </figcaption>
                    </figure>
                  ) : (
                    <div className={`${styles.collageMain} ${styles.brandBoard}`}>
                      <span className={styles.brandBoardTop}>Elite Store Men&apos;s</span>
                      <img src={menMark} alt="" className={styles.brandBoardMark} />
                      <div className={styles.brandBoardFoot}>
                        <span>Drop 001</span>
                        <span>Est. 2026</span>
                      </div>
                    </div>
                  )}

                  <div className={styles.collageSide}>
                    {smallEditorialImage ? (
                      <>
                        <figure className={styles.collageSmall}>
                          <img src={smallEditorialImage} alt="" loading="lazy" decoding="async" />
                        </figure>
                        <div className={styles.brandTile}>
                          <span className={styles.brandTileIndex} aria-hidden="true">01</span>
                          <div className={styles.brandTileMeta}>
                            <span>Selección curada</span>
                            <strong>Drop 001</strong>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className={`${styles.brandTile} ${styles.brandTileTall}`}>
                        <span className={styles.brandTileIndex} aria-hidden="true">01</span>
                        <div className={styles.brandTileMeta}>
                          <span>Elite Store Men&apos;s</span>
                          <strong>Drop 001</strong>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className={styles.services}>
        <div className={styles.container}>
          <div className={styles.servicesGrid}>
            <div className={styles.service}>
              <Truck size={20} className={styles.serviceIcon} />
              <div>
                <strong>Envío coordinado</strong>
                <span>Te acompañamos hasta la entrega.</span>
              </div>
            </div>
            <a
              className={styles.service}
              href={`https://wa.me/${WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={20} className={styles.serviceIcon} />
              <div>
                <strong>Asesoría por WhatsApp</strong>
                <span>Resolvemos tallas y disponibilidad.</span>
              </div>
            </a>
            <div className={styles.service}>
              <ShieldCheck size={20} className={styles.serviceIcon} />
              <div>
                <strong>Compra segura</strong>
                <span>Pedido confirmado antes de despachar.</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
