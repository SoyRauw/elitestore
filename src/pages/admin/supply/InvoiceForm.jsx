import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Image as ImageIcon,
  Link2,
  Loader2,
  PackagePlus,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { runInvoiceOcr } from '../../../lib/receiptOcr'
import {
  normalizeSupplierDescription,
  pickDefaultVariant,
  suggestProducts,
} from '../../../lib/productMatch'
import {
  PAYMENT_METHODS,
  emptyInvoice,
  emptyInvoiceItem,
  formatDate,
  invoiceExpectedTotal,
  invoiceImageUrl,
  invoiceItemsTotal,
  itemLineTotal,
  itemUnitCost,
  money,
  numberValue,
  round2,
  todayISO,
  uploadInvoiceImage,
  variantLabel,
} from '../../../lib/supply'
import CreateProductModal from './CreateProductModal'
import styles from '../AdminSupply.module.css'

const PAYMENT_OPTIONS = PAYMENT_METHODS

const buildItem = (item, index) => ({
  ...emptyInvoiceItem(),
  id: item.id || `temp-${index}-${Math.random().toString(36).slice(2)}`,
  description: item.description || '',
  raw_description: item.raw_description || item.description || '',
  quantity: item.quantity ?? 1,
  unit_price: item.unit_price ?? '',
  discount: item.discount ?? '',
  savings: item.savings ?? '',
  line_total: item.line_total ?? '',
  product_id: item.product_id || null,
  variant_id: item.variant_id || null,
  update_cost: true,
})

const buildInitial = (invoice) => {
  if (!invoice) return emptyInvoice()
  const items = (invoice.purchase_invoice_items || [])
    .slice()
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map(buildItem)
  return {
    ...emptyInvoice(),
    id: invoice.id,
    supplier: invoice.supplier || '',
    invoice_number: invoice.invoice_number || '',
    purchase_date: invoice.purchase_date || todayISO(),
    subtotal: invoice.subtotal ?? '',
    tax: invoice.tax ?? '',
    discount: invoice.discount ?? '',
    total: invoice.total ?? '',
    savings: invoice.savings ?? '',
    payment_method: invoice.payment_method || 'tarjeta',
    payment_reference: invoice.payment_reference || '',
    paid_by: invoice.paid_by || '',
    status: invoice.status || 'confirmada',
    image_path: invoice.image_path || null,
    ocr_text: invoice.ocr_text || '',
    notes: invoice.notes || '',
    items: items.length ? items : [emptyInvoiceItem()],
  }
}

