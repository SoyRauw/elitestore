import { supabase } from './supabase'
import { CASH_BOXES, otherCashBox } from './cashBoxes'

export async function fetchOpenBoxSessions() {
  const { data, error } = await supabase
    .from('cash_sessions')
    .select('*')
    .eq('status', 'open')
    .in('store_id', CASH_BOXES.map((box) => box.id))
  if (error) throw error
  return Object.fromEntries((data || []).map((session) => [session.store_id, session]))
}

export async function createCashTransferRequest({
  fromBox,
  toBox,
  fromSessionId,
  toSessionId,
  amount,
  note = '',
  requestedBy,
}) {
  const value = Number(amount)
  if (!fromBox || !toBox || fromBox === toBox) throw new Error('Selecciona la otra caja')
  if (!fromSessionId || !toSessionId) throw new Error('Ambas cajas deben estar abiertas')
  if (!Number.isFinite(value) || value <= 0) throw new Error('Indica un monto válido')

  const { data, error } = await supabase
    .from('cash_transfer_requests')
    .insert([{
      from_store_id: fromBox,
      to_store_id: toBox,
      from_session_id: fromSessionId,
      to_session_id: toSessionId,
      requested_amount: value,
      note: note.trim() || null,
      requested_by: requestedBy,
    }])
    .select()
    .single()

  if (error) throw error
  return data
}

export async function fetchPendingCashTransfers() {
  const { data, error } = await supabase
    .from('cash_transfer_requests')
    .select('*')
    .eq('status', 'pending')
    .order('requested_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function approveCashTransfer(requestId, bills) {
  const { data, error } = await supabase.rpc('approve_cash_transfer', {
    p_request_id: requestId,
    p_bills: bills,
  })
  if (error) throw error
  return data
}

export async function rejectCashTransfer(requestId, note = '') {
  const { data, error } = await supabase.rpc('reject_cash_transfer', {
    p_request_id: requestId,
    p_note: note || null,
  })
  if (error) throw error
  return data
}

export function transferSourceLabel(request) {
  return CASH_BOXES.find((box) => box.id === request.from_store_id)?.label || request.from_store_id
}

export function transferTargetLabel(request) {
  return CASH_BOXES.find((box) => box.id === request.to_store_id)?.label || request.to_store_id
}

export function canApproveTransfer(request, { cashBox, isAdmin }) {
  return !!isAdmin || cashBox === request.from_store_id
}

export function oppositeBox(boxId) {
  return otherCashBox(boxId)
}
