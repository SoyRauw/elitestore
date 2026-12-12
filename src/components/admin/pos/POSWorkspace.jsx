import { useEffect, useMemo, useRef, useState } from 'react'
import {
  GridLayout,
  useContainerWidth,
  verticalCompactor,
} from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import {
  CalendarDays,
  Check,
  GripVertical,
  History,
  Maximize2,
  Minus,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Ticket,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react'
import POSProductSearch from '../POSProductSearch'
import POSPaymentPanel from '../POSPaymentPanel'
import VueltoMixto from '../VueltoMixto'
import CouponSelector from '../CouponSelector'
import { formatVariantLabel, getVariantImage } from '../../../lib/sku'
import { bsCeilFromUsd, formatBs, usdToBs } from '../../../lib/rate'
import cartStyles from '../POSCart.module.css'
import styles from './POSWorkspace.module.css'

const STORAGE_PREFIX = 'elite-pos-layout-v1'
const MAX_ROWS = 24
const COLS = 12

const DEFAULT_LAYOUT = [
  { i: 'search', x: 0, y: 0, w: 3, h: 12, minW: 2, minH: 2 },
  { i: 'customer', x: 3, y: 0, w: 4, h: 5, minW: 3, minH: 2 },
  { i: 'coupons', x: 7, y: 0, w: 5, h: 3, minW: 3, minH: 2 },
  { i: 'payments', x: 3, y: 5, w: 4, h: 7, minW: 3, minH: 3 },
  { i: 'items', x: 7, y: 3, w: 5, h: 4, minW: 3, minH: 2 },
  { i: 'summary', x: 7, y: 7, w: 5, h: 5, minW: 3, minH: 2 },
]

const MODULE_TITLES = {
  search: 'Buscar productos',
  customer: 'Cliente',
  coupons: 'Cupones y descuentos',
  payments: 'Pagos',
  items: 'Productos agregados',
  summary: 'Resumen',
}

const MODULE_ICONS = {
  search: Search,
  customer: User,
  coupons: Ticket,
  payments: Wallet,
  items: ShoppingBag,
  summary: Receipt,
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

function normalizeLayout(saved) {
  const source = Array.isArray(saved) ? saved : []
  const byId = new Map(source.map((item) => [item.i, item]))

  return DEFAULT_LAYOUT.map((fallback) => {
    const item = byId.get(fallback.i) || {}
    const width = clamp(Number(item.w) || fallback.w, fallback.minW || 1, COLS)
    const x = clamp(Number(item.x) || 0, 0, COLS - width)
    const heightLimit = Math.max(1, MAX_ROWS - (Number(item.y) || 0))
    const height = clamp(Number(item.h) || fallback.h, 1, heightLimit)
    const y = clamp(Number(item.y) || 0, 0, MAX_ROWS - height)
    return {
      ...fallback,
      x,
      y,
      w: width,
      h: height,
    }
  })
}

function layoutsEqual(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  return a.every((item, index) => {
    const other = b[index]
    return other &&
      item.i === other.i &&
      item.x === other.x &&
      item.y === other.y &&
      item.w === other.w &&
      item.h === other.h
  })
}

function readSaved(storageKey) {
  if (typeof window === 'undefined') {
    return { layout: normalizeLayout(DEFAULT_LAYOUT), collapsed: {}, heights: {} }
  }
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) {
      return { layout: normalizeLayout(DEFAULT_LAYOUT), collapsed: {}, heights: {} }
    }
    const parsed = JSON.parse(raw)
    return {
      layout: normalizeLayout(parsed.layout),
      collapsed: parsed.collapsed && typeof parsed.collapsed === 'object' ? parsed.collapsed : {},
      heights: parsed.heights && typeof parsed.heights === 'object' ? parsed.heights : {},
    }
  } catch {
    return { layout: normalizeLayout(DEFAULT_LAYOUT), collapsed: {}, heights: {} }
  }
}

