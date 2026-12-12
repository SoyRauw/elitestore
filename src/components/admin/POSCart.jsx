import { CalendarDays, ShoppingBag, Trash2, Minus, Plus, Ticket, Wallet, History, X } from 'lucide-react'
import { formatVariantLabel, getVariantImage } from '../../lib/sku'
import { usdToBs, bsCeilFromUsd, formatBs } from '../../lib/rate'
import POSPaymentPanel from './POSPaymentPanel'
import VueltoMixto from './VueltoMixto'
import CouponSelector from './CouponSelector'
import styles from './POSCart.module.css'

export default function POSCart({
  tabId = 'default',
  items,
  subtotal,
  discount,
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
  wholesaleMode = false,
  onToggleWholesale,
  exchangeRate,
  sessionDrawer,
  onAbastecer,
  onRequestCash,
  requestCashLabel,
  isAdmin = false,
  pendingCashRequest = null,
  onCancelCashRequest,
  cashRequestNotice = '',
  onDismissCashRequestNotice,
  summaryTopNode,
  disableGiftcard = false,
  dayDiscount = null,
  dayDiscountAmount = 0,
}) {
  const totalToPayNum = parseFloat(totalToPay) || 0
  const totalPaidNum = parseFloat(totalPaid) || 0
  const differenceNum = parseFloat(difference) || 0
  const rate = parseFloat(exchangeRate) || 0
  const handleApplyCustomer = (coupon) => onApplyCoupon({ type: 'customer', coupon })
  const handleRedeemReward = (coupon) => onRedeemCoupon(coupon)
  // Tolerance of half a cent to absorb float residuals from Bs conversions
  const PAID_TOLERANCE = 0.005
  const isComplete = items.length > 0 && (totalToPayNum === 0 || totalPaidNum + PAID_TOLERANCE >= totalToPayNum)
  const isMissing = items.length > 0 && totalToPayNum > totalPaidNum + PAID_TOLERANCE
  // Un pago electrónico en Bs (punto / pago móvil) mayor que toda la venta = casi seguro error de dedo
  const bsOverpay = (payments || []).some(
    (p) => (p.method === 'punto' || p.method === 'pago_movil') && (parseFloat(p.amount) || 0) > totalToPayNum + 0.01
  )
  const customerDraft = customer || { id: '', id_number: '', name: '', phone: '' }
  const creditTotal = (payments || []).reduce((sum, p) => sum + (parseFloat(p.vueltoCredito) || 0), 0)
  const creditChecked = differenceNum > 0 && Math.abs(creditTotal - differenceNum) < 0.005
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

  const handleIdNumberChange = (value) => {
    onCustomerChange({ ...customerDraft, id_number: value })
  }


  return (
    <div className={styles.cart}>
      {draftNotice && (
        <div className={styles.draftNotice} role="status">
          <History size={15} />
          <span>{draftNotice}</span>
          {onDiscardDraft && (
            <button type="button" className={styles.draftDiscard} onClick={onDiscardDraft}>
              Descartar
            </button>
          )}
          <button
            type="button"
            className={styles.draftClose}
            onClick={onDismissDraftNotice}
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}
      <div className={styles.header}>
        <h3 className={styles.title}><ShoppingBag size={18} /> Venta actual</h3>
        <button
          type="button"
          className={`${styles.modeBtn} ${wholesaleMode ? styles.modeWholesale : styles.modeRetail}`}
          onClick={onToggleWholesale}
          title="Define el precio con el que se agregan los productos nuevos"
        >
          {wholesaleMode ? 'Agregar: Al mayor' : 'Agregar: Al detal'}
        </button>
      </div>

      <div className={styles.body}>
        {/* Columna izquierda: Cliente + Pagos */}
        <div className={styles.leftCol}>
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Cliente (obligatorio)</div>
            <div className={styles.row}>
              <div className={styles.field}>
                <label>Cédula / RIF *</label>
                <input
                  className={styles.input}
                  value={customerDraft.id_number || ''}
                  onChange={(e) => handleIdNumberChange(e.target.value)}
                  placeholder="V-12345678"
                  disabled={disabled}
                />
              </div>
              <div className={styles.field}>
                <label>Teléfono</label>
                <input
                  className={styles.input}
                  value={customerDraft.phone || ''}
                  onChange={(e) => onCustomerChange({ ...customerDraft, phone: e.target.value })}
                  placeholder="0414-0000000"
                  disabled={disabled}
                />
              </div>
            </div>
            <div className={styles.field} style={{ marginTop: '0.5rem' }}>
              <label>Nombre *</label>
              <input
                className={styles.input}
                value={customerDraft.name || ''}
                onChange={(e) => onCustomerChange({ ...customerDraft, name: e.target.value })}
                placeholder="Nombre del cliente"
                disabled={disabled}
              />
            </div>
            {(customerDraft.id || customerDraft.balance > 0) && (
              <div className={styles.balanceRow}>
                <span><Wallet size={14} /> Saldo disponible</span>
                <strong>${(customerDraft.balance || 0).toFixed(2)}</strong>
              </div>
            )}
          </div>

          <div className={styles.section}>
            <div className={styles.sectionTitle}>Cupones</div>
            {dayDiscountAmount > 0 ? (
              <div className={styles.dayDiscountBanner}>
                <div className={styles.dayDiscountTitle}>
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
                <span className={styles.dayDiscountNote}>
                  Aplica solo a productos de detal. No se acumula con cupones.
                </span>
              </div>
            ) : (
              <CouponSelector
                key={`coupons-${tabId}`}
                customer={customer}
                subtotal={subtotal}
                appliedCoupon={appliedCoupon}
                onApplyCustomerCoupon={handleApplyCustomer}
                onRedeemRewardCoupon={handleRedeemReward}
                onRemoveCoupon={onRemoveCoupon}
                disabled={disabled}
              />
            )}
          </div>

          <div className={styles.section}>
            <div className={styles.sectionTitle}>Pagos</div>
            {cashRequestNotice && (
              <div className={styles.cashRequestNotice} role="status">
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
              totalAmount={totalToPayNum}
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
          </div>
        </div>

        {/* Columna derecha: Productos agregados + Resumen */}
        <div className={styles.rightCol}>
          <div className={`${styles.section} ${styles.itemsSection}`}>
            <div className={styles.sectionTitle}>Productos agregados</div>
            <div className={styles.itemsList}>
              {items.length === 0 ? (
                <div className={styles.emptySmall}>
                  <ShoppingBag size={28} />
                  <p>El carrito está vacío</p>
                </div>
              ) : (
                items.map((item, index) => {
                  const hasWsPrice = !!(item.variant.wholesale_price || item.product.wholesale_price)
                  return (
                  <div key={item.variant.id} className={styles.item}>
                    <div className={styles.itemThumb}>
                      {getVariantImage(item.product, item.variant) ? (
                        <img src={getVariantImage(item.product, item.variant)} alt={item.product.name} />
                      ) : (
                        <ShoppingBag size={18} />
                      )}
                    </div>
                    <div className={styles.itemInfo}>
                      <p className={styles.itemName}>
                        {item.product.name}
                        <span
                          className={`badge ${item.product?.store_id === 'usa' ? 'badge-warning' : 'badge-primary'}`}
                          style={{ marginLeft: '0.35rem', verticalAlign: 'middle' }}
                        >
                          {item.product?.store_id === 'usa' ? 'USA' : 'Elite'}
                        </span>
                        {hasWsPrice && (
                          <span className={`${styles.modeBadge} ${item.wholesale ? styles.modeBadgeWholesale : styles.modeBadgeRetail}`}>
                            {item.wholesale ? 'Mayor' : 'Detal'}
                          </span>
                        )}
                      </p>
                      <p className={styles.itemVariant}>{formatVariantLabel(item.variant, item.product?.categories?.size_label)}</p>
                      <p className={styles.itemPrice}>${item.price.toFixed(2)} c/u {rate > 0 && <span className={styles.bsPrice}>· {formatBs(usdToBs(item.price, rate))}</span>}</p>
                      <div className={styles.qtyRow}>
                        <button
                          className={styles.qtyBtn}
                          onClick={() => onUpdateQty(index, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                        >
                          <Minus size={12} />
                        </button>
                        <span className={styles.qtyValue}>{item.quantity}</span>
                        <button
                          className={styles.qtyBtn}
                          onClick={() => onUpdateQty(index, item.quantity + 1)}
                          disabled={item.quantity >= item.variant.stock}
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </div>
                    <button className={styles.removeBtn} onClick={() => onRemove(index)} aria-label="Eliminar">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  )
                })
              )}
            </div>
          </div>

          <div className={`${styles.section} ${styles.summarySection}`}>
            <div className={styles.sectionTitle}>Resumen</div>
            {summaryTopNode && (
              <div style={{ marginBottom: '0.5rem' }}>{summaryTopNode}</div>
            )}
            <div className={styles.summaryRow}>
              <span>Subtotal</span>
              <strong>${subtotal.toFixed(2)}</strong>
            </div>
            {dayDiscountAmount > 0 && (
              <div className={`${styles.summaryRow} ${styles.discountRow}`}>
                <span><CalendarDays size={12} /> Descuento del día</span>
                <strong>-${Number(dayDiscountAmount).toFixed(2)}</strong>
              </div>
            )}
            {discount > 0 && (
              <div className={`${styles.summaryRow} ${styles.discountRow}`}>
                <span><Ticket size={12} /> Descuento</span>
                <strong>-${discount.toFixed(2)}</strong>
              </div>
            )}
            {creditApplied > 0 && (
              <div className={`${styles.summaryRow} ${styles.discountRow}`}>
                <span><Wallet size={12} /> Crédito usado</span>
                <strong>-${creditApplied.toFixed(2)}</strong>
              </div>
            )}
            <div className={styles.totalBox}>
              <span className={styles.totalLabel}>Total a pagar</span>
              <strong className={styles.totalValue}>${totalToPay.toFixed(2)}</strong>
            </div>
            {rate > 0 && (
              <p className={styles.totalBs}>≈ {formatBs(bsCeilFromUsd(totalToPayNum, rate))} (tasa euro)</p>
            )}
            <div className={styles.summaryRow}>
              <span>Total pagado</span>
              <strong>${totalPaidNum.toFixed(2)}</strong>
            </div>
            {differenceNum > 0 && (
              <div className={styles.summaryHighlight} style={{ background: '#dcfce7', color: '#166534' }}>
                <span>{creditChecked ? 'Vuelto en crédito' : 'Vuelto'}</span>
                <strong>${differenceNum.toFixed(2)}{rate > 0 && ` · ≈ ${formatBs(usdToBs(differenceNum, rate))}`}</strong>
              </div>
            )}

            {differenceNum > 0 && (
              <>
                <label
                  className={`${styles.changeCreditCheck} ${(!canLeaveCredit || changeTargetIndex < 0) ? styles.changeCreditCheckDisabled : ''}`}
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
                  <p className={styles.changeCreditHint}>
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
              <div className={styles.summaryHighlight} style={{ background: '#fee2e2', color: '#991b1b' }}>
                <span>Faltante</span>
                <strong>${(totalToPayNum - totalPaidNum).toFixed(2)}{rate > 0 && ` · ≈ ${formatBs(bsCeilFromUsd(totalToPayNum - totalPaidNum, rate))}`}</strong>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className={styles.footer}>
        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.actionsRow}>
          <button
            className={`btn btn-primary ${styles.payBtn}`}
            onClick={onPay}
            disabled={disabled || !isComplete || bsOverpay}
          >
            {disabled ? 'Procesando...' : bsOverpay ? 'Revisa los montos en Bs' : isComplete ? 'Finalizar venta' : `Faltan $${Math.max(0, totalToPayNum - totalPaidNum).toFixed(2)}`}
          </button>

          {items.length > 0 && (
            <button className={styles.clearBtn} onClick={onClear}>
              Vaciar carrito
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
