import type { EntryRow } from './types'

// 班次盘点差异单的领域模型：
// 一张单据对应一次整组扫码盘点，单据内的每条记录始终绑定原库位 id。

export type CountSheetStatus = '草稿' | '扫码中' | '待签收' | '已签收' | '已撤回'
export type CountScanState = '未扫码' | '已扫码' | '已签收'

export interface CountSlot {
  id: string
  /** 手持端显示的方向库位，例如东架 */
  location: string
  /** 货架编号，例如 B架 */
  rack: string
  /** 架内库位编号，例如 S8 */
  bin: string
  spare: string
  bookQty: number
  actualQty: number | null
  scanState: CountScanState
  receiptNo: string
  scannedAt: string
}

export interface CountTransfer {
  id: string
  spare: string
  fromRack: string
  toRack: string
  qty: number
  /** 已扫到的出架签编号；空串表示连出架签也没有 */
  outboundSignNo: string
  /** C架回签编号；空串表示尚未看到回签 */
  returnSignNo: string
  voucherNo: string
  /** 凭据来自哪台设备，迟到凭据示例为「另一台手持」 */
  sourceDevice: string
  /** 签收差异单之后，迟到的移库凭据是否已恢复入账 */
  posted: boolean
  restoredAt: string
}

export interface SignedSnapshot {
  signedAt: string
  signedBy: string
  actualBySlot: Record<string, number | null>
  bookTotal: number
  actualTotal: number
  rawDiff: number
  explained: number
  inTransit: number
  pendingVerify: number
  shortage: number
  todoLocations: string[]
  transfer: CountTransfer | null
}

export interface CountSheet {
  sheetNo: string
  shift: string
  handoverFrom: string
  handoverTo: string
  status: CountSheetStatus
  selected: string[]
  slots: CountSlot[]
  transfers: CountTransfer[]
  /** 已采用过的实盘回执，用来保证重复提交不重复扣减 */
  receiptHistory: string[]
  signedSnapshot: SignedSnapshot | null
  createdAt: string
  updatedAt: string
  notes: string
}

export interface CountLocationDef {
  id: string
  location: string
  rack: string
  bin: string
  bookQty: number
}

export const COUNT_SPARE = '齿轮箱垫片'

export const COUNT_LOCATIONS: CountLocationDef[] = [
  { id: 'east', location: '东架', rack: 'B架', bin: 'S8', bookQty: 5 },
  { id: 'middle', location: '中架', rack: 'A架', bin: 'A12', bookQty: 4 },
  { id: 'west', location: '西架', rack: 'C架', bin: 'C1', bookQty: 2 },
]

export const COUNT_SHEET_FIELDS = [
  '差异单编号',
  '班次',
  '交出人员',
  '接班人员',
  '盘点库位',
  '已盘库位',
  '待办库位',
  '在途数量',
  '待核差额',
  '签收人员',
  '盘点明细',
  '登记编号',
  '负责人',
  '生效版本',
  '附注',
]

function slotFromLocation(def: CountLocationDef, overrides: Partial<CountSlot> = {}): CountSlot {
  return {
    id: def.id,
    location: def.location,
    rack: def.rack,
    bin: def.bin,
    spare: COUNT_SPARE,
    bookQty: def.bookQty,
    actualQty: null,
    scanState: '未扫码',
    receiptNo: '',
    scannedAt: '',
    ...overrides,
  }
}

export function makeDraftCountSheet(now: Date = new Date()): CountSheet {
  const stamp = now.toISOString().slice(0, 19).replace(/[-:T]/g, '')
  return {
    sheetNo: `CST-${stamp}`,
    shift: '本班',
    handoverFrom: '张库管',
    handoverTo: '李库管',
    status: '草稿',
    selected: [],
    slots: COUNT_LOCATIONS.map((def) => slotFromLocation(def)),
    transfers: [makeTransfer('', '')],
    receiptHistory: [],
    signedSnapshot: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    notes: '',
  }
}

export function makeTransfer(outboundSignNo: string, returnSignNo: string): CountTransfer {
  return {
    id: 'gasket-b-c',
    spare: COUNT_SPARE,
    fromRack: 'B架',
    toRack: 'C架',
    qty: 2,
    outboundSignNo,
    returnSignNo,
    voucherNo: 'MOVE-BC-1208-02',
    sourceDevice: '另一台手持',
    posted: false,
    restoredAt: '',
  }
}

/**
 * 规格中的现场示例：东架(B架/S8) 账面5实盘3、中架已盘清、
 * 西架(C架) 尚未扫码；B→C 的出架签已扫到 2 件，C 架回签未到。
 */