function ModuleFrame({ id, editing, collapsed, onToggleCollapsed, children }) {
  const Icon = MODULE_ICONS[id]
  return (
    <section className={`${styles.module} ${editing ? styles.moduleEditing : ''} ${collapsed ? styles.moduleCollapsed : ''}`}>
      <header className={styles.moduleHeader}>
        <div className={styles.moduleTitle}>
          {editing && (
            <span className={`${styles.dragHandle} pos-drag-handle`} title="Arrastrar módulo">
              <GripVertical size={15} />
            </span>
          )}
          <Icon size={14} />
          <span>{MODULE_TITLES[id]}</span>
        </div>
        <button
          type="button"
          className={`${styles.collapseBtn} pos-no-drag`}
          onClick={() => onToggleCollapsed(id)}
          title={collapsed ? 'Restaurar módulo' : 'Minimizar módulo'}
        >
          {collapsed ? <Maximize2 size={13} /> : <Minus size={13} />}
        </button>
      </header>
      {!collapsed && <div className={styles.moduleBody}>{children}</div>}
    </section>
  )
}

function CustomerModule({ customer, onCustomerChange, disabled }) {
  const customerDraft = customer || { id: '', id_number: '', name: '', phone: '', balance: 0 }
  const handleIdNumberChange = (value) => onCustomerChange({ ...customerDraft, id_number: value })

  return (
    <>
      <div className={cartStyles.row}>
        <div className={cartStyles.field}>
          <label>Cédula / RIF *</label>
          <input
            className={cartStyles.input}
            value={customerDraft.id_number || ''}
            onChange={(e) => handleIdNumberChange(e.target.value)}
            placeholder="V-12345678"
            disabled={disabled}
          />
        </div>
        <div className={cartStyles.field}>
          <label>Teléfono</label>
          <input
            className={cartStyles.input}
            value={customerDraft.phone || ''}
            onChange={(e) => onCustomerChange({ ...customerDraft, phone: e.target.value })}
            placeholder="0414-0000000"
            disabled={disabled}
          />
        </div>
      </div>
      <div className={cartStyles.field} style={{ marginTop: '0.5rem' }}>
        <label>Nombre *</label>
        <input
          className={cartStyles.input}
          value={customerDraft.name || ''}
          onChange={(e) => onCustomerChange({ ...customerDraft, name: e.target.value })}
          placeholder="Nombre del cliente"
          disabled={disabled}
        />
      </div>
      {(customerDraft.id || customerDraft.balance > 0) && (
        <div className={cartStyles.balanceRow}>
          <span><Wallet size={14} /> Saldo disponible</span>
          <strong>${(customerDraft.balance || 0).toFixed(2)}</strong>
        </div>
      )}
    </>
  )
}

function CouponsModule({
  tabId,
  dayDiscount,
  dayDiscountAmount,
  customer,
  subtotal,
  appliedCoupon,
  onApplyCoupon,
  onRemoveCoupon,
  onRedeemCoupon,
  disabled,
}) {
  const handleApplyCustomer = (coupon) => onApplyCoupon({ type: 'customer', coupon })

  if (dayDiscountAmount > 0) {
    return (
      <div className={cartStyles.dayDiscountBanner}>
        <div className={cartStyles.dayDiscountTitle}>
          <CalendarDays size={15} /> Descuento del día
        </div>
        <p>
          {dayDiscount?.name}
          {dayDiscount?.discount_type === 'percentage'
            ? ` · ${dayDiscount.discount_value}%`
            : dayDiscount?.discount_value != null
              ? ` · $${Number(dayDiscount.discount_value).toFixed(2)}`
              : ''}
        </p>
        <span className={cartStyles.dayDiscountNote}>
          Aplica solo a productos de detal. No se acumula con cupones.
        </span>
      </div>
    )
  }

  return (
    <CouponSelector
      key={`coupons-${tabId}`}
      customer={customer}
      subtotal={subtotal}
      appliedCoupon={appliedCoupon}
      onApplyCustomerCoupon={handleApplyCustomer}
      onRedeemRewardCoupon={onRedeemCoupon}
      onRemoveCoupon={onRemoveCoupon}
      disabled={disabled}
    />
  )
}

