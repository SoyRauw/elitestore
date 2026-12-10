import { supabase } from './supabase'

export const SUPPLY_STORE = 'usa'

export const PAYMENT_METHODS = [
  ['zelle', 'Zelle'],
  ['tarjeta', 'Tarjeta'],
  ['efectivo', 'Efectivo'],
  ['transferencia', 'Transferencia'],
  ['otro', 'Otro'],
]

export const PAYMENT_LABELS = Object.fromEntries(PAYMENT_METHODS)

export const BOX_STATUS = {
  armando: { label: 'Armando', className: 'warning' },
  enviada: { label: 'Enviada', className: 'info' },
  recibida: { label: 'Recibida', className: 'success' },
  cancelada: { label: 'Cancelada', className: 'danger' },
}

export const ZELLE_TYPES = [
  ['transfer_elite', 'Transferencia a Elite', 'out'],
  ['transfer_usa', 'Transferencia a USA', 'out'],
  ['reimbursement', 'Reembolso al tío', 'out'],
  ['fee', 'Comisión', 'out'],
  ['adjustment', 'Ajuste', 'both'],
  ['other', 'Otro', 'both'],
]

export const ZELLE_TYPE_LABELS = Object.fromEntries(
  ZELLE_TYPES.map(([value, label]) => [value, label])
)

export const money = (value) => `$${(Number(value) || 0).toFixed(2)}`

export const numberValue = (value) => {
  const parsed = parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100

export const todayISO = () => {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const monthStartISO = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`
}

export const monthEndISO = () => {
  const date = new Date()
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0)
  return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`
}

export const emptyInvoiceItem = (overrides = {}) => ({
  id: `temp-${crypto.randomUUID()}`,
  description: '',
  raw_description: '',
  quantity: 1,
  unit_price: '',
  discount: '',
  savings: '',
  line_total: '',
  product_id: null,
  variant_id: null,
  update_cost: true,
  suggestions: [],
  ...overrides,
})

export const emptyInvoice = () => ({
  id: null,
  supplier: '',
  invoice_number: '',
  purchase_date: todayISO(),
  subtotal: '',
  tax: '',
  discount: '',
  total: '',
  savings: '',
  payment_method: 'tarjeta',
  payment_reference: '',
  paid_by: '',
  status: 'confirmada',
  image_path: null,
  ocr_text: '',
  notes: '',
  items: [emptyInvoiceItem()],
})

export const itemLineTotal = (item) => {
  if (item.line_total !== '' && item.line_total != null) return round2(numberValue(item.line_total))
  const quantity = numberValue(item.quantity) || 1
  const unit = numberValue(item.unit_price)
  const discount = numberValue(item.discount)
  return round2(quantity * unit - discount)
}

export const itemUnitCost = (item) => {
  const quantity = numberValue(item.quantity) || 1
  const total = itemLineTotal(item)
  return quantity > 0 ? Math.round((total / quantity) * 1000) / 1000 : 0
}

export const invoiceItemsTotal = (items = []) => round2(
  items.reduce((sum, item) => sum + itemLineTotal(item), 0)
)

export const invoiceExpectedTotal = (invoice) => round2(
  invoiceItemsTotal(invoice.items) + numberValue(invoice.tax) - numberValue(invoice.discount)
)

export const invoiceImageUrl = async (path) => {
  if (!path) return null
  const { data, error } = await supabase.storage
    .from('purchase-invoices')
    .createSignedUrl(path, 60 * 60)
  if (error) return null
  return data?.signedUrl || null
}

export const uploadInvoiceImage = async (file) => {
  if (!file) return null
  const safeName = (file.name || 'factura')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(-80)
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}-${safeName}`
  const { error } = await supabase.storage
    .from('purchase-invoices')
    .upload(path, file, { upsert: false, contentType: file.type || undefined })
  if (error) throw error
  return path
}

export const nextBoxNumber = async () => {
  const { data, error } = await supabase
    .from('shipment_boxes')
    .select('box_number')
    .order('created_at', { ascending: false })
    .limit(1)
  if (error) return ''
  const last = data?.[0]?.box_number || ''
  const number = parseInt(String(last).replace(/\D/g, ''), 10)
  if (!Number.isFinite(number)) return ''
  return `CAJA-${String(number + 1).padStart(3, '0')}`
}

export const variantLabel = (variant) => {
  if (!variant) return 'Sin variante'
  const parts = [variant.color, variant.variant_name, variant.size].filter(Boolean)
  return parts.join(' / ') || 'Única'
}

export const zelleTypeLabel = (type) => ZELLE_TYPE_LABELS[type] || type || 'Movimiento'

export const zelleSignedAmount = (entry) => {
  const amount = numberValue(entry.amount)
  return entry.direction === 'in' ? amount : -amount
}
