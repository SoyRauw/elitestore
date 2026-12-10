/**
 * Sugerencias de productos del catálogo para renglones de facturas.
 * Usa coincidencia por tokens y memoria de descripciones (aliases).
 */

const normalize = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const STOPWORDS = new Set(['the', 'and', 'with', 'for', 'de', 'del', 'la', 'el', 'los', 'las', 'con', 'sin', 'por'])

const tokensOf = (value) => normalize(value)
  .split(' ')
  .filter((token) => token.length >= 2 && !STOPWORDS.has(token))

const commonPrefix = (a, b) => {
  const max = Math.min(a.length, b.length)
  let index = 0
  while (index < max && a[index] === b[index]) index += 1
  return index
}

const skeletonOf = (token) => token.replace(/[aeiou]/g, '')

const sortedChars = (value) => value.split('').sort().join('')

const levenshtein = (a, b) => {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  const current = new Array(b.length + 1)
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost)
    }
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j]
  }
  return previous[b.length]
}

const tokenScore = (rawToken, productToken) => {
  if (rawToken === productToken) return 1
  const prefix = commonPrefix(rawToken, productToken)
  if (prefix >= 2) {
    const min = Math.min(rawToken.length, productToken.length)
    const max = Math.max(rawToken.length, productToken.length)
    return 0.72 + 0.25 * (min / max)
  }
  const rawSkeleton = skeletonOf(rawToken)
  const productSkeleton = skeletonOf(productToken)
  if (rawSkeleton && productSkeleton) {
    if (rawSkeleton === productSkeleton) return 0.86
    const min = Math.min(rawSkeleton.length, productSkeleton.length)
    const distance = levenshtein(rawSkeleton, productSkeleton)
    if (distance <= 1 && min >= 3) return 0.68
    if (distance === 2 && min >= 4) return 0.6
    if (distance === 2 && min >= 3 && sortedChars(rawSkeleton) === sortedChars(productSkeleton)) return 0.62
  }
  if (rawToken.length >= 4 && productToken.length >= 4) {
    const distance = levenshtein(rawToken, productToken)
    if (distance <= 1) return 0.68
    if (distance === 2 && rawToken.length >= 6) return 0.5
  }
  return 0
}

export function scoreDescription(description, productName) {
  const rawTokens = tokensOf(description)
  const productTokens = tokensOf(productName)
  if (!rawTokens.length || !productTokens.length) return 0

  let total = 0
  let matched = 0
  rawTokens.forEach((rawToken) => {
    let best = 0
    productTokens.forEach((productToken) => {
      const score = tokenScore(rawToken, productToken)
      if (score > best) best = score
    })
    total += best
    if (best >= 0.6) matched += 1
  })

  const coverage = matched / rawTokens.length
  const base = total / rawTokens.length
  return base * 0.7 + coverage * 0.3
}

export function normalizeSupplierDescription(value) {
  return normalize(value)
}

export function suggestProducts(description, products, aliases = [], limit = 3) {
  const normalized = normalize(description)
  if (!normalized) return []

  const byId = new Map((products || []).map((product) => [product.id, product]))
  const alias = (aliases || []).find((item) => item.normalized_description === normalized)
  const aliasProduct = alias ? byId.get(alias.product_id) : null

  const results = []
  if (aliasProduct) {
    results.push({
      product: aliasProduct,
      score: 1.2,
      variantId: alias.variant_id || null,
      fromAlias: true,
    })
  }

  ;(products || []).forEach((product) => {
    if (aliasProduct && aliasProduct.id === product.id) return
    const nameScore = scoreDescription(description, product.name)
    const categoryScore = product.categories?.name
      ? scoreDescription(description, product.categories.name) * 0.25
      : 0
    const variantScore = (product.product_variants || []).reduce((best, variant) => {
      const text = [variant.variant_name, variant.color, variant.size].filter(Boolean).join(' ')
      return Math.max(best, scoreDescription(description, text) * 0.2)
    }, 0)
    const score = Math.max(nameScore, categoryScore, variantScore)
    if (score > 0.28) results.push({ product, score, variantId: null, fromAlias: false })
  })

  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

export function pickDefaultVariant(product) {
  const variants = product?.product_variants || []
  if (!variants.length) return null
  return variants.find((variant) => Number(variant.stock) > 0) || variants[0]
}

export function productDisplayName(product) {
  return product?.name || 'Producto'
}