export function makeScenarioCountSheet(now: Date = new Date()): CountSheet {
  const draft = makeDraftCountSheet(now)
  const transfer = makeTransfer('OUT-BC-1208-02', '')
  return {
    ...draft,
    sheetNo: 'CST-20261208-01',
    shift: '2026-12-08 夜班',
    status: '扫码中',
    selected: COUNT_LOCATIONS.map((def) => def.id),
    slots: [
      slotFromLocation(COUNT_LOCATIONS[0], {
        actualQty: 3,
        scanState: '已扫码',
        receiptNo: 'RCPT-S8-1208-01',
        scannedAt: '2026-12-08T02:10:00.000Z',
      }),
      slotFromLocation(COUNT_LOCATIONS[1], {
        actualQty: 4,
        scanState: '已扫码',
        receiptNo: 'RCPT-A12-1208-01',
        scannedAt: '2026-12-08T02:14:00.000Z',
      }),
      slotFromLocation(COUNT_LOCATIONS[2]),
    ],
    transfers: [transfer],
    receiptHistory: ['RCPT-S8-1208-01', 'RCPT-A12-1208-01'],
    createdAt: '2026-12-08T02:00:00.000Z',
    updatedAt: '2026-12-08T02:14:00.000Z',
    notes: '齿轮箱垫片由B架移往C架；出架签2件已扫，C架回签未到。',
  }
}

export interface CountSheetViewSummary {
  scannedLocations: string[]
  todoLocations: string[]
  inTransit: number
  pendingVerify: number
}

export function countSheetRow(sheet: CountSheet, id: number, summary: CountSheetViewSummary): EntryRow {
  return {
    id,
    status: sheet.status,
    pending: sheet.status !== '已签收' && sheet.status !== '已撤回',
    abnormal: summary.pendingVerify > 0 || summary.inTransit > 0,
    差异单编号: sheet.sheetNo,
    班次: sheet.shift,
    交出人员: sheet.handoverFrom,
    接班人员: sheet.handoverTo,
    盘点库位: sheet.slots.filter((slot) => sheet.selected.includes(slot.id)).map((slot) => slot.location).join('、'),
    已盘库位: summary.scannedLocations.join('、'),
    待办库位: summary.todoLocations.join('、'),
    在途数量: summary.inTransit,
    待核差额: summary.pendingVerify,
    签收人员: sheet.signedSnapshot?.signedBy ?? '',
    盘点明细: JSON.stringify(sheet),
    登记编号: sheet.sheetNo,
    负责人: sheet.handoverFrom,
    生效版本: 'v1.0',
    附注: sheet.notes,
  }
}

export function parseCountSheet(row: EntryRow): CountSheet | null {
  const raw = String(row['盘点明细'] ?? '')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as CountSheet
    if (!parsed || !Array.isArray(parsed.slots) || !Array.isArray(parsed.transfers)) return null
    return parsed
  } catch {
    return null
  }
}

// ── 汇总与流程计算（纯函数，示例数据和页面都从这里取同一份口径） ──

export interface CountTransferEvidence {
  id: string
  spare: string
  fromRack: string
  toRack: string
  qty: number
  voucherNo: string
  outboundSignNo: string
  returnSignNo: string
  posted: boolean
  sourceDevice: string
  /** 在途 / 已回签 / 已入账 / 缺出架签待核 */
  state: '在途' | '已回签' | '已入账' | '缺出架签待核'
  /** 本笔凭据解释了多少件账实差 */
  explains: number
}

export interface CountSummary {
  selectedSlots: CountSlot[]
  scannedSlots: CountSlot[]
  todoSlots: CountSlot[]
  bookTotal: number
  actualTotal: number
  /** 已盘库位的账实差（账面－实盘），正数表示账面多、实物少 */
  rawDiff: number
  /** 已有凭据解释的差额 */
  explained: number
  /** 尚未回签的出架件数，凭出架签记在途 */
  inTransit: number
  /** 无凭据、只能记为待核的差额；不先认定任何一架盘亏 */
  pendingVerify: number
  /** 有凭据解释后仍缺的部分；在待核状态下保持 0，避免与待核重复 */
  shortage: number
  /** 尚未回签的件数（同一移库只计一次，不与盘亏叠加） */
  unreturned: number
  evidence: CountTransferEvidence[]
}

export function selectedSlotsOf(sheet: CountSheet): CountSlot[] {
  return sheet.slots.filter((slot) => sheet.selected.includes(slot.id))
}

