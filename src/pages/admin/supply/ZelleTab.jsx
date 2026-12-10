import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { useAuth } from '../../../hooks/useAuth'
import {
  ZELLE_TYPES,
  formatDate,
  money,
  monthEndISO,
  monthStartISO,
  numberValue,
  round2,
  todayISO,
  zelleTypeLabel,
} from '../../../lib/supply'
import styles from '../AdminSupply.module.css'

const STORE_LABELS = {
  elite: 'Elite',
  usa: 'USA',
  mixed: 'Mixto',
}

const typeDirection = (type) => {
  const found = ZELLE_TYPES.find(([value]) => value === type)
  return found?.[2] || 'both'
}

export default function ZelleTab() {
  const { user } = useAuth()
  const [account, setAccount] = useState(null)
  const [ledger, setLedger] = useState([])
  const [summary, setSummary] = useState([])
  const [loading, setLoading] = useState(true)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [from, setFrom] = useState(monthStartISO())
  const [to, setTo] = useState(monthEndISO())
  const [entryOpen, setEntryOpen] = useState(false)
  const [openingOpen, setOpeningOpen] = useState(false)

  const fetchBase = useCallback(async () => {
    setLoading(true)
    setError('')
    const [accountResult, ledgerResult] = await Promise.all([
      supabase.from('zelle_account').select('*').eq('id', 'main').maybeSingle(),
      supabase.from('zelle_ledger').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
    ])
    if (accountResult.error) {
      const message = accountResult.error.message || 'Error cargando la cuenta Zelle'
      setError(
        /does not exist|schema cache|relation/i.test(message)
          ? 'Falta aplicar la migración de Abastecimiento USA en Supabase.'
          : message
      )
    } else {
      setAccount(accountResult.data || { id: 'main', opening_balance: 0, opening_date: todayISO(), notes: '' })
    }
    if (!ledgerResult.error) setLedger(ledgerResult.data || [])
    setLoading(false)
  }, [])

  const fetchSummary = useCallback(async (openingDate, toDate) => {
    if (!openingDate || !toDate) {
      setSummary([])
      return
    }
    setSummaryLoading(true)
    const { data, error: summaryError } = await supabase.rpc('zelle_sales_summary', {
      p_from: openingDate,
      p_to: toDate,
    })
    if (summaryError) {
      if (!/does not exist|schema cache|function/i.test(summaryError.message || '')) {
        setError(summaryError.message)
      }
      setSummary([])
    } else {
      setSummary(data || [])
    }
    setSummaryLoading(false)
  }, [])

  useEffect(() => {
    fetchBase()
  }, [fetchBase])

  useEffect(() => {
    if (!account?.opening_date) return
    fetchSummary(account.opening_date, to)
  }, [account?.opening_date, to, fetchSummary])

  const openingBalance = numberValue(account?.opening_balance)
  const openingDate = account?.opening_date || todayISO()

  const salesRows = useMemo(() => (
    summary
      .filter((row) => row.entry_date >= openingDate && row.entry_date <= to)
      .map((row) => ({
        id: `sale-${row.entry_date}-${row.store_id}`,
        entry_date: row.entry_date,
        kind: 'sale',
        type: 'sale',
        direction: 'in',
        amount: numberValue(row.total),
        store_id: row.store_id,
        description: `Ventas Zelle ${STORE_LABELS[row.store_id] || row.store_id}`,
      }))
  ), [summary, openingDate, to])

  const periodLedger = useMemo(() => (
    ledger.filter((entry) => entry.entry_date >= from && entry.entry_date <= to)
  ), [ledger, from, to])

  const periodRows = useMemo(() => {
    const rows = [
      ...salesRows.filter((row) => row.entry_date >= from && row.entry_date <= to),
      ...periodLedger.map((entry) => ({ ...entry, kind: 'ledger' })),
    ]
    return rows.sort((a, b) => (
      String(b.entry_date).localeCompare(String(a.entry_date))
      || String(b.created_at || '').localeCompare(String(a.created_at || ''))
    ))
  }, [salesRows, periodLedger, from, to])

  const periodSales = round2(salesRows
    .filter((row) => row.entry_date >= from && row.entry_date <= to)
    .reduce((sum, row) => sum + numberValue(row.amount), 0))
  const periodIn = round2(periodLedger.filter((entry) => entry.direction === 'in').reduce((sum, entry) => sum + numberValue(entry.amount), 0))
  const periodOut = round2(periodLedger.filter((entry) => entry.direction === 'out').reduce((sum, entry) => sum + numberValue(entry.amount), 0))
  const periodTransfers = round2(periodLedger
    .filter((entry) => ['transfer_elite', 'transfer_usa'].includes(entry.type))
    .reduce((sum, entry) => sum + numberValue(entry.amount), 0))

  const balanceSales = round2(summary.reduce((sum, row) => sum + numberValue(row.total), 0))
  const balanceIn = round2(ledger
    .filter((entry) => entry.entry_date >= openingDate && entry.entry_date <= to && entry.direction === 'in')
    .reduce((sum, entry) => sum + numberValue(entry.amount), 0))
  const balanceOut = round2(ledger
    .filter((entry) => entry.entry_date >= openingDate && entry.entry_date <= to && entry.direction === 'out')
    .reduce((sum, entry) => sum + numberValue(entry.amount), 0))
  const balance = round2(openingBalance + balanceSales + balanceIn - balanceOut)

  const eliteSales = round2(summary
    .filter((row) => row.store_id === 'elite')
    .reduce((sum, row) => sum + numberValue(row.total), 0))
  const usaSales = round2(summary
    .filter((row) => row.store_id === 'usa')
    .reduce((sum, row) => sum + numberValue(row.total), 0))

  const handleDelete = async (entry) => {
    if (entry.type === 'purchase') {
      setError('Las compras se eliminan desde la factura correspondiente.')
      return
    }
    if (!window.confirm('¿Eliminar este movimiento de la cuenta Zelle?')) return
    const { error: deleteError } = await supabase.from('zelle_ledger').delete().eq('id', entry.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    setSuccess('Movimiento eliminado.')
    fetchBase()
    setTimeout(() => setSuccess(''), 2500)
  }

  return (
    <>
      {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}
      {success && <div className={styles.successBanner}>{success}</div>}

      <div className={styles.zelleSummary}>
        <div className={`${styles.zelleCard} ${styles.zelleBalance}`}>
          <p className={styles.zelleCardLabel}><Wallet size={13} /> Saldo actual</p>
          <p className={styles.zelleCardValue}>{money(balance)}</p>
          <span className={styles.zelleCardHint}>Saldo inicial {money(openingBalance)} desde {formatDate(openingDate)}</span>
        </div>
        <div className={styles.zelleCard}>
          <p className={styles.zelleCardLabel}><ArrowDownLeft size={13} /> Zelle recibido</p>
          <p className={styles.zelleCardValue}>{money(periodSales)}</p>
          <span className={styles.zelleCardHint}>Ventas del POS en el período</span>
        </div>
        <div className={styles.zelleCard}>
          <p className={styles.zelleCardLabel}><ArrowUpRight size={13} /> Salidas</p>
          <p className={styles.zelleCardValue}>{money(periodOut)}</p>
          <span className={styles.zelleCardHint}>Compras, transferencias y reembolsos</span>
        </div>
        <div className={styles.zelleCard}>
          <p className={styles.zelleCardLabel}>Transferencias</p>
          <p className={styles.zelleCardValue}>{money(periodTransfers)}</p>
          <span className={styles.zelleCardHint}>Enviado a Elite / USA en el período</span>
        </div>
      </div>

      <div className={styles.card} style={{ marginBottom: '0.9rem' }}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Resumen de la cuenta</h2>
            <p className={styles.cardSubtitle}>
              Elite {money(eliteSales)} · USA {money(usaSales)} · Ajustes de entrada {money(periodIn)}
            </p>
          </div>
          <div className={styles.cardActions}>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setOpeningOpen(true)}>
              Saldo inicial
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setEntryOpen(true)}>
              <Plus size={14} /> Movimiento
            </button>
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Movimientos</h2>
            <p className={styles.cardSubtitle}>Ventas Zelle, compras, transferencias y ajustes.</p>
          </div>
          <div className={styles.cardActions}>
            <input className="input" type="date" value={from} onChange={(event) => setFrom(event.target.value)} style={{ width: 145 }} />
            <input className="input" type="date" value={to} onChange={(event) => setTo(event.target.value)} style={{ width: 145 }} />
            <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => { setFrom(monthStartISO()); setTo(monthEndISO()) }}>
              Este mes
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnGhost} ${styles.btnIcon}`} onClick={() => { fetchBase(); fetchSummary(openingDate, to) }} title="Actualizar">
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        {loading || summaryLoading ? (
          <div className={styles.empty}><Loader2 size={18} className={styles.spin} /> Cargando cuenta...</div>
        ) : periodRows.length === 0 ? (
          <div className={styles.empty}>No hay movimientos en este período.</div>
        ) : (
          <div className={styles.zelleEntries}>
            {periodRows.map((entry) => {
              const isSale = entry.kind === 'sale'
              const isIn = entry.direction === 'in'
              return (
                <div className={styles.zelleEntry} key={entry.id}>
                  <div className={styles.zelleDate}>{formatDate(entry.entry_date)}</div>
                  <div className={styles.zelleDesc}>
                    <strong>
                      {isSale ? entry.description : zelleTypeLabel(entry.type)}
                      {isSale && <span className={styles.zelleTag}>POS</span>}
                    </strong>
                    <span>
                      {isSale
                        ? `Tienda ${STORE_LABELS[entry.store_id] || entry.store_id || '—'}`
                        : [entry.description, entry.reference].filter(Boolean).join(' · ') || 'Sin detalle'}
                    </span>
                  </div>
                  <div className={`${styles.zelleAmount} ${isIn ? styles.zellePositive : styles.zelleNegative}`}>
                    {isIn ? '+' : '-'}{money(entry.amount)}
                    {!isSale && entry.type !== 'purchase' && (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnDanger} ${styles.btnSmall}`}
                        style={{ marginLeft: '0.35rem', minHeight: 24, padding: '0.15rem 0.35rem' }}
                        onClick={() => handleDelete(entry)}
                        title="Eliminar movimiento"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {entryOpen && (
        <ZelleEntryModal
          onClose={() => setEntryOpen(false)}
          userId={user?.id}
          onSaved={() => {
            setEntryOpen(false)
            setSuccess('Movimiento registrado.')
            fetchBase()
            setTimeout(() => setSuccess(''), 3000)
          }}
        />
      )}

      {openingOpen && (
        <OpeningBalanceModal
          account={account}
          onClose={() => setOpeningOpen(false)}
          onSaved={() => {
            setOpeningOpen(false)
            setSuccess('Saldo inicial actualizado.')
            fetchBase()
            setTimeout(() => setSuccess(''), 3000)
          }}
        />
      )}
    </>
  )
}

