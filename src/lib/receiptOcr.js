/**
 * OCR de facturas de compra con Tesseract.js (100% en el navegador).
 * No usa APIs externas ni manda la imagen a ningún servidor.
 */

const MONEY_AT_END = /(-?\$?\s*\d{1,3}(?:,\d{3})*(?:\.\d{2})|-?\$?\s*\d+\.\d{2})\s*[A-Z]?\s*$/
const MONEY_GLOBAL = /-?\$?\s*\d{1,3}(?:,\d{3})*(?:\.\d{2})|-?\$?\s*\d+\.\d{2}/g

const money = (value) => {
  const parsed = parseFloat(String(value ?? '').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100

const normalize = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ')
  .trim()

const upper = (value) => normalize(value).toUpperCase()

const moneyValues = (line) => {
  const matches = String(line || '').match(MONEY_GLOBAL) || []
  return matches.map(money)
}

const isMetadataLine = (line) => {
  const value = normalize(line)
  if (!value) return true
  if (/^(subtotal|total|tax|sales tax|total tax|you saved|savings|discount|change|credit|debit|visa|mastercard|amex|american express|discover|cash|zelle|auth|trace|ref|reference|invoice|receipt|manager|cashier|thank|club|terms|purchase|us debit|card|account|approval|transaction|time|date|phone|tel|www|http)/i.test(value)) {
    return true
  }
  if (/^store\s*(?:#|number|manager|hours|phone|address)/i.test(value)) return true
  if (/^(?:\d{3,5}\s+)?[A-Z0-9 .'-]+\b(?:AVE|ST|RD|BLVD|DR|LN|WAY|HWY|ROAD|STREET|AVENUE)\b/i.test(value)) return true
  if (/^\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}$/.test(value)) return true
  if (/^\d{8,}$/.test(value.replace(/\s/g, ''))) return true
  return false
}

const cleanDescription = (value) => normalize(value)
  .replace(/^[#*.\-\s]+/, '')
  .replace(/^\d{2,5}\s+/, '')
  .replace(/\s+[A-Z]$/, '')
  .trim()

const parseDate = (lines) => {
  const candidates = []
  for (const line of lines) {
    const matches = [...String(line).matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/g)]
    for (const match of matches) {
      let month = parseInt(match[1], 10)
      let day = parseInt(match[2], 10)
      let year = parseInt(match[3], 10)
      if (year < 100) year += 2000
      if (year < 2000 || year > 2100) continue
      if (month > 12 && day <= 12) {
        const swap = month
        month = day
        day = swap
      }
      if (month < 1 || month > 12 || day < 1 || day > 31) continue
      candidates.push(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
    }
  }
  return candidates[0] || null
}

const parseSupplier = (lines) => {
  const known = [
    [/publix/i, 'Publix'],
    [/walmart/i, 'Walmart'],
    [/costco/i, 'Costco'],
    [/target/i, 'Target'],
    [/walgreens/i, 'Walgreens'],
    [/cvs/i, 'CVS'],
    [/sedano/i, "Sedano's"],
    [/bravo/i, 'Bravo'],
    [/amazon/i, 'Amazon'],
  ]
  for (const line of lines.slice(0, 8)) {
    const value = normalize(line)
    if (!value || value.length < 3 || value.length > 50) continue
    if (isMetadataLine(value)) continue
    if (/^\d/.test(value)) continue
    for (const [regex, label] of known) {
      if (regex.test(value)) return label
    }
    return value.replace(/[.,:;]+$/, '')
  }
  return ''
}

const parseInvoiceNumber = (lines) => {
  const candidates = []
  for (const line of lines) {
    if (/^(reference|ref|invoice|receipt|auth|trace|transaction)\b/i.test(normalize(line))) {
      const digits = String(line).match(/\d{5,}/g) || []
      candidates.push(...digits)
    }
  }
  if (!candidates.length) return ''
  return candidates.sort((a, b) => b.length - a.length)[0]
}

const parsePayment = (lines) => {
  const line = lines.find((item) => /(visa|mastercard|amex|american express|discover|debit|credit|zelle|cash|efectivo)/i.test(item)) || ''
  let method = 'otro'
  if (/zelle/i.test(line)) method = 'zelle'
  else if (/\b(cash|efectivo)\b/i.test(line)) method = 'efectivo'
  else if (/(visa|mastercard|amex|american express|discover|debit|credit|card)/i.test(line)) method = 'tarjeta'

  let last4 = ''
  const last4Match = line.match(/(?:\*{2,}|x{2,}|ending\s*|card\s*)\s*(\d{4})\b/i)
  if (last4Match) last4 = last4Match[1]
  else {
    const groups = line.match(/\b\d{4}\b/g) || []
    last4 = groups[groups.length - 1] || ''
  }
  return { method, last4 }
}

const parseTotals = (lines) => {
  let subtotal = 0
  let tax = 0
  let discount = 0
  let total = 0
  let savings = 0

  for (const line of lines) {
    const value = normalize(line)
    const match = value.match(/^([A-Z0-9 .&/'-]+?)\s*:?\s*\$?\s*(-?\d+\.\d{2})\s*$/)
    if (!match) continue
    const label = match[1].trim().toUpperCase()
    const amount = Math.abs(money(match[2]))
    if (!amount && !/total|tax|subtotal|savings|discount/i.test(label)) continue

    if (label.includes('SUBTOTAL')) subtotal = amount
    else if (label.includes('TAX')) tax = amount
    else if (label.includes('SAVINGS')) savings = amount
    else if (label.includes('DISCOUNT')) discount = amount
    else if (label === 'TOTAL' || label.includes('TOTAL DUE') || label.includes('AMOUNT DUE') || label === 'BALANCE DUE') {
      total = amount
    }
  }

  return { subtotal, tax, discount, total, savings }
}

const quantityPatterns = [
  /(\d+(?:\.\d+)?)\s*@\s*\$?\s*(\d+\.\d{2})/i,
  /(\d+(?:\.\d+)?)\s*[xX]\s*\$?\s*(\d+\.\d{2})/i,
  /(\d+(?:\.\d+)?)\s*(?:lb|lbs|kg)\s*@\s*\$?\s*(\d+\.\d{2})/i,
]

const parseItems = (lines) => {
  const items = []
  let lastItem = null

  for (const rawLine of lines) {
    const line = normalize(rawLine)
    if (!line) continue

    if (/^(you saved|discount)\b/i.test(line)) {
      const values = moneyValues(line)
      const amount = Math.abs(values[values.length - 1] || 0)
      if (amount > 0 && lastItem) lastItem.savings = round2(lastItem.savings + amount)
      continue
    }

    if (isMetadataLine(line)) continue
    if (!MONEY_AT_END.test(line)) continue

    const values = moneyValues(line)
    if (!values.length) continue
    const lineTotal = Math.abs(values[values.length - 1])
    if (!lineTotal) continue

    const negative = values.find((value) => value < 0)
    let quantity = 1
    let unitPrice = lineTotal
    let description = line.replace(MONEY_AT_END, '').trim()

    for (const pattern of quantityPatterns) {
      const match = line.match(pattern)
      if (match) {
        quantity = parseFloat(match[1]) || 1
        unitPrice = parseFloat(match[2]) || lineTotal
        description = description.replace(match[0], '').trim()
        break
      }
    }

    description = cleanDescription(description)
    if (description.length < 2) {
      if (lastItem) {
        lastItem.quantity = round2(lastItem.quantity + (quantity || 1))
        lastItem.lineTotal = round2(lastItem.lineTotal + lineTotal)
        lastItem.unitCost = lastItem.quantity > 0
          ? Math.round((lastItem.lineTotal / lastItem.quantity) * 1000) / 1000
          : 0
      }
      continue
    }

    if (/^(phone|tel|www|http|store|cashier|manager)\b/i.test(description)) continue
    if (description.replace(/[^A-Z]/gi, '').length < 2) continue

    const discount = negative ? Math.abs(negative) : 0
    const item = {
      description,
      rawDescription: description,
      quantity,
      unitPrice,
      discount,
      savings: 0,
      lineTotal,
      unitCost: quantity > 0 ? Math.round((lineTotal / quantity) * 1000) / 1000 : 0,
    }
    items.push(item)
    lastItem = item
  }

  const grouped = new Map()
  items.forEach((item) => {
    const key = `${upper(item.description)}::${item.unitPrice.toFixed(2)}`
    const current = grouped.get(key)
    if (current) {
      current.quantity = round2(current.quantity + item.quantity)
      current.lineTotal = round2(current.lineTotal + item.lineTotal)
      current.savings = round2(current.savings + item.savings)
      current.discount = round2(current.discount + item.discount)
      current.unitCost = current.quantity > 0
        ? Math.round((current.lineTotal / current.quantity) * 1000) / 1000
        : 0
    } else {
      grouped.set(key, { ...item })
    }
  })

  return Array.from(grouped.values())
}

export function parseReceiptText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((line) => normalize(line))
    .filter(Boolean)

  const supplier = parseSupplier(lines)
  const purchaseDate = parseDate(lines)
  const invoiceNumber = parseInvoiceNumber(lines)
  const payment = parsePayment(lines)
  const totals = parseTotals(lines)
  const items = parseItems(lines)

  const itemsTotal = round2(items.reduce((sum, item) => sum + item.lineTotal, 0))
  const subtotal = totals.subtotal || itemsTotal
  const tax = totals.tax || 0
  const discount = totals.discount || 0
  const total = totals.total || round2(subtotal + tax - discount)
  const itemSavings = round2(items.reduce((sum, item) => sum + item.savings, 0))
  const savings = totals.savings || itemSavings

  const warnings = []
  if (items.length === 0) warnings.push('No se detectaron productos. Agrégalos manualmente.')
  if (items.length > 0 && Math.abs(itemsTotal - subtotal) > 0.02) {
    warnings.push(`Los renglones suman $${itemsTotal.toFixed(2)} pero el subtotal dice $${subtotal.toFixed(2)}.`)
  }
  const expectedTotal = round2(subtotal + tax - discount)
  if (total && Math.abs(expectedTotal - total) > 0.02) {
    warnings.push(`El total calculado es $${expectedTotal.toFixed(2)} y el total de la factura es $${total.toFixed(2)}.`)
  }

  return {
    supplier,
    invoiceNumber,
    purchaseDate,
    subtotal,
    tax,
    discount,
    total,
    savings,
    paymentMethod: payment.method,
    paymentReference: payment.last4,
    items,
    warnings,
    rawText,
  }
}

export async function preprocessInvoiceImage(file, { maxWidth = 2000 } = {}) {
  const bitmap = await createImageBitmap(file)
  const targetWidth = bitmap.width < 1400
    ? Math.min(Math.round(bitmap.width * 1.5), maxWidth)
    : Math.min(bitmap.width, maxWidth)
  const scale = targetWidth / bitmap.width
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(bitmap, 0, 0, width, height)

  const imageData = context.getImageData(0, 0, width, height)
  const pixels = imageData.data
  const contrast = 30
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast))
  for (let i = 0; i < pixels.length; i += 4) {
    const gray = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]
    const adjusted = Math.max(0, Math.min(255, factor * (gray - 128) + 128))
    pixels[i] = adjusted
    pixels[i + 1] = adjusted
    pixels[i + 2] = adjusted
  }
  context.putImageData(imageData, 0, 0)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('No se pudo preparar la imagen'))
    }, 'image/png')
  })
}

export async function runInvoiceOcr(file, onProgress) {
  onProgress?.(0.02, 'Preparando imagen...')
  const prepared = await preprocessInvoiceImage(file)
  const { createWorker } = await import('tesseract.js')

  onProgress?.(0.05, 'Cargando OCR...')
  const worker = await createWorker('eng', 1, {
    logger: (message) => {
      if (message.status === 'recognizing text') {
        onProgress?.(0.2 + (message.progress || 0) * 0.75, 'Leyendo factura...')
      }
    },
  })

  try {
    const { data } = await worker.recognize(prepared)
    const text = data?.text || ''
    onProgress?.(1, 'Listo')
    return { text, parsed: parseReceiptText(text) }
  } finally {
    await worker.terminate().catch(() => {})
  }
}