export function summarizeSheet(sheet: CountSheet): CountSummary {
  const selectedSlots = selectedSlotsOf(sheet)
  const scannedSlots = selectedSlots.filter((slot) => slot.actualQty !== null)
  const todoSlots = selectedSlots.filter((slot) => slot.actualQty === null)

  const bookTotal = scannedSlots.reduce((sum, slot) => sum + slot.bookQty, 0)
  const actualTotal = scannedSlots.reduce((sum, slot) => sum + Number(slot.actualQty), 0)
  const rawDiff = bookTotal - actualTotal
  const need = Math.max(0, rawDiff)

  const evidence: CountTransferEvidence[] = []
  let remaining = need
  let inTransit = 0
  let unreturned = 0

  for (const transfer of sheet.transfers) {
    if (transfer.qty <= 0) continue
    const hasOutboundSign = transfer.outboundSignNo.trim() !== ''
    const hasReturnSign = transfer.returnSignNo.trim() !== ''
    let state: CountTransferEvidence['state']
    if (transfer.posted) {
      state = '已入账'
    } else if (hasOutboundSign && !hasReturnSign) {
      state = '在途'
    } else if (hasOutboundSign && hasReturnSign) {
      state = '已回签'
    } else {
      state = '缺出架签待核'
    }

    // 只有「已入账」或「扫到出架签」才具备解释差额的凭据；连出架签也没有时只能待核。
    const eligible = transfer.posted || hasOutboundSign ? transfer.qty : 0
    const explains = Math.min(remaining, eligible)
    remaining -= explains

    if (state === '在途') inTransit += explains
    // 同一笔移库只记一次未归还：并入在途后不再单独累计，避免与盘亏重复。
    if (hasOutboundSign && !hasReturnSign && !transfer.posted) unreturned += explains

    evidence.push({
      id: transfer.id,
      spare: transfer.spare,
      fromRack: transfer.fromRack,
      toRack: transfer.toRack,
      qty: transfer.qty,
      voucherNo: transfer.voucherNo,
      outboundSignNo: transfer.outboundSignNo,
      returnSignNo: transfer.returnSignNo,
      posted: transfer.posted,
      sourceDevice: transfer.sourceDevice,
      state,
      explains,
    })
  }

  return {
    selectedSlots,
    scannedSlots,
    todoSlots,
    bookTotal,
    actualTotal,
    rawDiff,
    explained: need - remaining,
    inTransit,
    pendingVerify: remaining,
    shortage: 0,
    unreturned,
    evidence,
  }
}

export interface ScanSubmission {
  slotId: string
  actualQty: number | null
  receiptNo: string
}

export interface ScanApplyOutcome {
  slotId: string
  location: string
  receiptNo: string
  result: '已采用' | '重复回执已忽略' | '未扫码' | '无效回执'
}

export interface ScanApplyResult {
  sheet: CountSheet
  outcomes: ScanApplyOutcome[]
  applied: number
  skipped: number
  invalid: number
}

/**
 * 一次提交整组扫码结果。重复提交同一张实盘回执时按回执号去重，
 * 不再改动实盘数、也不再次抵扣差额；只续盘仍未扫码的库位。
 */
export function applyScanBatch(
  sheet: CountSheet,
  submissions: ScanSubmission[],
  now: Date = new Date(),
): ScanApplyResult {
  const outcomes: ScanApplyOutcome[] = []
  const slots = sheet.slots.map((slot) => ({ ...slot }))
  const selected = sheet.selected
  const history = [...sheet.receiptHistory]
  let applied = 0
  let skipped = 0
  let invalid = 0

  for (const submission of submissions) {
    const index = slots.findIndex((slot) => slot.id === submission.slotId)
    const location = index >= 0 ? slots[index].location : submission.slotId
    if (index < 0 || !selected.includes(submission.slotId)) {
      outcomes.push({ ...submission, location, result: '无效回执' })
      invalid += 1
      continue
    }
    if (submission.actualQty === null && !submission.receiptNo.trim()) {
      outcomes.push({ ...submission, location, result: '未扫码' })
      continue
    }
    if (!submission.receiptNo.trim()) {
      outcomes.push({ ...submission, location, result: '无效回执' })
      invalid += 1
      continue
    }
    if (history.includes(submission.receiptNo.trim())) {
      outcomes.push({ ...submission, location, result: '重复回执已忽略' })
      skipped += 1
      continue
    }
    if (submission.actualQty === null) {
      outcomes.push({ ...submission, location, result: '未扫码' })
      continue
    }

    const receiptNo = submission.receiptNo.trim()
    slots[index] = {
      ...slots[index],
      actualQty: submission.actualQty,
      scanState: '已扫码',
      receiptNo,
      scannedAt: now.toISOString(),
    }
    history.push(receiptNo)
    applied += 1
    outcomes.push({ ...submission, receiptNo, location, result: '已采用' })
  }

  const allScanned = selected.length > 0 && slots
    .filter((slot) => selected.includes(slot.id))
    .every((slot) => slot.actualQty !== null)
  const nextStatus: CountSheetStatus =
    sheet.status === '已签收' || sheet.status === '已撤回'
      ? sheet.status
      : allScanned
        ? '待签收'
        : '扫码中'

  return {
    sheet: {
      ...sheet,
      slots,
      receiptHistory: history,
      status: nextStatus,
      updatedAt: now.toISOString(),
    },
    outcomes,
    applied,
    skipped,
    invalid,
  }
}

