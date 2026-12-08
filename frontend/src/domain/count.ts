import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'
import { summarizeSheet, type CountSheet } from '@/data/countsheet-model'

export const MODULE = 'count'
export const ENTITY = '盘点差异单'
export const NAME = '班次盘点差异单'
export const OPERATION_TERM = '签收差异单'
export const FIELDS = ["差异单编号","班次","交出人员","接班人员","盘点库位","已盘库位","待办库位","在途数量","待核差额","签收人员","盘点明细","登记编号","负责人","生效版本","附注"]
export const REQUIRED_FIELDS = ["交出人员","接班人员"]
export const STATUS_ORDER = ["草稿", "扫码中", "待签收", "已签收", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"签收差异单": "已签收", "提交确认": "待签收", "撤回记录": "已撤回"}

export function validate(values: Record<string, string>): string[] {
  return REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}状态记录`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
  }
}

// ── 跨模块：备件核对里的账面数量 ──
export async function getSpareBookQty(spareNo: string): Promise<number | null> {
  const spares = await listRows('spare')
  const spare = spares.find((row) => String(row['备件编号'] ?? '') === spareNo)
  if (!spare) return null
  const book = Number(spare['账面数量'])
  return Number.isFinite(book) ? book : null
}

// ── 交班待办文案：未扫码库位逐条对应原库位，不合并、不改派 ──
export function handoverTodoText(sheet: CountSheet | null): string {
  if (!sheet) return ''
  return summarizeSheet(sheet).todoSlots
    .map((slot) => `${slot.location}（${slot.rack}/${slot.bin}）未扫码待盘`)
    .join('；')
}
