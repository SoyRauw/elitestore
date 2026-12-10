import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Check, Loader2, PackagePlus, X } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import {
  generateCategoryPrefix,
  generateProductCode,
  generateVariantCode,
} from '../../../lib/sku'
import {
  itemUnitCost,
  money,
  numberValue,
  round2,
} from '../../../lib/supply'
import styles from '../AdminSupply.module.css'

const titleCase = (value) => String(value || '')
  .toLowerCase()
  .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())

export default function CreateProductModal({ item, supplier, categories, onClose, onCreated }) {
  const unitCost = itemUnitCost(item)
  const [form, setForm] = useState({
    name: titleCase(item.description),
    category_id: '',
    sale_price: unitCost > 0 ? String(round2(unitCost * 1.5)) : '',
    size: 'Única',
    description: item.description || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  const handleCreate = async () => {
    setError('')
    const category = categories.find((itemCategory) => itemCategory.id === form.category_id)
    if (!form.name.trim()) {
      setError('Escribe el nombre del producto.')
      return
    }
    if (!category) {
      setError('Selecciona una categoría.')
      return
    }
    const salePrice = numberValue(form.sale_price)
    if (salePrice <= 0) {
      setError('Escribe un precio de venta mayor a cero.')
      return
    }

    setSaving(true)
    try {
      const prefix = category.prefix || generateCategoryPrefix(
        category.name,
        categories.map((itemCategory) => itemCategory.prefix).filter(Boolean)
      )
      const { data: existing, error: existingError } = await supabase
        .from('products')
        .select('id')
        .eq('store_id', 'usa')
        .like('id', `${prefix}-%`)
      if (existingError) throw existingError

      const productId = generateProductCode(prefix, (existing || []).map((product) => product.id))
      const variantSku = generateVariantCode(productId, form.size, [])

      const productPayload = {
        id: productId,
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: salePrice,
        wholesale_price: 0,
        min_wholesale_qty: 0,
        category_id: category.id,
        store_id: 'usa',
        featured: false,
        active: false,
        images: [],
        cost_price: unitCost,
        shipping_cost: 0,
        freight_cost: 0,
        profit_margin: 0,
        updated_at: new Date().toISOString(),
      }
      const { error: productError } = await supabase
        .from('products')
        .insert([productPayload])
      if (productError) throw productError

      const variantPayload = {
        product_id: productId,
        sku: variantSku,
        barcode: variantSku,
        color: null,
        variant_name: null,
        size: form.size.trim() || 'Única',
        price: salePrice,
        wholesale_price: 0,
        stock: 0,
        image: null,
        images: [],
      }
      const { data: variant, error: variantError } = await supabase
        .from('product_variants')
        .insert([variantPayload])
        .select('*')
        .single()
      if (variantError) throw variantError

      onCreated({
        ...productPayload,
        categories: { id: category.id, name: category.name },
        product_variants: [variant],
      })
    } catch (createError) {
      console.error('Error creando producto:', createError)
      setError(createError.message || 'No se pudo crear el producto.')
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div className={styles.modalOverlay} style={{ zIndex: 150 }} onClick={onClose}>
      <div className={styles.modal} style={{ width: 'min(560px, 100%)' }} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>Crear producto</h2>
            <p className={styles.cardSubtitle}>Se creará inactivo y sin stock hasta que reciban la caja.</p>
          </div>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className={styles.modalBody}>
          {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}

          <div className={styles.formGrid}>
            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label className={styles.label}>Nombre del producto *</label>
              <input className="input" value={form.name} onChange={(event) => set('name', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Categoría *</label>
              <select className="input" value={form.category_id} onChange={(event) => set('category_id', event.target.value)}>
                <option value="">Selecciona...</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Precio de venta *</label>
              <input className="input" type="number" min="0" step="0.01" value={form.sale_price} onChange={(event) => set('sale_price', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Costo de esta compra</label>
              <input className="input" value={money(unitCost)} readOnly />
              <span className={styles.hint}>{supplier ? `Proveedor: ${supplier}` : 'Tomado del renglón de la factura.'}</span>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Talla / presentación</label>
              <input className="input" value={form.size} onChange={(event) => set('size', event.target.value)} placeholder="Única, 93.5g, XL..." />
            </div>
            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label className={styles.label}>Descripción</label>
              <textarea className="input" rows={2} value={form.description} onChange={(event) => set('description', event.target.value)} />
            </div>
          </div>

          <div className={styles.warningBanner} style={{ marginTop: '0.8rem', marginBottom: 0 }}>
            <PackagePlus size={16} />
            <div>
              Se crea <strong>inactivo</strong> para que no aparezca en la tienda antes de tiempo.
              Cuando recibas la caja y sumes stock, actívalo desde Productos.
            </div>
          </div>
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleCreate} disabled={saving}>
            {saving ? <><Loader2 size={14} className={styles.spin} /> Creando...</> : <><Check size={14} /> Crear y vincular</>}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
