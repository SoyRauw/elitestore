import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Boxes,
  Check,
  Loader2,
  PackageCheck,
  Plus,
  Send,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { useAuth } from '../../../hooks/useAuth'
import {
  BOX_STATUS,
  formatDate,
  money,
  numberValue,
  todayISO,
  variantLabel,
} from '../../../lib/supply'
import BoxForm from './BoxForm'
import styles from '../AdminSupply.module.css'

const boxTotal = (box) => (
  (box.shipment_box_items || []).reduce((sum, item) => sum + numberValue(item.line_total), 0)
  + numberValue(box.shipping_cost)
)

export default function BoxesTab() {
  const { user } = useAuth()
  const [boxes, setBoxes] = useState([])
  const [invoices, setInvoices] = useState([])
  const [products, setProducts] = useState([])
  const [assignments, setAssignments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingBox, setEditingBox] = useState(null)
  const [shipBox, setShipBox] = useState(null)
  const [receiveBox, setReceiveBox] = useState(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError('')
    const [boxResult, invoiceResult, productResult, assignmentResult] = await Promise.all([
      supabase
        .from('shipment_boxes')
        .select('*, shipment_box_items(*)')
        .eq('store_id', 'usa')
        .order('created_at', { ascending: false }),
      supabase
        .from('purchase_invoices')
        .select('id, supplier, purchase_date, invoice_number, purchase_invoice_items(*)')
        .eq('store_id', 'usa')
        .eq('status', 'confirmada')
        .order('purchase_date', { ascending: false }),
      supabase
        .from('products')
        .select('id, name, price, cost_price, images, category_id, categories(id, name), product_variants(id, sku, size, color, variant_name, stock, image, images)')
        .eq('store_id', 'usa')
        .order('name'),
      supabase
        .from('shipment_box_items')
        .select('id, box_id, invoice_item_id, quantity'),
    ])

    if (boxResult.error) {
      const message = boxResult.error.message || 'Error cargando cajas'
      setError(
        /does not exist|schema cache|relation/i.test(message)
          ? 'Falta aplicar la migración de Abastecimiento USA en Supabase.'
          : message
      )
    } else {
      setBoxes(boxResult.data || [])
    }
    if (!invoiceResult.error) setInvoices(invoiceResult.data || [])
    if (!productResult.error) setProducts(productResult.data || [])
    if (!assignmentResult.error) setAssignments(assignmentResult.data || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])

  const availableItems = useMemo(() => {
    const assigned = new Map()
    assignments.forEach((row) => {
      if (!row.invoice_item_id) return
      assigned.set(row.invoice_item_id, (assigned.get(row.invoice_item_id) || 0) + numberValue(row.quantity))
    })
    if (editingBox) {
      ;(editingBox.shipment_box_items || []).forEach((row) => {
        if (!row.invoice_item_id) return
        assigned.set(row.invoice_item_id, (assigned.get(row.invoice_item_id) || 0) - numberValue(row.quantity))
      })
    }
    return invoices.flatMap((invoice) => (
      (invoice.purchase_invoice_items || []).map((item) => {
        const quantity = numberValue(item.quantity)
        const unitCost = numberValue(item.unit_cost)
          || (quantity > 0 ? numberValue(item.line_total) / quantity : 0)
        return {
          ...item,
          supplier: invoice.supplier,
          purchase_date: invoice.purchase_date,
          invoice_number: invoice.invoice_number,
          unit_cost: unitCost,
          remaining: quantity - (assigned.get(item.id) || 0),
        }
      })
    )).filter((item) => item.remaining > 0.0001)
  }, [invoices, assignments, editingBox])

  const filtered = useMemo(() => {
    if (!statusFilter) return boxes
    return boxes.filter((box) => box.status === statusFilter)
  }, [boxes, statusFilter])

  const stats = useMemo(() => ({
    armando: boxes.filter((box) => box.status === 'armando').length,
    enviadas: boxes.filter((box) => box.status === 'enviada').length,
    recibidas: boxes.filter((box) => box.status === 'recibida').length,
    valor: boxes.reduce((sum, box) => sum + boxTotal(box), 0),
  }), [boxes])

  const openNew = () => {
    setEditingBox(null)
    setFormOpen(true)
  }

  const openEdit = (box) => {
    setEditingBox(box)
    setFormOpen(true)
  }

  const handleSaved = () => {
    setFormOpen(false)
    setEditingBox(null)
    setSuccess('Caja guardada.')
    fetchData()
    setTimeout(() => setSuccess(''), 3000)
  }

  const handleDelete = async (box) => {
    if (box.status !== 'armando') {
      setError('Solo se pueden eliminar cajas que todavía están armándose.')
      return
    }
    if (!window.confirm(`¿Eliminar ${box.box_number}?`)) return
    const { error: deleteError } = await supabase
      .from('shipment_boxes')
      .delete()
      .eq('id', box.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    setSuccess('Caja eliminada.')
    fetchData()
    setTimeout(() => setSuccess(''), 2500)
  }

  const handleShipSaved = () => {
    setShipBox(null)
    setSuccess('Caja marcada como enviada.')
    fetchData()
    setTimeout(() => setSuccess(''), 3000)
  }

  const handleReceiveSaved = () => {
    setReceiveBox(null)
    setSuccess('Caja recibida. El stock se actualizó donde correspondía.')
    fetchData()
    setTimeout(() => setSuccess(''), 3500)
  }

  return (
    <>
      {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}
      {success && <div className={styles.successBanner}>{success}</div>}

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <p className={styles.statLabel}><Boxes size={13} /> Armando</p>
          <p className={styles.statValue}>{stats.armando}</p>
          <span className={styles.statHint}>Cajas por cerrar</span>
        </div>
        <div className={styles.statCard}>
          <p className={styles.statLabel}><Truck size={13} /> Enviadas</p>
          <p className={styles.statValue}>{stats.enviadas}</p>
          <span className={styles.statHint}>En camino a Venezuela</span>
        </div>
        <div className={styles.statCard}>
          <p className={styles.statLabel}><PackageCheck size={13} /> Recibidas</p>
          <p className={styles.statValue}>{stats.recibidas}</p>
          <span className={styles.statHint}>Cajas ya recibidas</span>
        </div>
        <div className={styles.statCard}>
          <p className={styles.statLabel}>Valor de cajas</p>
          <p className={styles.statValue}>{money(stats.valor)}</p>
          <span className={styles.statHint}>Productos + envío</span>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Cajas y envíos</h2>
            <p className={styles.cardSubtitle}>Lo que sale de USA y lo que recibe la tienda en Venezuela.</p>
          </div>
          <div className={styles.cardActions}>
            <select className={`input ${styles.selectInline}`} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">Todas</option>
              <option value="armando">Armando</option>
              <option value="enviada">Enviadas</option>
              <option value="recibida">Recibidas</option>
            </select>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={openNew}>
              <Plus size={15} /> Nueva caja
            </button>
          </div>
        </div>

        <div style={{ padding: '0.9rem' }}>
          {loading ? (
            <div className={styles.empty}>Cargando cajas...</div>
          ) : filtered.length === 0 ? (
            <div className={styles.empty}>
              {boxes.length === 0 ? 'Todavía no hay cajas. Crea la primera con “Nueva caja”.' : 'No hay cajas con ese estado.'}
            </div>
          ) : (
            <div className={styles.boxesGrid}>
              {filtered.map((box) => {
                const status = BOX_STATUS[box.status] || { label: box.status, className: 'secondary' }
                const items = box.shipment_box_items || []
                return (
                  <div className={styles.boxCard} key={box.id}>
                    <div className={styles.boxHeader}>
                      <div>
                        <h3 className={styles.boxNumber}>{box.box_number}</h3>
                        <div className={styles.boxMeta}>
                          <span>Creada {formatDate(box.created_at?.slice(0, 10))}</span>
                          {box.carrier && <span>{box.carrier}</span>}
                          {box.tracking_number && <span>Tracking: {box.tracking_number}</span>}
                          {box.estimated_delivery && <span>ETA {formatDate(box.estimated_delivery)}</span>}
                          {box.received_by && <span>Recibida por {box.received_by}</span>}
                        </div>
                      </div>
                      <span className={`badge badge-${status.className}`}>{status.label}</span>
                    </div>

                    <div className={styles.boxItems}>
                      {items.length === 0 ? (
                        <span className={styles.hint}>Sin productos.</span>
                      ) : items.map((item) => (
                        <div className={styles.boxItem} key={item.id}>
                          <span>
                            <strong>{item.description}</strong>
                            {item.received_quantity != null && Number(item.received_quantity) !== Number(item.quantity) && (
                              <span className={styles.hint}> · recibidas {item.received_quantity}</span>
                            )}
                          </span>
                          <span>{item.quantity} × {money(item.unit_cost)}</span>
                        </div>
                      ))}
                    </div>

                    <div className={styles.boxTotal}>
                      <span>Total de la caja</span>
                      <span>{money(boxTotal(box))}</span>
                    </div>

                    <div className={styles.boxActions}>
                      {box.status === 'armando' && (
                        <>
                          <button type="button" className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSmall}`} onClick={() => openEdit(box)}>
                            Editar
                          </button>
                          <button type="button" className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSmall}`} onClick={() => setShipBox(box)}>
                            <Send size={13} /> Marcar enviada
                          </button>
                          <button type="button" className={`${styles.btn} ${styles.btnDanger} ${styles.btnSmall}`} onClick={() => handleDelete(box)}>
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                      {box.status === 'enviada' && (
                        <button type="button" className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSmall}`} onClick={() => setReceiveBox(box)}>
                          <PackageCheck size={13} /> Marcar recibida
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {formOpen && (
        <BoxForm
          box={editingBox}
          availableItems={availableItems}
          products={products}
          userId={user?.id}
          onClose={() => { setFormOpen(false); setEditingBox(null) }}
          onSaved={handleSaved}
        />
      )}

      {shipBox && (
        <ShipBoxModal box={shipBox} onClose={() => setShipBox(null)} onSaved={handleShipSaved} />
      )}

      {receiveBox && (
        <ReceiveBoxModal
          box={receiveBox}
          productsById={productsById}
          onClose={() => setReceiveBox(null)}
          onSaved={handleReceiveSaved}
        />
      )}
    </>
  )
}

function ShipBoxModal({ box, onClose, onSaved }) {
  const [form, setForm] = useState({
    carrier: box.carrier || '',
    tracking_number: box.tracking_number || '',
    shipped_at: box.shipped_at || todayISO(),
    estimated_delivery: box.estimated_delivery || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  const handleSave = async () => {
    setSaving(true)
    setError('')
    const { error: updateError } = await supabase
      .from('shipment_boxes')
      .update({
        status: 'enviada',
        carrier: form.carrier.trim() || null,
        tracking_number: form.tracking_number.trim() || null,
        shipped_at: form.shipped_at || todayISO(),
        estimated_delivery: form.estimated_delivery || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', box.id)
    setSaving(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    onSaved()
  }

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} style={{ width: 'min(560px, 100%)' }} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>Marcar {box.box_number} como enviada</h2>
            <p className={styles.cardSubtitle}>La tienda en Venezuela podrá ver el contenido y la fecha estimada.</p>
          </div>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className={styles.modalBody}>
          {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}
          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label className={styles.label}>Transportista</label>
              <input className="input" value={form.carrier} onChange={(event) => set('carrier', event.target.value)} placeholder="USPS, courier..." />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Tracking</label>
              <input className="input" value={form.tracking_number} onChange={(event) => set('tracking_number', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Fecha de envío</label>
              <input className="input" type="date" value={form.shipped_at} onChange={(event) => set('shipped_at', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Entrega estimada</label>
              <input className="input" type="date" value={form.estimated_delivery} onChange={(event) => set('estimated_delivery', event.target.value)} />
            </div>
          </div>
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleSave} disabled={saving}>
            {saving ? <><Loader2 size={14} className={styles.spin} /> Guardando...</> : <><Send size={14} /> Marcar enviada</>}
          </button>
        </div>
      </div>
    </div>
  )
}

function ReceiveBoxModal({ box, productsById, onClose, onSaved }) {
  const [receivedBy, setReceivedBy] = useState('')
  const [rows, setRows] = useState(() => (box.shipment_box_items || []).map((item) => {
    const product = item.product_id ? productsById.get(item.product_id) : null
    const variants = product?.product_variants || []
    const variantId = item.variant_id || variants[0]?.id || ''
    return {
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      product_id: item.product_id,
      variant_id: variantId,
      received_quantity: item.quantity,
      add_stock: Boolean(variantId),
      variants,
    }
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const updateRow = (id, patch) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  const handleReceive = async () => {
    setError('')
    if (!receivedBy.trim()) {
      setError('Escribe quién recibió la caja.')
      return
    }
    setSaving(true)
    const payload = rows.map((row) => ({
      id: row.id,
      received_quantity: numberValue(row.received_quantity),
      add_stock: Boolean(row.add_stock && row.variant_id),
      variant_id: row.variant_id || null,
    }))
    const { error: receiveError } = await supabase.rpc('receive_shipment_box', {
      p_box_id: box.id,
      p_received_by: receivedBy.trim(),
      p_items: payload,
    })
    setSaving(false)
    if (receiveError) {
      setError(receiveError.message)
      return
    }
    onSaved()
  }

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={`${styles.modal} ${styles.modalWide}`} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>Recibir {box.box_number}</h2>
            <p className={styles.cardSubtitle}>Revisa lo que llegó y elige qué sumar al stock.</p>
          </div>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className={styles.modalBody}>
          {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}
          <div className={styles.field} style={{ maxWidth: 360, marginBottom: '0.8rem' }}>
            <label className={styles.label}>Recibido por *</label>
            <input className="input" value={receivedBy} onChange={(event) => setReceivedBy(event.target.value)} placeholder="Nombre de quien recibe" />
          </div>

          <div className={styles.itemsList}>
            {rows.map((row) => (
              <div className={styles.itemCard} key={row.id}>
                <div className={styles.itemHeader}>
                  <div>
                    <span className={styles.itemIndex}>{row.description}</span>
                    <div className={styles.hint}>Enviadas: {row.quantity}</div>
                  </div>
                </div>
                <div className={styles.formGrid3}>
                  <div className={styles.field}>
                    <label className={styles.label}>Recibidas</label>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.received_quantity}
                      onChange={(event) => updateRow(row.id, { received_quantity: event.target.value })}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Variante para stock</label>
                    {row.variants.length > 0 ? (
                      <select
                        className="input"
                        value={row.variant_id}
                        onChange={(event) => updateRow(row.id, { variant_id: event.target.value, add_stock: Boolean(event.target.value) })}
                      >
                        {row.variants.map((variant) => (
                          <option key={variant.id} value={variant.id}>{variantLabel(variant)} · stock {variant.stock || 0}</option>
                        ))}
                      </select>
                    ) : (
                      <span className={styles.hint}>Sin producto/variante vinculado</span>
                    )}
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Stock</label>
                    <label className={styles.checkRow}>
                      <input
                        type="checkbox"
                        checked={row.add_stock}
                        disabled={!row.variant_id}
                        onChange={(event) => updateRow(row.id, { add_stock: event.target.checked })}
                      />
                      Sumar al inventario
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleReceive} disabled={saving}>
            {saving ? <><Loader2 size={14} className={styles.spin} /> Recibiendo...</> : <><Check size={14} /> Confirmar recibida</>}
          </button>
        </div>
      </div>
    </div>
  )
}