function PaymentsModule({
  tabId,
  totalToPay,
  payments,
  onPaymentsChange,
  paymentDrafts,
  onPaymentDraftsChange,
  rate,
  sessionDrawer,
  onAbastecer,
  onRequestCash,
  requestCashLabel,
  isAdmin,
  pendingCashRequest,
  onCancelCashRequest,
  cashRequestNotice,
  onDismissCashRequestNotice,
  disableGiftcard,
}) {
  return (
    <>
      {cashRequestNotice && (
        <div className={cartStyles.cashRequestNotice} role="status">
          <span>{cashRequestNotice}</span>
          {onDismissCashRequestNotice && (
            <button type="button" onClick={onDismissCashRequestNotice} aria-label="Cerrar aviso">
              <X size={13} />
            </button>
          )}
        </div>
      )}
      <POSPaymentPanel
        key={`payments-${tabId}`}
        totalAmount={totalToPay}
        payments={payments}
        onChange={onPaymentsChange}
        drafts={paymentDrafts}
        onDraftsChange={onPaymentDraftsChange}
        exchangeRate={rate}
        sessionDrawer={sessionDrawer}
        onAbastecer={onAbastecer}
        onRequestCash={onRequestCash}
        requestCashLabel={requestCashLabel}
        isAdmin={isAdmin}
        pendingCashRequest={pendingCashRequest}
        onCancelCashRequest={onCancelCashRequest}
        disableGiftcard={disableGiftcard}
      />
    </>
  )
}

function ItemsModule({ items, onUpdateQty, onRemove, rate }) {
  return (
    <div className={cartStyles.itemsList}>
      {items.length === 0 ? (
        <div className={cartStyles.emptySmall}>
          <ShoppingBag size={28} />
          <p>El carrito está vacío</p>
        </div>
      ) : (
        items.map((item, index) => {
          const hasWsPrice = !!(item.variant.wholesale_price || item.product.wholesale_price)
          return (
            <div key={item.variant.id} className={cartStyles.item}>
              <div className={cartStyles.itemThumb}>
                {getVariantImage(item.product, item.variant) ? (
                  <img src={getVariantImage(item.product, item.variant)} alt={item.product.name} />
                ) : (
                  <ShoppingBag size={18} />
                )}
              </div>
              <div className={cartStyles.itemInfo}>
                <p className={cartStyles.itemName}>
                  {item.product.name}
                  <span
                    className={`badge ${item.product?.store_id === 'usa' ? 'badge-warning' : 'badge-primary'}`}
                    style={{ marginLeft: '0.35rem', verticalAlign: 'middle' }}
                  >
                    {item.product?.store_id === 'usa' ? 'USA' : 'Elite'}
                  </span>
                  {hasWsPrice && (
                    <span className={`${cartStyles.modeBadge} ${item.wholesale ? cartStyles.modeBadgeWholesale : cartStyles.modeBadgeRetail}`}>
                      {item.wholesale ? 'Mayor' : 'Detal'}
                    </span>
                  )}
                </p>
                <p className={cartStyles.itemVariant}>{formatVariantLabel(item.variant, item.product?.categories?.size_label)}</p>
                <p className={cartStyles.itemPrice}>
                  ${item.price.toFixed(2)} c/u {rate > 0 && <span className={cartStyles.bsPrice}>· {formatBs(usdToBs(item.price, rate))}</span>}
                </p>
                <div className={cartStyles.qtyRow}>
                  <button
                    type="button"
                    className={cartStyles.qtyBtn}
                    onClick={() => onUpdateQty(index, item.quantity - 1)}
                    disabled={item.quantity <= 1}
                  >
                    <Minus size={12} />
                  </button>
                  <span className={cartStyles.qtyValue}>{item.quantity}</span>
                  <button
                    type="button"
                    className={cartStyles.qtyBtn}
                    onClick={() => onUpdateQty(index, item.quantity + 1)}
                    disabled={item.quantity >= item.variant.stock}
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </div>
              <button type="button" className={cartStyles.removeBtn} onClick={() => onRemove(index)} aria-label="Eliminar">
                <Trash2 size={14} />
              </button>
            </div>
          )
        })
      )}
    </div>
  )
}

