export const CASH_BOXES = [
  {
    id: 'elite',
    label: 'Elite Store Women',
    short: 'Elite Store',
    description: 'Ropa y accesorios de mujer.',
  },
  {
    id: 'men',
    label: 'Elite Store Men / USA',
    short: 'Men / USA',
    description: 'Elite Store Men’s y productos USA.',
  },
]

export const cashBoxLabel = (id) => (
  CASH_BOXES.find((box) => box.id === id)?.label || 'Sin caja'
)

export const cashBoxShort = (id) => (
  CASH_BOXES.find((box) => box.id === id)?.short || id || 'Sin caja'
)

export const otherCashBox = (id) => (
  CASH_BOXES.find((box) => box.id !== id)?.id || null
)