export default function InvoiceForm({ invoice, products, categories, aliases, userId, onClose, onSaved }) {
  const [form, setForm] = useState(() => buildInitial(invoice))
  const [createdProducts, setCreatedProducts] = useState([])
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)
  const [originalImagePath, setOriginalImagePath] = useState(invoice?.image_path || null)
  const [removeOriginalImage, setRemoveOriginalImage] = useState(false)
  const [ocrRunning, setOcrRunning] = useState(false)
  const [ocrProgress, setOcrProgress] = useState(0)
  const [ocrStatus, setOcrStatus] = useState('')
  const [ocrWarnings, setOcrWarnings] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [createForItem, setCreateForItem] = useState(null)
  const fileRef = useRef(null)
  const previewUrlRef = useRef(null)

  const allProducts = useMemo(() => (
    [...products, ...createdProducts].filter(
      (product, index, list) => list.findIndex((item) => item.id === product.id) === index
    )
  ), [products, createdProducts])

  const productById = useMemo(() => (
    new Map(allProducts.map((product) => [product.id, product]))
  ), [allProducts])

  const itemSuggestions = useMemo(() => {
    const map = new Map()
    form.items.forEach((item) => {
      map.set(item.id, item.description?.trim() ? suggestProducts(item.description, allProducts, aliases) : [])
    })
    return map
  }, [form.items, allProducts, aliases])

  useEffect(() => {
    let active = true
    if (!invoice?.image_path) return () => { active = false }
    invoiceImageUrl(invoice.image_path).then((url) => {
      if (active && url) setImagePreview(url)
    })
    return () => { active = false }
  }, [invoice?.image_path])

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
  }, [])

  const setHeader = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }))
  }

  const updateItem = (id, patch) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item) => {
        if (item.id !== id) return item
        const next = { ...item, ...patch }
        if (['quantity', 'unit_price', 'discount'].some((field) => field in patch)) {
          next.line_total = round2(
            (numberValue(next.quantity) || 1) * numberValue(next.unit_price) - numberValue(next.discount)
          )
        }
        if ('description' in patch) next.raw_description = patch.raw_description ?? patch.description
        return next
      }),
    }))
  }

  const addItem = () => {
    setForm((current) => ({ ...current, items: [...current.items, emptyInvoiceItem()] }))
  }

  const removeItem = (id) => {
    setForm((current) => ({
      ...current,
      items: current.items.length > 1
        ? current.items.filter((item) => item.id !== id)
        : [emptyInvoiceItem()],
    }))
  }

  const linkProduct = (itemId, product, variantId) => {
    if (!product) return
    const variant = variantId
      ? (product.product_variants || []).find((item) => item.id === variantId)
      : pickDefaultVariant(product)
    updateItem(itemId, {
      product_id: product.id,
      variant_id: variant?.id || null,
    })
  }

  const unlinkProduct = (itemId) => {
    updateItem(itemId, { product_id: null, variant_id: null })
  }

  const changeVariant = (itemId, variantId) => {
    updateItem(itemId, { variant_id: variantId || null })
  }

  const handleFile = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Por ahora sube una foto de la factura (JPG, PNG o WebP).')
      return
    }
    setError('')
    setRemoveOriginalImage(false)
    setImageFile(file)
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    const objectUrl = URL.createObjectURL(file)
    previewUrlRef.current = objectUrl
    setImagePreview(objectUrl)
    setOcrWarnings([])
    setOcrRunning(true)
    setOcrProgress(0)
    setOcrStatus('Preparando OCR...')

    try {
      const { text, parsed } = await runInvoiceOcr(file, (progress, status) => {
        setOcrProgress(progress)
        setOcrStatus(status)
      })

      const parsedItems = (parsed.items || []).map((item) => {
        const suggestions = suggestProducts(item.description, allProducts, aliases)
        const aliasMatch = suggestions.find((suggestion) => suggestion.fromAlias)
        const linked = aliasMatch
          ? linkData(aliasMatch.product, aliasMatch.variantId)
          : { product_id: null, variant_id: null }
        return {
          ...emptyInvoiceItem(),
          description: item.description,
          raw_description: item.rawDescription || item.description,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          discount: item.discount,
          savings: item.savings,
          line_total: item.lineTotal,
          ...linked,
        }
      })

      const parsedItemsTotal = round2(parsedItems.reduce((sum, item) => sum + itemLineTotal(item), 0))
      const parsedSubtotal = parsed.subtotal || parsedItemsTotal
      const parsedTax = parsed.tax || 0
      const parsedDiscount = parsed.discount || 0
      const parsedTotal = parsed.total || round2(parsedSubtotal + parsedTax - parsedDiscount)

      setForm((current) => ({
        ...current,
        supplier: parsed.supplier || current.supplier,
        invoice_number: parsed.invoiceNumber || current.invoice_number,
        purchase_date: parsed.purchaseDate || current.purchase_date,
        subtotal: parsedSubtotal || current.subtotal,
        tax: parsedTax || current.tax,
        discount: parsedDiscount || current.discount,
        total: parsedTotal || current.total,
        savings: parsed.savings || current.savings,
        payment_method: parsed.paymentMethod && parsed.paymentMethod !== 'otro'
          ? parsed.paymentMethod
          : current.payment_method,
        payment_reference: parsed.paymentReference || current.payment_reference,
        ocr_text: text,
        items: parsedItems.length ? parsedItems : current.items,
      }))
      setOcrWarnings(parsed.warnings || [])
      setOcrStatus('Lectura terminada. Revisa los renglones.')
    } catch (ocrError) {
      console.error('OCR error:', ocrError)
      setError('No se pudo leer la factura automáticamente. La foto quedó cargada; puedes llenar los renglones a mano.')
      setOcrStatus('')
    } finally {
      setOcrRunning(false)
    }
  }

  const handleRemoveImage = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setImageFile(null)
    setImagePreview(null)
    setRemoveOriginalImage(true)
    setHeader('image_path', null)
  }

  const itemsTotal = invoiceItemsTotal(form.items)
  const expectedTotal = invoiceExpectedTotal({ ...form, items: form.items })
  const hasDeclaredTotal = form.total !== '' && form.total != null
  const declaredTotal = numberValue(form.total)
  const difference = round2(declaredTotal - expectedTotal)
  const effectiveTotalsMatch = !hasDeclaredTotal || Math.abs(difference) <= 0.02

  const handleSave = async () => {
    setError('')
    const cleanItems = form.items.filter((item) => item.description.trim() && numberValue(item.quantity) > 0)
    if (!form.supplier.trim()) {
      setError('Escribe el proveedor.')
      return
    }
    if (!form.purchase_date) {
      setError('Selecciona la fecha de la factura.')
      return
    }
    if (cleanItems.length === 0) {
      setError('Agrega al menos un renglón con descripción y cantidad.')
      return
    }

    setSaving(true)
    try {
      let imagePath = form.image_path || null
      if (imageFile) {
        imagePath = await uploadInvoiceImage(imageFile)
        if (originalImagePath && originalImagePath !== imagePath) {
          await supabase.storage.from('purchase-invoices').remove([originalImagePath]).catch(() => {})
        }
      } else if (!imagePath && originalImagePath && removeOriginalImage) {
        await supabase.storage.from('purchase-invoices').remove([originalImagePath]).catch(() => {})
      }

      const total = hasDeclaredTotal ? declaredTotal : expectedTotal
      const payload = {
        store_id: 'usa',
        supplier: form.supplier.trim(),
        invoice_number: form.invoice_number.trim() || null,
        purchase_date: form.purchase_date,
        subtotal: numberValue(form.subtotal) || itemsTotal,
        tax: numberValue(form.tax),
        discount: numberValue(form.discount),
        total,
        savings: numberValue(form.savings),
        currency: 'USD',
        payment_method: form.payment_method,
        payment_reference: form.payment_reference.trim() || null,
        paid_by: form.paid_by.trim() || null,
        status: effectiveTotalsMatch ? 'confirmada' : 'borrador',
        image_path: imagePath,
        ocr_text: form.ocr_text || null,
        notes: form.notes.trim() || null,
        updated_at: new Date().toISOString(),
      }

      let invoiceId = invoice?.id
      if (invoiceId) {
        const { error: updateError } = await supabase
          .from('purchase_invoices')
          .update(payload)
          .eq('id', invoiceId)
        if (updateError) throw updateError
        const { error: deleteError } = await supabase
          .from('purchase_invoice_items')
          .delete()
          .eq('invoice_id', invoiceId)
        if (deleteError) throw deleteError
      } else {
        const { data, error: insertError } = await supabase
          .from('purchase_invoices')
          .insert([{ ...payload, created_by: userId || null }])
          .select('id')
          .single()
        if (insertError) throw insertError
        invoiceId = data.id
      }

      const itemRows = cleanItems.map((item, index) => ({
        invoice_id: invoiceId,
        description: item.description.trim(),
        raw_description: item.raw_description || item.description.trim(),
        quantity: numberValue(item.quantity) || 1,
        unit_price: numberValue(item.unit_price),
        discount: numberValue(item.discount),
        savings: numberValue(item.savings),
        line_total: itemLineTotal(item),
        unit_cost: itemUnitCost(item),
        product_id: item.product_id || null,
        variant_id: item.variant_id || null,
        sort_order: index,
      }))
      const { error: itemsError } = await supabase
        .from('purchase_invoice_items')
        .insert(itemRows)
      if (itemsError) throw itemsError

      const aliasMap = new Map()
      cleanItems.forEach((item) => {
        if (!item.product_id) return
        const raw = (item.raw_description || item.description).trim()
        aliasMap.set(normalizeSupplierDescription(raw), {
          supplier: payload.supplier,
          raw_description: raw,
          normalized_description: normalizeSupplierDescription(raw),
          product_id: item.product_id,
          variant_id: item.variant_id || null,
          created_by: userId || null,
          updated_at: new Date().toISOString(),
        })
      })
      if (aliasMap.size > 0) {
        const { error: aliasError } = await supabase
          .from('purchase_item_aliases')
          .upsert(Array.from(aliasMap.values()), { onConflict: 'normalized_description' })
        if (aliasError) throw aliasError
      }

      for (const item of cleanItems) {
        if (!item.product_id || item.update_cost === false) continue
        const product = productById.get(item.product_id)
        if (!product) continue
        const newCost = itemUnitCost(item)
        if (newCost <= 0) continue
        if (product.cost_updated_at && payload.purchase_date < product.cost_updated_at) continue
        const { error: costError } = await supabase
          .from('products')
          .update({ cost_price: newCost, cost_updated_at: payload.purchase_date })
          .eq('id', item.product_id)
        if (costError) throw costError
      }

      const { error: ledgerDeleteError } = await supabase
        .from('zelle_ledger')
        .delete()
        .eq('invoice_id', invoiceId)
        .eq('type', 'purchase')
      if (ledgerDeleteError) throw ledgerDeleteError

      if (form.payment_method === 'zelle' && total > 0) {
        const { error: ledgerError } = await supabase
          .from('zelle_ledger')
          .insert([{
            entry_date: payload.purchase_date,
            type: 'purchase',
            direction: 'out',
            amount: total,
            store_id: 'usa',
            description: `Compra ${payload.supplier}`,
            reference: payload.invoice_number || null,
            invoice_id: invoiceId,
            created_by: userId || null,
          }])
        if (ledgerError) throw ledgerError
      }

      onSaved()
    } catch (saveError) {
      console.error('Error guardando factura:', saveError)
      setError(saveError.message || 'No se pudo guardar la factura.')
    } finally {
      setSaving(false)
    }
  }

  const hasImage = Boolean(imagePreview)
  const createProductItem = createForItem
    ? form.items.find((item) => item.id === createForItem)
    : null

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={`${styles.modal} ${styles.modalWide}`} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>{invoice ? 'Editar factura' : 'Nueva factura de compra'}</h2>
            <p className={styles.cardSubtitle}>Sube la foto, revisa el OCR y vincula los productos.</p>
          </div>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className={styles.modalBody}>
          {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}
          {ocrWarnings.length > 0 && (
            <div className={styles.warningBanner}>
              <AlertTriangle size={16} />
              <div>
                {ocrWarnings.map((warning) => <div key={warning}>{warning}</div>)}
              </div>
            </div>
          )}

          <div className={styles.invoiceLayout}>
            <div className={styles.imagePanel}>
              {hasImage ? (
                <img src={imagePreview} alt="Factura" className={styles.imagePreview} />
              ) : (
                <div className={styles.imagePlaceholder}>
                  <ImageIcon size={32} />
                  <span>Sube una foto de la factura para leerla con OCR o llenarla a mano.</span>
                </div>
              )}

              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => handleFile(event.target.files?.[0])}
              />

              <div className={styles.ocrControls}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSecondary}`}
                  onClick={() => fileRef.current?.click()}
                  disabled={ocrRunning || saving}
                >
                  <Upload size={14} /> {hasImage ? 'Cambiar foto' : 'Subir factura'}
                </button>
                {hasImage && (
                  <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={handleRemoveImage} disabled={ocrRunning || saving}>
                    <Trash2 size={14} /> Quitar
                  </button>
                )}
              </div>

              {ocrRunning && (
                <>
                  <div className={styles.progress}>
                    <div className={styles.progressBar} style={{ width: `${Math.round(ocrProgress * 100)}%` }} />
                  </div>
                  <p className={styles.hint}>{ocrStatus || 'Leyendo factura...'}</p>
                </>
              )}
              {!ocrRunning && ocrStatus && <p className={styles.hint}>{ocrStatus}</p>}

              {form.ocr_text && (
                <details style={{ marginTop: '0.6rem' }}>
                  <summary className={styles.hint} style={{ cursor: 'pointer' }}>Ver texto leído por el OCR</summary>
                  <pre className={styles.ocrText}>{form.ocr_text}</pre>
                </details>
              )}
            </div>

            <div>
              <div className={styles.formGrid3}>
                <div className={styles.field}>
                  <label className={styles.label}>Proveedor *</label>
                  <input className="input" value={form.supplier} onChange={(event) => setHeader('supplier', event.target.value)} placeholder="Publix, Walmart..." />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Fecha *</label>
                  <input className="input" type="date" value={form.purchase_date} onChange={(event) => setHeader('purchase_date', event.target.value)} />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Número / referencia</label>
                  <input className="input" value={form.invoice_number} onChange={(event) => setHeader('invoice_number', event.target.value)} placeholder="Opcional" />
                </div>
              </div>

              <div className={styles.formGrid3} style={{ marginTop: '0.7rem' }}>
                <div className={styles.field}>
                  <label className={styles.label}>Método de pago</label>
                  <select className="input" value={form.payment_method} onChange={(event) => setHeader('payment_method', event.target.value)}>
                    {PAYMENT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Referencia / últimos 4</label>
                  <input className="input" value={form.payment_reference} onChange={(event) => setHeader('payment_reference', event.target.value)} placeholder="4262" />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Pagó</label>
                  <input className="input" value={form.paid_by} onChange={(event) => setHeader('paid_by', event.target.value)} placeholder="Tío, empresa..." />
                </div>
              </div>

              <div className={styles.formSection}>
                <h3 className={styles.formSectionTitle}><Link2 size={16} /> Renglones y productos</h3>
                <div className={styles.itemsList}>
                  {form.items.map((item, index) => {
                    const linkedProduct = item.product_id ? productById.get(item.product_id) : null
                    const suggestions = itemSuggestions.get(item.id) || []
                    const canUpdateCost = !linkedProduct?.cost_updated_at || form.purchase_date >= linkedProduct.cost_updated_at
                    return (
                      <div className={styles.itemCard} key={item.id}>
                        <div className={styles.itemHeader}>
                          <span className={styles.itemIndex}>Renglón {String(index + 1).padStart(2, '0')}</span>
                          <button type="button" className={`${styles.btn} ${styles.btnDanger} ${styles.btnSmall}`} onClick={() => removeItem(item.id)}>
                            <Trash2 size={12} /> Quitar
                          </button>
                        </div>

                        <div className={styles.itemGrid}>
                          <div className={styles.field} style={{ gridColumn: '1 / -1' }}>
                            <label className={styles.label}>Descripción</label>
                            <input
                              className="input"
                              value={item.description}
                              onChange={(event) => updateItem(item.id, { description: event.target.value })}
                              placeholder="Krnl Sns Pcprn Wht Chdr"
                            />
                          </div>
                          <div className={styles.field}>
                            <label className={styles.label}>Cant.</label>
                            <input className="input" type="number" min="0" step="0.01" value={item.quantity} onChange={(event) => updateItem(item.id, { quantity: event.target.value })} />
                          </div>
                          <div className={styles.field}>
                            <label className={styles.label}>Precio unit.</label>
                            <input className="input" type="number" min="0" step="0.01" value={item.unit_price} onChange={(event) => updateItem(item.id, { unit_price: event.target.value })} />
                          </div>
                          <div className={styles.field}>
                            <label className={styles.label}>Descuento</label>
                            <input className="input" type="number" min="0" step="0.01" value={item.discount} onChange={(event) => updateItem(item.id, { discount: event.target.value })} />
                          </div>
                          <div className={styles.field}>
                            <label className={styles.label}>Total línea</label>
                            <input className="input" type="number" min="0" step="0.01" value={item.line_total} onChange={(event) => updateItem(item.id, { line_total: event.target.value })} />
                          </div>
                        </div>

                        {numberValue(item.savings) > 0 && (
                          <p className={styles.hint} style={{ marginTop: '0.35rem' }}>
                            Ahorro informativo del recibo: {money(item.savings)}. No se resta del total pagado.
                          </p>
                        )}

                        {linkedProduct ? (
                          <div className={styles.linkedProduct}>
                            <div className={styles.linkedProductInfo}>
                              <span className={styles.linkedProductName}>{linkedProduct.name}</span>
                              <span className={styles.linkedProductMeta}>
                                Costo actual {money(linkedProduct.cost_price)} · Stock {(linkedProduct.product_variants || []).reduce((sum, variant) => sum + (Number(variant.stock) || 0), 0)}
                              </span>
                              <div className={styles.costCompare}>
                                Costo de esta compra: <span className={styles.costNew}>{money(itemUnitCost(item))}</span>
                                {linkedProduct.cost_updated_at && (
                                  <span>· último costo {formatDate(linkedProduct.cost_updated_at)}</span>
                                )}
                              </div>
                              {!canUpdateCost && (
                                <span className={styles.hint}>La factura es anterior al último costo. No se actualizará automáticamente.</span>
                              )}
                            </div>
                            <div className={styles.linkActions}>
                              {(linkedProduct.product_variants || []).length > 1 && (
                                <select
                                  className={`input ${styles.variantSelect}`}
                                  value={item.variant_id || ''}
                                  onChange={(event) => changeVariant(item.id, event.target.value)}
                                >
                                  <option value="">Sin variante</option>
                                  {(linkedProduct.product_variants || []).map((variant) => (
                                    <option key={variant.id} value={variant.id}>
                                      {variantLabel(variant)} · stock {variant.stock || 0}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <label className={styles.checkRow}>
                                <input
                                  type="checkbox"
                                  checked={item.update_cost !== false && canUpdateCost}
                                  disabled={!canUpdateCost}
                                  onChange={(event) => updateItem(item.id, { update_cost: event.target.checked })}
                                />
                                Actualizar costo
                              </label>
                              <button type="button" className={`${styles.btn} ${styles.btnGhost} ${styles.btnSmall}`} onClick={() => unlinkProduct(item.id)}>
                                Cambiar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className={styles.suggestions}>
                            <div className={styles.suggestionsLabel}><Link2 size={12} /> Productos relacionados</div>
                            {suggestions.length > 0 ? (
                              <div className={styles.suggestionList}>
                                {suggestions.map((suggestion) => {
                                  const product = suggestion.product
                                  const image = product.images?.[0] || product.product_variants?.find((variant) => variant.image)?.image
                                  return (
                                    <button
                                      type="button"
                                      key={product.id}
                                      className={styles.suggestion}
                                      onClick={() => linkProduct(item.id, product, suggestion.variantId)}
                                    >
                                      {image ? (
                                        <img src={image} alt="" className={styles.suggestionImage} loading="lazy" />
                                      ) : (
                                        <span className={`${styles.suggestionImage} ${styles.suggestionImageEmpty}`}>—</span>
                                      )}
                                      <span className={styles.suggestionInfo}>
                                        <span className={styles.suggestionName}>{product.name}</span>
                                        <span className={styles.suggestionMeta}>
                                          Costo {money(product.cost_price)} · Stock {(product.product_variants || []).reduce((sum, variant) => sum + (Number(variant.stock) || 0), 0)}
                                        </span>
                                      </span>
                                    </button>
                                  )
                                })}
                              </div>
                            ) : (
                              <p className={styles.hint}>No encontré productos parecidos. Puedes crear uno nuevo.</p>
                            )}
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSmall}`}
                              style={{ marginTop: '0.45rem' }}
                              onClick={() => setCreateForItem(item.id)}
                            >
                              <PackagePlus size={13} /> Crear producto desde este renglón
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={addItem} style={{ marginTop: '0.6rem' }}>
                  <Plus size={14} /> Agregar renglón
                </button>
              </div>

              <div className={styles.totalsBox}>
                <div className={styles.formGrid3}>
                  <div className={styles.field}>
                    <label className={styles.label}>Subtotal</label>
                    <input className="input" type="number" min="0" step="0.01" value={form.subtotal} onChange={(event) => setHeader('subtotal', event.target.value)} placeholder={itemsTotal.toFixed(2)} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Impuesto</label>
                    <input className="input" type="number" min="0" step="0.01" value={form.tax} onChange={(event) => setHeader('tax', event.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Descuento</label>
                    <input className="input" type="number" min="0" step="0.01" value={form.discount} onChange={(event) => setHeader('discount', event.target.value)} />
                  </div>
                </div>
                <div className={styles.formGrid3} style={{ marginTop: '0.55rem' }}>
                  <div className={styles.field}>
                    <label className={styles.label}>Total pagado *</label>
                    <input className="input" type="number" min="0" step="0.01" value={form.total} onChange={(event) => setHeader('total', event.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Ahorro del recibo</label>
                    <input className="input" type="number" min="0" step="0.01" value={form.savings} onChange={(event) => setHeader('savings', event.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Diferencia</label>
                    <div className={styles.totalsRow} style={{ padding: 0 }}>
                      <strong className={difference === 0 ? '' : styles.diffWarning}>
                        {hasDeclaredTotal ? money(difference) : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
                <div className={styles.totalsRow} style={{ marginTop: '0.4rem' }}>
                  <span>Renglones suman</span>
                  <strong>{money(itemsTotal)}</strong>
                </div>
                <div className={`${styles.totalsRow} ${styles.totalsStrong}`}>
                  <span>Total esperado</span>
                  <strong>{money(expectedTotal)}</strong>
                </div>
                {hasDeclaredTotal && !effectiveTotalsMatch && (
                  <p className={styles.diffWarning}>
                    El total pagado no coincide con los renglones + impuesto - descuento. Se guardará como borrador.
                  </p>
                )}
              </div>

              <div className={styles.formSection}>
                <div className={styles.field}>
                  <label className={styles.label}>Notas</label>
                  <textarea className="input" rows={2} value={form.notes} onChange={(event) => setHeader('notes', event.target.value)} placeholder="Opcional" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleSave} disabled={saving || ocrRunning}>
            {saving ? <><Loader2 size={14} className={styles.spin} /> Guardando...</> : <><Check size={14} /> Guardar factura</>}
          </button>
        </div>
      </div>

      {createProductItem && (
        <CreateProductModal
          item={createProductItem}
          supplier={form.supplier}
          categories={categories}
          onClose={() => setCreateForItem(null)}
          onCreated={(product) => {
            setCreatedProducts((current) => [...current, product])
            linkProduct(createProductItem.id, product, product.product_variants?.[0]?.id)
            setCreateForItem(null)
          }}
        />
      )}
    </div>
  )
}

function linkData(product, variantId) {
  if (!product) return { product_id: null, variant_id: null }
  const variant = variantId
    ? (product.product_variants || []).find((item) => item.id === variantId)
    : pickDefaultVariant(product)
  return {
    product_id: product.id,
    variant_id: variant?.id || null,
  }
}