function SummaryModule({
  tabId,
  subtotal,
  discount,
  dayDiscountAmount,
  creditApplied,
  totalToPay,
  totalPaid,
  difference,
  rate,
  isMissing,
  payments,
  onPaymentsChange,
  customer,
  sessionDrawer,
}) {
  const differenceNum = Number(difference) || 0
  const creditTotal = (payments || []).reduce((sum, p) => sum + (parseFloat(p.vueltoCredito) || 0), 0)
  const creditChecked = differenceNum > 0 && Math.abs(creditTotal - differenceNum) < 0.005
  const customerDraft = customer || { id: '', id_number: '', name: '', phone: '' }
  const canLeaveCredit = Boolean(
    customerDraft.id ||
    (customerDraft.id_number?.trim() && customerDraft.name?.trim())
  )
  const changeTargetIndex = (() => {
    const cashIndex = (payments || []).findIndex(
      (p) => p.method === 'efectivo' && (parseFloat(p.amount) || 0) > 0
    )
    if (cashIndex >= 0) return cashIndex
    for (let index = (payments || []).length - 1; index >= 0; index -= 1) {
      if ((parseFloat(payments[index].amount) || 0) > 0) return index
    }
    return -1
  })()

  const handleChangeCredit = (checked) => {
    if (changeTargetIndex < 0) return
    const updated = (payments || []).map((payment, index) => {
      const isTarget = index === changeTargetIndex
      if (!isTarget) return { ...payment, vueltoCredito: null }
      if (checked) {
        return {
          ...payment,
          changeBills: {},
          vueltoBs: null,
          vueltoPm: null,
          vueltoPmReference: null,
          vueltoCredito: String(differenceNum),
        }
      }
      return { ...payment, vueltoCredito: null, changeBills: null }
    })
    onPaymentsChange(updated)
  }

  return (
    <>
      <div className={cartStyles.summaryRow}>
        <span>Subtotal</span>
        <strong>${(Number(subtotal) || 0).toFixed(2)}</strong>
      </div>
      {dayDiscountAmount > 0 && (
        <div className={`${cartStyles.summaryRow} ${cartStyles.discountRow}`}>
          <span><CalendarDays size={12} /> Descuento del día</span>
          <strong>-${Number(dayDiscountAmount).toFixed(2)}</strong>
        </div>
      )}
      {discount > 0 && (
        <div className={`${cartStyles.summaryRow} ${cartStyles.discountRow}`}>
          <span><Ticket size={12} /> Descuento</span>
          <strong>-${Number(discount).toFixed(2)}</strong>
        </div>
      )}
      {creditApplied > 0 && (
        <div className={`${cartStyles.summaryRow} ${cartStyles.discountRow}`}>
          <span><Wallet size={12} /> Crédito usado</span>
          <strong>-${Number(creditApplied).toFixed(2)}</strong>
        </div>
      )}
      <div className={cartStyles.totalBox}>
        <span className={cartStyles.totalLabel}>Total a pagar</span>
        <strong className={cartStyles.totalValue}>${Number(totalToPay || 0).toFixed(2)}</strong>
      </div>
      {rate > 0 && (
        <p className={cartStyles.totalBs}>≈ {formatBs(bsCeilFromUsd(Number(totalToPay) || 0, rate))} (tasa euro)</p>
      )}
      <div className={cartStyles.summaryRow}>
        <span>Total pagado</span>
        <strong>${Number(totalPaid || 0).toFixed(2)}</strong>
      </div>
      {differenceNum > 0 && (
        <div className={cartStyles.summaryHighlight} style={{ background: '#dcfce7', color: '#166534' }}>
          <span>{creditChecked ? 'Vuelto en crédito' : 'Vuelto'}</span>
          <strong>${differenceNum.toFixed(2)}{rate > 0 && ` · ≈ ${formatBs(usdToBs(differenceNum, rate))}`}</strong>
        </div>
      )}

      {differenceNum > 0 && (
        <>
          <label
            className={`${cartStyles.changeCreditCheck} ${(!canLeaveCredit || changeTargetIndex < 0) ? cartStyles.changeCreditCheckDisabled : ''}`}
          >
            <input
              type="checkbox"
              checked={creditChecked}
              onChange={(e) => handleChangeCredit(e.target.checked)}
              disabled={!canLeaveCredit || changeTargetIndex < 0}
            />
            <span>
              <Wallet size={14} /> Dejar el vuelto de ${differenceNum.toFixed(2)} en crédito
            </span>
          </label>
          {!canLeaveCredit && (
            <p className={cartStyles.changeCreditHint}>
              Registra cédula y nombre del cliente para dejar el vuelto en crédito.
            </p>
          )}
        </>
      )}

      <VueltoMixto
        key={`vuelto-${tabId}`}
        difference={differenceNum}
        payments={payments}
        onPaymentsChange={onPaymentsChange}
        exchangeRate={rate}
        sessionDrawer={sessionDrawer}
        customer={customerDraft}
      />
      {isMissing && (
        <div className={cartStyles.summaryHighlight} style={{ background: '#fee2e2', color: '#991b1b' }}>
          <span>Faltante</span>
          <strong>
            ${Math.max(0, (Number(totalToPay) || 0) - (Number(totalPaid) || 0)).toFixed(2)}
            {rate > 0 && ` · ≈ ${formatBs(bsCeilFromUsd(Math.max(0, (Number(totalToPay) || 0) - (Number(totalPaid) || 0)), rate))}`}
          </strong>
        </div>
      )}
    </>
  )
}

