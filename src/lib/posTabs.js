// Pestañas de ventas abiertas del POS.
// Se guardan por usuario en el navegador y se conservan hasta que se cierren.

import { clearPosDraft, loadPosDraft, posDraftHasContent } from './posDraft'

const KEY_PREFIX = 'elite:pos:tabs:v1:'
const TABS_VERSION = 1
export const MAX_POS_TABS = 8

const EMPTY_CUSTOMER = {
  id: '',
  id_number: '',
  name: '',
  phone: '',
  points: 0,
  balance: 0,
}

function storageAvailable() {
  return typeof window !== 'undefined' && !!window.localStorage
}

function createTabId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `pos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function posTabsKey(userId) {
  return `${KEY_PREFIX}${userId}`
}

export function createTab(number = 1) {
  return {
    id: createTabId(),
    number,
    items: [],
    customer: { ...EMPTY_CUSTOMER },
    payments: [],
    paymentDrafts: {},
    appliedCoupon: null,
    wholesaleMode: false,
  }
}

export function tabTitle(tab) {
  const name = String(tab?.customer?.name || '').trim()
  return name || `Venta ${tab?.number || ''}`.trim()
}

export function tabItemCount(tab) {
  return (tab?.items || []).reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0)
}

export function tabHasContent(tab) {
  return posDraftHasContent(tab)
}

function normalizeTabs(rawTabs) {
  if (!Array.isArray(rawTabs)) return []

  const tabs = []
  const seenIds = new Set()
  const seenNumbers = new Set()
  let autoNumber = 1

  for (const raw of rawTabs.slice(0, MAX_POS_TABS)) {
    if (!raw || typeof raw !== 'object') continue

    let id = typeof raw.id === 'string' && raw.id ? raw.id : createTabId()
    if (seenIds.has(id)) id = createTabId()
    seenIds.add(id)

    let number = Number(raw.number)
    if (!Number.isFinite(number) || number <= 0 || seenNumbers.has(number)) {
      while (seenNumbers.has(autoNumber)) autoNumber += 1
      number = autoNumber
    }
    seenNumbers.add(number)
    autoNumber = Math.max(autoNumber, number + 1)

    tabs.push({
      id,
      number,
      items: Array.isArray(raw.items) ? raw.items.filter(Boolean) : [],
      customer: raw.customer && typeof raw.customer === 'object'
        ? { ...EMPTY_CUSTOMER, ...raw.customer }
        : { ...EMPTY_CUSTOMER },
      payments: Array.isArray(raw.payments) ? raw.payments.filter(Boolean) : [],
      paymentDrafts: raw.paymentDrafts && typeof raw.paymentDrafts === 'object'
        ? raw.paymentDrafts
        : {},
      appliedCoupon: raw.appliedCoupon && typeof raw.appliedCoupon === 'object'
        ? raw.appliedCoupon
        : null,
      wholesaleMode: !!raw.wholesaleMode,
    })
  }

  return tabs
}

function buildState(tabs, activeTabId, nextNumber) {
  const normalized = normalizeTabs(tabs)
  const active = normalized.some((tab) => tab.id === activeTabId)
    ? activeTabId
    : normalized[0]?.id
  const maxNumber = normalized.reduce((max, tab) => Math.max(max, tab.number), 0)
  return {
    tabs: normalized,
    activeTabId: active,
    nextNumber: Math.max(Number(nextNumber) || 1, maxNumber + 1),
  }
}

function migrateDraft(userId) {
  const draft = loadPosDraft(userId)
  if (!draft) return null

  if (!posDraftHasContent(draft)) {
    clearPosDraft(userId)
    return null
  }

  const tab = createTab(1)
  tab.items = Array.isArray(draft.items) ? draft.items.filter(Boolean) : []
  tab.customer = { ...EMPTY_CUSTOMER, ...(draft.customer || {}) }
  tab.payments = Array.isArray(draft.payments) ? draft.payments.filter(Boolean) : []
  tab.paymentDrafts = draft.paymentDrafts && typeof draft.paymentDrafts === 'object'
    ? draft.paymentDrafts
    : {}
  tab.appliedCoupon = draft.appliedCoupon || null
  tab.wholesaleMode = !!draft.wholesaleMode

  clearPosDraft(userId)
  return buildState([tab], tab.id, 2)
}

export function loadPosTabs(userId) {
  if (!userId || !storageAvailable()) return null

  const key = posTabsKey(userId)
  let raw = null
  try {
    raw = JSON.parse(window.localStorage.getItem(key) || 'null')
  } catch (error) {
    console.error('No se pudieron leer las ventas abiertas:', error)
    try {
      window.localStorage.removeItem(key)
    } catch {
      // ignore
    }
  }

  if (raw && raw.version === TABS_VERSION) {
    const tabs = normalizeTabs(raw.tabs)
    if (tabs.length > 0) {
      clearPosDraft(userId)
      return buildState(tabs, raw.activeTabId, raw.nextNumber)
    }
    try {
      window.localStorage.removeItem(key)
    } catch {
      // ignore
    }
  } else if (raw) {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // ignore
    }
  }

  return migrateDraft(userId)
}

export function savePosTabs(userId, { tabs, activeTabId, nextNumber }) {
  if (!userId || !storageAvailable()) {
    return { ok: false, error: 'No hay almacenamiento disponible en este navegador.' }
  }

  const state = buildState(tabs, activeTabId, nextNumber)
  if (state.tabs.length === 0) {
    return { ok: false, error: 'No hay ventas para guardar.' }
  }

  try {
    window.localStorage.setItem(posTabsKey(userId), JSON.stringify({
      version: TABS_VERSION,
      savedAt: new Date().toISOString(),
      activeTabId: state.activeTabId,
      nextNumber: state.nextNumber,
      tabs: state.tabs,
    }))
    return { ok: true, state }
  } catch (error) {
    console.error('No se pudieron guardar las ventas abiertas:', error)
    return {
      ok: false,
      error: error?.name === 'QuotaExceededError'
        ? 'No hay espacio en el navegador para guardar más ventas abiertas.'
        : 'No se pudieron guardar las ventas abiertas.',
    }
  }
}

export function clearPosTabs(userId) {
  if (!userId || !storageAvailable()) return
  try {
    window.localStorage.removeItem(posTabsKey(userId))
  } catch (error) {
    console.error('No se pudieron borrar las ventas abiertas:', error)
  }
}
