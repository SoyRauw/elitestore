import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Loader2, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import {
  money,
  numberValue,
  round2,
  variantLabel,
} from '../../../lib/supply'
import styles from '../AdminSupply.module.css'

const buildBoxItem = (item) => ({
  id: item.id || null,
  invoice_item_id: item.invoice_item_id || null,
  product_id: item.product_id || null,
  variant_id: item.variant_id || null,
  description: item.description || '',
  quantity: item.quantity ?? 1,
  unit_cost: item.unit_cost ?? 0,
  line_total: item.line_total ?? round2((item.quantity ?? 1) * (item.unit_cost ?? 0)),
})

export default function BoxForm({ box, availableItems, products, userId, onClose, onSaved }) {
  const [form, setForm] = useState({
    carrier: box?.carrier || '',
    tracking_number: box?.tracking_number || '',
    shipped_at: box?.shipped_at || '',
    estimated_delivery: box?.estimated_delivery || '',
    shipping_cost: box?.shipping_cost ?? '',
    notes: box?.notes || '',
  })
  const [items, setItems] = useState(() => (box?.shipment_box_items || []).map(buildBoxItem))
  const [selectedItemId, setSelectedItemId] = useState('')
  const [selectedQty, setSelectedQty] = useState('1')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const productsById = useMemo(() => new Map((products || []).map((product) => [product.id, product])), [products])
  const selectedAvailable = availableItems.find((item) => item.id === selectedItemId)
  const itemsTotal = round2(items.reduce((sum, item) => sum + numberValue(item.line_total), 0))
  const boxTotal = round2(itemsTotal + numberValue(form.shipping_cost))

  const setHeader = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  const addItem = () => {
    if (!selectedAvailable) return
    const qty = Math.min(
      Math.max(numberValue(selectedQty) || 1, 0.01),
      numberValue(selectedAvailable.remaining) || 1
    )
    setItems((current) => {
      const existingIndex = current.findIndex((item) => item.invoice_item_id === selectedAvailable.id)
      if (existingIndex >= 0) {
        return current.map((item, index) => {
          if (index !== existingIndex) return item
          const quantity = Math.min(numberValue(item.quantity) + qty, numberValue(selectedAvailable.remaining) || qty)
          return {
            ...item,
            quantity,
            line_total: round2(quantity * numberValue(item.unit_cost)),
          }
        })
      }
      const unitCost = numberValue(selectedAvailable.unit_cost)
      return [...current, {
        id: null,
        invoice_item_id: selectedAvailable.id,
        product_id: selectedAvailable.product_id || null,
        variant_id: selectedAvailable.variant_id || null,
        description: selectedAvailable.description,
        quantity: qty,
        unit_cost: unitCost,
        line_total: round2(qty * unitCost),
      }]
    })
    setSelectedItemId('')
    setSelectedQty('1')
  }

  const updateItemField = (index, field, value) => {
    setItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item
      const next = { ...item, [field]: value }
      if (field === 'quantity') {
        next.line_total = round2((numberValue(value) || 0) * numberValue(item.unit_cost))
      }
      if (field === 'line_total') {
        next.line_total = round2(numberValue(value))
        next.unit_cost = numberValue(next.quantity) > 0
          ? Math.round((next.line_total / numberValue(next.quantity)) * 1000) / 1000
          : 0
      }
      if (field === 'unit_cost') {
        next.line_total = round2((numberValue(item.quantity) || 0) * (numberValue(value) || 0))
      }
      return next
    }))
  }

  const removeItem = (index) => {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))
  }

  const handleSave = async () => {
    setError('')
    if (items.length === 0) {
      setError('Agrega al menos un producto a la caja.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        store_id: 'usa',
        status: 'armando',
        carrier: form.carrier.trim() || null,
        tracking_number: form.tracking_number.trim() || null,
        shipped_at: form.shipped_at || null,
        estimated_delivery: form.estimated_delivery || null,
        shipping_cost: numberValue(form.shipping_cost),
        notes: form.notes.trim() || null,
        updated_at: new Date().toISOString(),
      }

      let boxId = box?.id
      if (boxId) {
        const { error: updateError } = await supabase
          .from('shipment_boxes')
          .update(payload)
          .eq('id', boxId)
        if (updateError) throw updateError
        const { error: deleteError } = await supabase
          .from('shipment_box_items')
          .delete()
          .eq('box_id', boxId)
        if (deleteError) throw deleteError
      } else {
        const { data, error: insertError } = await supabase
          .from('shipment_boxes')
          .insert([{ ...payload, created_by: userId || null }])
          .select('id, box_number')
          .single()
        if (insertError) throw insertError
        boxId = data.id
      }

      const rows = items.map((item) => ({
        box_id: boxId,
        invoice_item_id: item.invoice_item_id || null,
        product_id: item.product_id || null,
        variant_id: item.variant_id || null,
        description: item.description,
        quantity: numberValue(item.quantity) || 1,
        unit_cost: numberValue(item.unit_cost),
        line_total: numberValue(item.line_total),
      }))
      const { error: itemsError } = await supabase
        .from('shipment_box_items')
        .insert(rows)
      if (itemsError) throw itemsError

      onSaved()
    } catch (saveError) {
      console.error('Error guardando caja:', saveError)
      setError(saveError.message || 'No se pudo guardar la caja.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={`${styles.modal} ${styles.modalWide}`} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>{box ? `Editar ${box.box_number}` : 'Nueva caja'}</h2>
            <p className={styles.cardSubtitle}>Agrega los productos comprados y define el envío.</p>
          </div>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className={styles.modalBody}>
          {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}

          <div className={styles.formGrid3}>
            <div className={styles.field}>
              <label className={styles.label}>Caja</label>
              <input className="input" value={box?.box_number || 'Se asigna al guardar'} readOnly />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Transportista</label>
              <input className="input" value={form.carrier} onChange={(event) => setHeader('carrier', event.target.value)} placeholder="USPS, courier..." />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Tracking</label>
              <input className="input" value={form.tracking_number} onChange={(event) => setHeader('tracking_number', event.target.value)} placeholder="Opcional" />
            </div>
          </div>

          <div className={styles.formGrid3} style={{ marginTop: '0.7rem' }}>
            <div className={styles.field}>
              <label className={styles.label}>Fecha de envío</label>
              <input className="input" type="date" value={form.shipped_at} onChange={(event) => setHeader('shipped_at', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Entrega estimada</label>
              <input className="input" type="date" value={form.estimated_delivery} onChange={(event) => setHeader('estimated_delivery', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Costo de envío</label>
              <input className="input" type="number" min="0" step="0.01" value={form.shipping_cost} onChange={(event) => setHeader('shipping_cost', event.target.value)} />
            </div>
          </div>

          <div className={styles.formSection}>
            <h3 className={styles.formSectionTitle}><Plus size={16} /> Productos de la caja</h3>

            {availableItems.length === 0 ? (
              <div className={styles.warningBanner}>
                No hay renglones disponibles. Crea o confirma una factura primero, o edita otra caja para liberar cantidades.
              </div>
            ) : (
              <div className={styles.formGrid3} style={{ alignItems: 'end' }}>
                <div className={styles.field} style={{ gridColumn: 'span 2' }}>
                  <label className={styles.label}>Agregar desde facturas</label>
                  <select className="input" value={selectedItemId} onChange={(event) => setSelectedItemId(event.target.value)}>
                    <option value="">Selecciona un renglón...</option>
                    {availableItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.supplier} · {item.description} · restante {item.remaining} · {money(item.unit_cost)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Cantidad</label>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input
                      className="input"
                      type="number"
                      min="0.01"
                      step="0.01"
                      max={selectedAvailable?.remaining || undefined}
                      value={selectedQty}
                      onChange={(event) => setSelectedQty(event.target.value)}
                    />
                    <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={addItem} disabled={!selectedAvailable}>
                      Agregar
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className={styles.itemsList} style={{ marginTop: '0.75rem' }}>
              {items.map((item, index) => {
                const product = item.product_id ? productsById.get(item.product_id) : null
                const variant = product?.product_variants?.find((option) => option.id === item.variant_id)
                return (
                  <div className={styles.itemCard} key={`${item.invoice_item_id || 'manual'}-${index}`}>
                    <div className={styles.itemHeader}>
                      <div>
                        <span className={styles.itemIndex}>{product ? product.name : item.description}</span>
                        <div className={styles.hint}>
                          {variant ? variantLabel(variant) : (product ? 'Sin variante' : 'Sin producto vinculado')}
                          {item.invoice_item_id ? ' · desde factura' : ''}
                        </div>
                      </div>
                      <button type="button" className={`${styles.btn} ${styles.btnDanger} ${styles.btnSmall}`} onClick={() => removeItem(index)}>
                        <Trash2 size={12} /> Quitar
                      </button>
                    </div>
                    <div className={styles.formGrid3}>
                      <div className={styles.field}>
                        <label className={styles.label}>Descripción</label>
                        <input className="input" value={item.description} onChange={(event) => updateItemField(index, 'description', event.target.value)} />
                      </div>
                      <div className={styles.field}>
                        <label className={styles.label}>Cantidad</label>
                        <input className="input" type="number" min="0.01" step="0.01" value={item.quantity} onChange={(event) => updateItemField(index, 'quantity', event.target.value)} />
                      </div>
                      <div className={styles.field}>
                        <label className={styles.label}>Costo unitario</label>
                        <input className="input" type="number" min="0" step="0.001" value={item.unit_cost} onChange={(event) => updateItemField(index, 'unit_cost', event.target.value)} />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className={styles.totalsBox}>
              <div className={styles.totalsRow}>
                <span>Productos</span>
                <strong>{money(itemsTotal)}</strong>
              </div>
              <div className={styles.totalsRow}>
                <span>Envío</span>
                <strong>{money(form.shipping_cost)}</strong>
              </div>
              <div className={`${styles.totalsRow} ${styles.totalsStrong}`}>
                <span>Total de la caja</span>
                <strong>{money(boxTotal)}</strong>
              </div>
            </div>
          </div>

          <div className={styles.formSection}>
            <div className={styles.field}>
              <label className={styles.label}>Notas</label>
              <textarea className="input" rows={2} value={form.notes} onChange={(event) => setHeader('notes', event.target.value)} placeholder="Opcional" />
            </div>
          </div>
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleSave} disabled={saving}>
            {saving ? <><Loader2 size={14} className={styles.spin} /> Guardando...</> : <><Check size={14} /> Guardar caja</>}
          </button>
        </div>
      </div>
    </div>
  )
}
