import { listRows, saveRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'
import {
  applyScanBatch,
  countSheetRow,
  makeDraftCountSheet,
  makeTransfer,
  parseCountSheet,
  restoreLateTransfer,
  signCountSheet,
  summarizeSheet,
  type CountSheet,
  type ScanApplyResult,
  type ScanSubmission,
} from '@/data/countsheet-model'

/**
 * 盘点差异单的读写服务。整张单据以「一行 + 明细 JSON」落盘，
 * 明细里每个库位用稳定 id 标识，扫码/续盘/签收都只按 id 对齐原库位。
 */

export interface LoadedCountSheet {
  id: number
  sheet: CountSheet
  summary: ReturnType<typeof summarizeSheet>
}

function viewOf(sheet: CountSheet) {
  const summary = summarizeSheet(sheet)
  return {
    scannedLocations: summary.scannedSlots.map((slot) => slot.location),
    todoLocations: summary.todoSlots.map((slot) => slot.location),
    inTransit: summary.inTransit,
    pendingVerify: summary.pendingVerify,
  }
}

export async function loadCountSheets(): Promise<LoadedCountSheet[]> {
  const rows = await listRows('count')
  return rows
    .map((row): LoadedCountSheet | null => {
      const sheet = parseCountSheet(row)
      return sheet ? { id: Number(row.id), sheet, summary: summarizeSheet(sheet) } : null
    })
    .filter((item): item is LoadedCountSheet => item !== null)
}

export async function loadCountSheet(id: number): Promise<LoadedCountSheet | null> {
  const sheets = await loadCountSheets()
  return sheets.find((item) => item.id === id) ?? null
}

async function persist(sheet: CountSheet, id: number): Promise<void> {
  const rows = await listRows('count')
  const row: EntryRow = countSheetRow(sheet, id, viewOf(sheet))
  const index = rows.findIndex((item) => Number(item.id) === id)
  const next = index >= 0 ? rows.map((item, i) => (i === index ? row : item)) : [...rows, row]
  await saveRows('count', next)
}

export async function createCountSheet(): Promise<LoadedCountSheet> {
  const sheet = makeDraftCountSheet()
  const rows = await listRows('count')
  const id = Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
  await persist(sheet, id)
  return { id, sheet, summary: summarizeSheet(sheet) }
}

export async function toggleLocation(sheet: CountSheet, id: number, locationId: string): Promise<LoadedCountSheet> {
  const selected = sheet.selected.includes(locationId)
    ? sheet.selected.filter((item) => item !== locationId)
    : [...sheet.selected, locationId]
  const next: CountSheet = { ...sheet, selected }
  if (next.status === '草稿' && selected.length > 0) next.status = '扫码中'
  await persist(next, id)
  return { id, sheet: next, summary: summarizeSheet(next) }
}

export async function submitScanBatch(
  sheet: CountSheet,
  id: number,
  submissions: ScanSubmission[],
): Promise<{ loaded: LoadedCountSheet; result: ScanApplyResult }> {
  const result = applyScanBatch(sheet, submissions)
  const next = result.sheet
  await persist(next, id)
  return { loaded: { id, sheet: next, summary: summarizeSheet(next) }, result }
}

export async function signSheet(sheet: CountSheet, id: number, signedBy: string): Promise<{ loaded: LoadedCountSheet; message: string; ok: boolean }> {
  const result = signCountSheet(sheet, signedBy)
  if (result.ok) await persist(result.sheet, id)
  return {
    loaded: { id, sheet: result.sheet, summary: summarizeSheet(result.sheet) },
    message: result.message,
    ok: result.ok,
  }
}

export async function restoreTransfer(sheet: CountSheet, id: number, transferId: string): Promise<{ loaded: LoadedCountSheet; message: string; ok: boolean }> {
  const result = restoreLateTransfer(sheet, transferId)
  if (result.ok) await persist(result.sheet, id)
  return {
    loaded: { id, sheet: result.sheet, summary: summarizeSheet(result.sheet) },
    message: result.message,
    ok: result.ok,
  }
}

export async function attachTransferSign(
  sheet: CountSheet,
  id: number,
  transferId: string,
  patch: { outboundSignNo?: string; returnSignNo?: string },
): Promise<LoadedCountSheet> {
  const transfers = sheet.transfers.map((transfer) =>
    transfer.id === transferId ? { ...transfer, ...patch } : transfer,
  )
  const next: CountSheet = { ...sheet, transfers }
  await persist(next, id)
  return { id, sheet: next, summary: summarizeSheet(next) }
}

export async function addTransfer(sheet: CountSheet, id: number): Promise<LoadedCountSheet> {
  const existing = new Set(sheet.transfers.map((transfer) => transfer.id))
  const base = makeTransfer('', '')
  let seq = sheet.transfers.length + 1
  while (existing.has(`${base.id}-${seq}`)) seq += 1
  const transfer = { ...base, id: `${base.id}-${seq}` }
  const next: CountSheet = { ...sheet, transfers: [...sheet.transfers, transfer] }
  await persist(next, id)
  return { id, sheet: next, summary: summarizeSheet(next) }
}