export default function POSWorkspace({
  userId,
  tabId = 'default',
  items,
  subtotal,
  discount,
  dayDiscount,
  dayDiscountAmount,
  totalToPay,
  creditApplied,
  customer,
  onCustomerChange,
  payments,
  onPaymentsChange,
  paymentDrafts,
  onPaymentDraftsChange,
  draftNotice,
  onDiscardDraft,
  onDismissDraftNotice,
  onUpdateQty,
  onRemove,
  onClear,
  onPay,
  disabled,
  error,
  totalPaid,
  difference,
  appliedCoupon,
  onApplyCoupon,
  onRemoveCoupon,
  onRedeemCoupon,
  wholesaleMode,
  onToggleWholesale,
  exchangeRate,
  sessionDrawer,
  onAbastecer,
  onRequestCash,
  requestCashLabel,
  isAdmin,
  pendingCashRequest,
  onCancelCashRequest,
  cashRequestNotice,
  onDismissCashRequestNotice,
  disableGiftcard,
  onAddItem,
}) {
  const rate = parseFloat(exchangeRate) || 0
  const totalToPayNum = parseFloat(totalToPay) || 0
  const totalPaidNum = parseFloat(totalPaid) || 0
  const differenceNum = parseFloat(difference) || 0
  const PAID_TOLERANCE = 0.005
  const isComplete = items.length > 0 && (totalToPayNum === 0 || totalPaidNum + PAID_TOLERANCE >= totalToPayNum)
  const isMissing = items.length > 0 && totalToPayNum > totalPaidNum + PAID_TOLERANCE
  const bsOverpay = (payments || []).some(
    (p) => (p.method === 'punto' || p.method === 'pago_movil') && (parseFloat(p.amount) || 0) > totalToPayNum + 0.01
  )

  const storageKey = `${STORAGE_PREFIX}:${userId || 'anon'}`
  const initialSaved = useMemo(() => readSaved(storageKey), [storageKey])
  const [layout, setLayout] = useState(initialSaved.layout)
  const [collapsed, setCollapsed] = useState(initialSaved.collapsed)
  const [expandedHeights, setExpandedHeights] = useState(initialSaved.heights)
  const [editing, setEditing] = useState(false)
  const loadedKeyRef = useRef(storageKey)
  const { width, containerRef, mounted } = useContainerWidth({
    measureBeforeMount: true,
    debounceTimeout: 100,
  })

  useEffect(() => {
    if (loadedKeyRef.current === storageKey) return
    loadedKeyRef.current = null
    const saved = readSaved(storageKey)
    setLayout(saved.layout)
    setCollapsed(saved.collapsed)
    setExpandedHeights(saved.heights)
    loadedKeyRef.current = storageKey
  }, [storageKey])

  const persist = (nextLayout, nextCollapsed, nextHeights) => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        layout: nextLayout,
        collapsed: nextCollapsed,
        heights: nextHeights,
      }))
    } catch {
      // localStorage can be unavailable in private mode; the layout still works in memory.
    }
  }

  const handleLayoutChange = (nextLayout) => {
    if (loadedKeyRef.current !== storageKey) return
    const next = normalizeLayout(nextLayout)
    if (layoutsEqual(next, layout)) return
    setLayout(next)
    persist(next, collapsed, expandedHeights)
  }

  const toggleCollapsed = (id) => {
    const isCollapsed = Boolean(collapsed[id])
    const current = layout.find((item) => item.i === id) || DEFAULT_LAYOUT.find((item) => item.i === id)
    if (!current) return

    let nextHeights = expandedHeights
    let nextLayout
    if (isCollapsed) {
      const targetHeight = clamp(expandedHeights[id] || current.h || 3, 2, MAX_ROWS - current.y)
      nextLayout = layout.map((item) => (
        item.i === id ? { ...item, h: targetHeight } : item
      ))
    } else {
      nextHeights = { ...expandedHeights, [id]: current.h }
      nextLayout = layout.map((item) => (
        item.i === id ? { ...item, h: 1 } : item
      ))
    }

    const nextCollapsed = { ...collapsed, [id]: !isCollapsed }
    setCollapsed(nextCollapsed)
    setExpandedHeights(nextHeights)
    setLayout(nextLayout)
    persist(nextLayout, nextCollapsed, nextHeights)
  }

  const resetLayout = () => {
    const reset = normalizeLayout(DEFAULT_LAYOUT)
    setLayout(reset)
    setCollapsed({})
    setExpandedHeights({})
    setEditing(false)
    try {
      window.localStorage.removeItem(storageKey)
    } catch {
      // ignore
    }
  }

  const gridLayout = layout.map((item) => ({
    ...item,
    minH: collapsed[item.i] ? 1 : item.minH,
    isResizable: !collapsed[item.i],
  }))

  const renderModule = (id) => {
    const common = {
      id,
      editing,
      collapsed: Boolean(collapsed[id]),
      onToggleCollapsed: toggleCollapsed,
    }
    if (id === 'search') {
      return (
        <ModuleFrame {...common}>
          <POSProductSearch
            onAdd={onAddItem}
            wholesaleMode={wholesaleMode}
            exchangeRate={rate}
          />
        </ModuleFrame>
      )
    }
    if (id === 'customer') {
      return (
        <ModuleFrame {...common}>
          <CustomerModule customer={customer} onCustomerChange={onCustomerChange} disabled={disabled} />
        </ModuleFrame>
      )
    }
    if (id === 'coupons') {
      return (
        <ModuleFrame {...common}>
          <CouponsModule
            tabId={tabId}
            dayDiscount={dayDiscount}
            dayDiscountAmount={dayDiscountAmount}
            customer={customer}
            subtotal={subtotal}
            appliedCoupon={appliedCoupon}
            onApplyCoupon={onApplyCoupon}
            onRemoveCoupon={onRemoveCoupon}
            onRedeemCoupon={onRedeemCoupon}
            disabled={disabled}
          />
        </ModuleFrame>
      )
    }
    if (id === 'payments') {
      return (
        <ModuleFrame {...common}>
          <PaymentsModule
            tabId={tabId}
            totalToPay={totalToPayNum}
            payments={payments}
            onPaymentsChange={onPaymentsChange}
            paymentDrafts={paymentDrafts}
            onPaymentDraftsChange={onPaymentDraftsChange}
            rate={rate}
            sessionDrawer={sessionDrawer}
            onAbastecer={onAbastecer}
            onRequestCash={onRequestCash}
            requestCashLabel={requestCashLabel}
            isAdmin={isAdmin}
            pendingCashRequest={pendingCashRequest}
            onCancelCashRequest={onCancelCashRequest}
            cashRequestNotice={cashRequestNotice}
            onDismissCashRequestNotice={onDismissCashRequestNotice}
            disableGiftcard={disableGiftcard}
          />
        </ModuleFrame>
      )
    }
    if (id === 'items') {
      return (
        <ModuleFrame {...common}>
          <ItemsModule items={items} onUpdateQty={onUpdateQty} onRemove={onRemove} rate={rate} />
        </ModuleFrame>
      )
    }
    return (
      <ModuleFrame {...common}>
        <SummaryModule
          tabId={tabId}
          subtotal={subtotal}
          discount={discount}
          dayDiscountAmount={dayDiscountAmount}
          creditApplied={creditApplied}
          totalToPay={totalToPay}
          totalPaid={totalPaid}
          difference={differenceNum}
          rate={rate}
          isMissing={isMissing}
          payments={payments}
          onPaymentsChange={onPaymentsChange}
          customer={customer}
          sessionDrawer={sessionDrawer}
        />
      </ModuleFrame>
    )
  }

  return (
    <div ref={containerRef} className={styles.workspace}>
      {draftNotice && (
        <div className={cartStyles.draftNotice} role="status">
          <History size={15} />
          <span>{draftNotice}</span>
          {onDiscardDraft && (
            <button type="button" className={cartStyles.draftDiscard} onClick={onDiscardDraft}>
              Descartar
            </button>
          )}
          <button
            type="button"
            className={cartStyles.draftClose}
            onClick={onDismissDraftNotice}
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className={styles.toolbar}>
        <div className={styles.toolbarTitle}>
          <ShoppingBag size={18} />
          <span>Venta actual</span>
          <button
            type="button"
            className={`${styles.modeBtn} ${wholesaleMode ? styles.modeWholesale : styles.modeRetail}`}
            onClick={onToggleWholesale}
            title="Define el precio con el que se agregan los productos nuevos"
          >
            {wholesaleMode ? 'Agregar: Al mayor' : 'Agregar: Al detal'}
          </button>
        </div>
        <div className={styles.toolbarActions}>
          {editing ? (
            <>
              <span className={styles.editingHint}>Arrastra desde ⋮⋮ y redimensiona desde la esquina</span>
              <button type="button" className={styles.toolbarBtn} onClick={resetLayout}>
                <RotateCcw size={14} /> Restablecer
              </button>
              <button type="button" className={`btn btn-primary ${styles.doneBtn}`} onClick={() => setEditing(false)}>
                <Check size={14} /> Listo
              </button>
            </>
          ) : (
            <button type="button" className={styles.toolbarBtn} onClick={() => setEditing(true)}>
              <SlidersHorizontal size={14} /> Personalizar
            </button>
          )}
        </div>
      </div>

      {mounted && width > 0 ? (
        <GridLayout
          className={`${styles.grid} ${editing ? styles.gridEditing : ''}`}
          width={width}
          layout={gridLayout}
          gridConfig={{
            cols: COLS,
            rowHeight: 32,
            margin: [10, 10],
            containerPadding: [0, 0],
            maxRows: MAX_ROWS,
          }}
          dragConfig={{
            enabled: editing,
            handle: '.pos-drag-handle',
            cancel: '.pos-no-drag',
            enableUserSelectHack: false,
          }}
          resizeConfig={{
            enabled: editing,
            handles: ['se'],
            enableUserSelectHack: false,
          }}
          compactor={verticalCompactor}
          autoSize
          onLayoutChange={handleLayoutChange}
        >
          {layout.map((item) => (
            <div key={item.i} className={styles.cell}>
              {renderModule(item.i)}
            </div>
          ))}
        </GridLayout>
      ) : (
        <div className={styles.measuring}>Preparando el POS…</div>
      )}

      <div className={`${cartStyles.footer} ${styles.stickyFooter}`}>
        {error && <p className={cartStyles.error}>{error}</p>}
        <div className={cartStyles.actionsRow}>
          <button
            type="button"
            className={`btn btn-primary ${cartStyles.payBtn}`}
            onClick={onPay}
            disabled={disabled || !isComplete || bsOverpay}
          >
            {disabled ? 'Procesando...' : bsOverpay ? 'Revisa los montos en Bs' : isComplete ? 'Finalizar venta' : `Faltan $${Math.max(0, totalToPayNum - totalPaidNum).toFixed(2)}`}
          </button>

          {items.length > 0 && (
            <button type="button" className={cartStyles.clearBtn} onClick={onClear}>
              Vaciar carrito
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
