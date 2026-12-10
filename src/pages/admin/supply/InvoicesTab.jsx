import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  FileImage,
  Plus,
  Receipt,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { useAuth } from '../../../hooks/useAuth'
import {
  PAYMENT_LABELS,
  SUPPLY_STORE,
  formatDate,
  invoiceImageUrl,
  money,
  numberValue,
  todayISO,
} from '../../../lib/supply'
import InvoiceForm from './InvoiceForm'
import styles from '../AdminSupply.module.css'

const STATUS_LABELS = {
  borrador: 'Borrador',
  confirmada: 'Confirmada',
  anulada: 'Anulada',
}

export default function InvoicesTab() {
  const { user } = useAuth()
  const [invoices, setInvoices] = useState([])
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [aliases, setAliases] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [imageUrls, setImageUrls] = useState({})

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError('')
    const [invoiceResult, productResult, categoryResult, aliasResult] = await Promise.all([
      supabase
        .from('purchase_invoices')
        .select('*, purchase_invoice_items(*)')
        .eq('store_id', SUPPLY_STORE)
        .order('purchase_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('products')
        .select('id, name, price, cost_price, cost_updated_at, images, category_id, categories(id, name), product_variants(id, sku, size, color, variant_name, stock, price, image, images)')
        .eq('store_id', SUPPLY_STORE)
        .order('name'),
      supabase
        .from('categories')
        .select('id, name, prefix, store_id')
        .in('store_id', [SUPPLY_STORE, 'both'])
        .order('name'),
      supabase
        .from('purchase_item_aliases')
        .select('*'),
    ])

    if (invoiceResult.error) {
      const message = invoiceResult.error.message || 'Error cargando facturas'
      setError(
        /does not exist|schema cache|relation/i.test(message)
          ? 'Falta aplicar la migración de Abastecimiento USA en Supabase. Ejecuta el SQL y recarga esta página.'
          : message
      )
    } else {
      setInvoices(invoiceResult.data || [])
    }
    if (!productResult.error) setProducts(productResult.data || [])
    if (!categoryResult.error) setCategories(categoryResult.data || [])
    if (!aliasResult.error) setAliases(aliasResult.data || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    let active = true
    const paths = invoices.map((invoice) => invoice.image_path).filter(Boolean)
    if (!paths.length) {
      setImageUrls({})
      return () => { active = false }
    }
    Promise.all(paths.map(async (path) => [path, await invoiceImageUrl(path)]))
      .then((entries) => {
        if (!active) return
        setImageUrls(Object.fromEntries(entries.filter(([, url]) => url)))
      })
    return () => { active = false }
  }, [invoices])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return invoices.filter((invoice) => {
      if (statusFilter && invoice.status !== statusFilter) return false
      if (!term) return true
      return [invoice.supplier, invoice.invoice_number, invoice.payment_reference, invoice.paid_by]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    })
  }, [invoices, search, statusFilter])

  const stats = useMemo(() => {
    const total = invoices.reduce((sum, invoice) => sum + numberValue(invoice.total), 0)
    const thisMonth = invoices
      .filter((invoice) => String(invoice.purchase_date || '').startsWith(todayISO().slice(0, 7)))
      .reduce((sum, invoice) => sum + numberValue(invoice.total), 0)
    const drafts = invoices.filter((invoice) => invoice.status === 'borrador').length
    return { total, thisMonth, drafts, count: invoices.length }
  }, [invoices])

  const handleDelete = async (invoice) => {
    if (!window.confirm(`¿Eliminar la factura de ${invoice.supplier} por ${money(invoice.total)}?`)) return
    setError('')
    const { error: deleteError } = await supabase
      .from('purchase_invoices')
      .delete()
      .eq('id', invoice.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    if (invoice.image_path) {
      await supabase.storage.from('purchase-invoices').remove([invoice.image_path]).catch(() => {})
    }
    setSuccess('Factura eliminada.')
    fetchData()
    setTimeout(() => setSuccess(''), 2500)
  }

  const openNew = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (invoice) => {
    setEditing(invoice)
    setFormOpen(true)
  }

  const handleSaved = () => {
    setFormOpen(false)
    setEditing(null)
    setSuccess('Factura guardada. Los costos y la cuenta Zelle se actualizaron si correspondía.')
    fetchData()
    setTimeout(() => setSuccess(''), 3500)
  }

  return (
    <>
      {error && (
        <div className={styles.errorBanner}>
          <AlertTriangle size={16} /> {error}
        </div>
      )}
      {success && <div className={styles.successBanner}>{success}</div>}

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <p className={styles.statLabel}><Receipt size={13} /> Facturas</p>
          <p className={styles.statValue}>{stats.count}</p>
          <span className={styles.statHint}>{stats.drafts} en borrador</span>
        </div>
        <div className={styles.statCard}>
          <p className={styles.statLabel}><Wallet size={13} /> Total compras</p>
          <p className={styles.statValue}>{money(stats.total)}</p>
          <span className={styles.statHint}>Histórico USA</span>
        </div>
        <div className={styles.statCard}>
          <p className={styles.statLabel}>Este mes</p>
          <p className={styles.statValue}>{money(stats.thisMonth)}</p>
          <span className={styles.statHint}>Compras del mes actual</span>
        </div>
        <div className={styles.statCard}>
          <p className={styles.statLabel}><FileImage size={13} /> Fotos</p>
          <p className={styles.statValue}>{invoices.filter((invoice) => invoice.image_path).length}</p>
          <span className={styles.statHint}>Facturas con imagen guardada</span>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Facturas de compra</h2>
            <p className={styles.cardSubtitle}>Foto, renglones, costos y productos relacionados.</p>
          </div>
          <div className={styles.cardActions}>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={openNew}>
              <Plus size={15} /> Nueva factura
            </button>
          </div>
        </div>

        <div className={styles.toolbar} style={{ padding: '0.8rem 1rem 0' }}>
          <div className={styles.toolbarLeft}>
            <div className={styles.search}>
              <div style={{ position: 'relative' }}>
                <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--color-dark-soft)' }} />
                <input
                  className="input"
                  style={{ paddingLeft: 32 }}
                  placeholder="Buscar proveedor, factura o referencia..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <select
              className={`input ${styles.selectInline}`}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">Todos los estados</option>
              <option value="confirmada">Confirmadas</option>
              <option value="borrador">Borradores</option>
              <option value="anulada">Anuladas</option>
            </select>
          </div>
          <div className={styles.toolbarRight}>
            <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={fetchData}>
              Actualizar
            </button>
          </div>
        </div>

        {loading ? (
          <div className={styles.empty}>Cargando facturas...</div>
        ) : filtered.length === 0 ? (
          <div className={styles.empty}>
            {invoices.length === 0
              ? 'Todavía no hay facturas. Sube la primera con “Nueva factura”.'
              : 'No hay facturas que coincidan con el filtro.'}
          </div>
        ) : (
          <div className={styles.tableWrap} style={{ marginTop: '0.75rem' }}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Proveedor</th>
                  <th>Factura</th>
                  <th>Pago</th>
                  <th>Renglones</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>{formatDate(invoice.purchase_date)}</td>
                    <td>
                      <strong>{invoice.supplier}</strong>
                      {invoice.paid_by && <div className={styles.hint}>Pagó: {invoice.paid_by}</div>}
                    </td>
                    <td>
                      {invoice.invoice_number || '—'}
                      {invoice.image_path && imageUrls[invoice.image_path] && (
                        <a
                          href={imageUrls[invoice.image_path]}
                          target="_blank"
                          rel="noreferrer"
                          className={styles.hint}
                          style={{ display: 'block', color: 'var(--color-primary-dark)' }}
                        >
                          Ver foto
                        </a>
                      )}
                    </td>
                    <td>
                      {PAYMENT_LABELS[invoice.payment_method] || invoice.payment_method}
                      {invoice.payment_reference ? ` · ${invoice.payment_reference}` : ''}
                    </td>
                    <td>{invoice.purchase_invoice_items?.length || 0}</td>
                    <td className={styles.moneyCell}>{money(invoice.total)}</td>
                    <td>
                      <span className={`badge ${invoice.status === 'confirmada' ? 'badge-success' : invoice.status === 'borrador' ? 'badge-warning' : 'badge-danger'}`}>
                        {STATUS_LABELS[invoice.status] || invoice.status}
                      </span>
                    </td>
                    <td>
                      <div className={styles.actionsCell}>
                        <button type="button" className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSmall}`} onClick={() => openEdit(invoice)}>
                          Ver / editar
                        </button>
                        <button type="button" className={`${styles.btn} ${styles.btnDanger} ${styles.btnSmall}`} onClick={() => handleDelete(invoice)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formOpen && (
        <InvoiceForm
          invoice={editing}
          products={products}
          categories={categories}
          aliases={aliases}
          userId={user?.id}
          onClose={() => { setFormOpen(false); setEditing(null) }}
          onSaved={handleSaved}
        />
      )}
    </>
  )
}