function ZelleEntryModal({ onClose, userId, onSaved }) {
  const [form, setForm] = useState({
    type: 'transfer_elite',
    entry_date: todayISO(),
    amount: '',
    description: '',
    reference: '',
    direction: 'out',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }))
  const direction = form.type === 'adjustment' || form.type === 'other'
    ? form.direction
    : typeDirection(form.type)

  const handleSave = async () => {
    setError('')
    const amount = numberValue(form.amount)
    if (amount <= 0) {
      setError('Escribe un monto mayor a cero.')
      return
    }
    setSaving(true)
    const storeId = form.type === 'transfer_elite'
      ? 'elite'
      : form.type === 'transfer_usa'
        ? 'usa'
        : null
    const { error: insertError } = await supabase
      .from('zelle_ledger')
      .insert([{
        entry_date: form.entry_date,
        type: form.type,
        direction,
        amount,
        store_id: storeId,
        description: form.description.trim() || null,
        reference: form.reference.trim() || null,
        created_by: userId || null,
      }])
    setSaving(false)
    if (insertError) {
      setError(insertError.message)
      return
    }
    onSaved()
  }

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} style={{ width: 'min(560px, 100%)' }} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>Movimiento Zelle</h2>
            <p className={styles.cardSubtitle}>Transferencias, reembolsos, comisiones o ajustes.</p>
          </div>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className={styles.modalBody}>
          {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}
          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label className={styles.label}>Tipo</label>
              <select className="input" value={form.type} onChange={(event) => set('type', event.target.value)}>
                {ZELLE_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Fecha</label>
              <input className="input" type="date" value={form.entry_date} onChange={(event) => set('entry_date', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Monto</label>
              <input className="input" type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => set('amount', event.target.value)} />
            </div>
            {(form.type === 'adjustment' || form.type === 'other') && (
              <div className={styles.field}>
                <label className={styles.label}>Dirección</label>
                <select className="input" value={form.direction} onChange={(event) => set('direction', event.target.value)}>
                  <option value="in">Entrada</option>
                  <option value="out">Salida</option>
                </select>
              </div>
            )}
            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label className={styles.label}>Descripción</label>
              <input className="input" value={form.description} onChange={(event) => set('description', event.target.value)} placeholder="Ej: transferencia quincenal" />
            </div>
            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label className={styles.label}>Referencia</label>
              <input className="input" value={form.reference} onChange={(event) => set('reference', event.target.value)} placeholder="Número de confirmación, opcional" />
            </div>
          </div>
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleSave} disabled={saving}>
            {saving ? <><Loader2 size={14} className={styles.spin} /> Guardando...</> : <><Check size={14} /> Guardar movimiento</>}
          </button>
        </div>
      </div>
    </div>
  )
}