export interface SignCountResult {
  ok: boolean
  message: string
  sheet: CountSheet
}

/** 整组签收：已盘库位带实盘与移库凭据签收，未扫码库位写入交班待办。 */
export function signCountSheet(
  sheet: CountSheet,
  signedBy: string,
  now: Date = new Date(),
): SignCountResult {
  if (sheet.status === '已签收') {
    return { ok: false, message: '差异单已签收，不能重复签收', sheet }
  }
  if (sheet.status === '已撤回') {
    return { ok: false, message: '差异单已撤回，不能签收', sheet }
  }
  if (sheet.selected.length === 0) {
    return { ok: false, message: '请先多选盘点库位', sheet }
  }
  const summary = summarizeSheet(sheet)
  if (summary.scannedSlots.length === 0) {
    return { ok: false, message: '整组尚未扫码，没有可签收的实盘记录', sheet }
  }
  if (!signedBy.trim()) {
    return { ok: false, message: '请填写签收人员', sheet }
  }

  const actualBySlot: Record<string, number | null> = {}
  for (const slot of summary.selectedSlots) actualBySlot[slot.id] = slot.actualQty

  const transfer = sheet.transfers[0] ? { ...sheet.transfers[0] } : null
  const slots = sheet.slots.map((slot) => {
    if (!sheet.selected.includes(slot.id)) return { ...slot }
    if (slot.actualQty === null) return { ...slot, scanState: '未扫码' as CountScanState }
    return { ...slot, scanState: '已签收' as CountScanState }
  })

  return {
    ok: true,
    message: summary.todoSlots.length
      ? `差异单已签收：${summary.scannedSlots.length} 处已盘，${summary.todoSlots.map((slot) => slot.location).join('、')}写入交班待办`
      : '差异单已签收：所选库位均已盘清',
    sheet: {
      ...sheet,
      slots,
      status: '已签收',
      updatedAt: now.toISOString(),
      signedSnapshot: {
        signedAt: now.toISOString(),
        signedBy: signedBy.trim(),
        actualBySlot,
        bookTotal: summary.bookTotal,
        actualTotal: summary.actualTotal,
        rawDiff: summary.rawDiff,
        explained: summary.explained,
        inTransit: summary.inTransit,
        pendingVerify: summary.pendingVerify,
        shortage: summary.shortage,
        todoLocations: summary.todoSlots.map((slot) => slot.location),
        transfer,
      },
    },
  }
}

export interface RestoreTransferResult {
  ok: boolean
  message: string
  sheet: CountSheet
}

/** 交班人签收后，才允许恢复另一部手机迟到的移库记录。 */
export function restoreLateTransfer(
  sheet: CountSheet,
  transferId: string,
  now: Date = new Date(),
): RestoreTransferResult {
  if (sheet.status !== '已签收' || !sheet.signedSnapshot) {
    return { ok: false, message: '差异单签收后才恢复另一部手机的移库记录', sheet }
  }
  const index = sheet.transfers.findIndex((transfer) => transfer.id === transferId)
  if (index < 0) return { ok: false, message: '没有找到这笔移库凭据', sheet }
  if (sheet.transfers[index].posted) {
    return { ok: false, message: '这笔移库记录已经恢复入账，不能重复恢复', sheet }
  }

  const transfers = sheet.transfers.map((transfer, i) =>
    i === index ? { ...transfer, posted: true, restoredAt: now.toISOString() } : transfer,
  )
  const next: CountSheet = {
    ...sheet,
    transfers,
    updatedAt: now.toISOString(),
  }
  const summary = summarizeSheet(next)
  const snapshot = sheet.signedSnapshot
  return {
    ok: true,
    message: `移库凭据已恢复：签收时所见差额${snapshot.rawDiff}件，其中在途${snapshot.inTransit}件；按原单当前复算已解释${summary.explained}件、待核${summary.pendingVerify}件`,
    sheet: next,
  }
}