function OpeningBalanceModal({ account, onClose, onSaved }) {
  const [form, setForm] = useState({
    opening_balance: account?.opening_balance ?? 0,
    opening_date: account?.opening_date || todayISO(),
    notes: account?.notes || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  const handleSave = async () => {
    setSaving(true)
    setError('')
    const { error: saveError } = await supabase
      .from('zelle_account')
      .upsert([{
        id: 'main',
        opening_balance: numberValue(form.opening_balance),
        opening_date: form.opening_date,
        notes: form.notes.trim() || null,
        updated_at: new Date().toISOString(),
      }], { onConflict: 'id' })
    setSaving(false)
    if (saveError) {
      setError(saveError.message)
      return
    }
    onSaved()
  }

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} style={{ width: 'min(520px, 100%)' }} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>Saldo inicial Zelle</h2>
            <p className={styles.cardSubtitle}>El saldo que había en la cuenta al empezar a usar el módulo.</p>
          </div>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className={styles.modalBody}>
          {error && <div className={styles.errorBanner}><AlertTriangle size={16} /> {error}</div>}
          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label className={styles.label}>Saldo inicial</label>
              <input className="input" type="number" step="0.01" value={form.opening_balance} onChange={(event) => set('opening_balance', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Fecha de inicio</label>
              <input className="input" type="date" value={form.opening_date} onChange={(event) => set('opening_date', event.target.value)} />
            </div>
            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label className={styles.label}>Notas</label>
              <textarea className="input" rows={2} value={form.notes} onChange={(event) => set('notes', event.target.value)} />
            </div>
          </div>
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleSave} disabled={saving}>
            {saving ? <><Loader2 size={14} className={styles.spin} /> Guardando...</> : <><Check size={14} /> Guardar saldo</>}
          </button>
        </div>
      </div>
    </div>
  )
}
