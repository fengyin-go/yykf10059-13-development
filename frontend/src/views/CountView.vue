<template>
  <section class="page count-page">
    <header class="page-head">
      <div>
        <h2>班次盘点差异单</h2>
        <p class="page-desc">
          多选库位整组扫码，已盘库位随访量与移库凭据签收，未扫码库位写入交班待办；签收后仍可按原单复算差额。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn" data-testid="count-create" type="button" @click="createNew">新建差异单</button>
      </div>
    </header>

    <div v-if="sheets.length > 1" class="sheet-tabs">
      <button
        v-for="item in sheets"
        :key="item.id"
        class="btn"
        :class="{ primary: item.id === active?.id }"
        type="button"
        :data-testid="`count-open-${item.id}`"
        @click="openSheet(item.id)"
      >
        {{ item.sheet.sheetNo }}
      </button>
    </div>

    <p v-if="message" class="notice" data-testid="count-message">{{ message }}</p>
    <p v-if="errorMessage" class="error-text" data-testid="count-error">{{ errorMessage }}</p>

    <template v-if="active">
      <article class="sheet-meta">
        <div>
          <span class="meta-label">差异单</span>
          <strong data-testid="count-sheet-no">{{ active.sheet.sheetNo }}</strong>
        </div>
        <div>
          <span class="meta-label">班次</span>
          <strong>{{ active.sheet.shift }}</strong>
        </div>
        <div>
          <span class="meta-label">交出 / 接班</span>
          <strong>{{ active.sheet.handoverFrom }} → {{ active.sheet.handoverTo }}</strong>
        </div>
        <div>
          <span class="meta-label">单据状态</span>
          <strong data-testid="count-sheet-status">{{ active.sheet.status }}</strong>
        </div>
      </article>

      <!-- 1. 多选库位 -->
      <h3>选择盘点库位</h3>
      <div class="location-grid">
        <label
          v-for="slot in active.sheet.slots"
          :key="slot.id"
          class="location-card"
          :class="{ selected: active.sheet.selected.includes(slot.id), scanned: slot.actualQty !== null }"
        >
          <input
            type="checkbox"
            :data-testid="`count-select-${slot.id}`"
            :checked="active.sheet.selected.includes(slot.id)"
            :disabled="locked"
            @change="toggle(slot.id)"
          />
          <span class="location-name">{{ slot.location }}</span>
          <span class="location-bin">{{ slot.rack }} / {{ slot.bin }}</span>
          <span class="location-book">账面 {{ slot.bookQty }} 件</span>
          <span class="location-state" :data-testid="`count-state-${slot.id}`">
            {{ slot.actualQty === null ? '未扫码' : `已扫码 · 实盘 ${slot.actualQty}` }}
          </span>
        </label>
      </div>

      <!-- 2. 整组扫码 -->
      <h3>整组扫码（一次提交）</h3>
      <p class="hint">
        已交库位保留原实盘回执，本批只续盘尚未扫码的库位；重复提交同一张实盘回执会被忽略，差额不会再次抵扣。
      </p>
      <div class="table-scroll"><table class="data-table">
        <thead>
          <tr>
            <th>库位</th>
            <th>账面</th>
            <th>实盘数量</th>
            <th>实盘回执号</th>
            <th>当前实盘</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="slot in selectedSlots" :key="slot.id" :data-testid="`count-scan-row-${slot.id}`">
            <td>{{ slot.location }}（{{ slot.rack }}/{{ slot.bin }}）</td>
            <td>{{ slot.bookQty }}</td>
            <td>
              <input
                v-model="scanForm[slot.id].qty"
                type="number"
                min="0"
                :data-testid="`count-scan-${slot.id}-qty`"
                :disabled="locked"
              />
            </td>
            <td>
              <input
                v-model="scanForm[slot.id].receipt"
                :data-testid="`count-scan-${slot.id}-receipt`"
                :disabled="locked"
                placeholder="例如 RCPT-S8-1208-01"
              />
            </td>
            <td data-testid="`count-actual-${slot.id}`">
              {{ slot.actualQty === null ? '—' : `${slot.actualQty} 件` }}
              <small v-if="slot.receiptNo">（{{ slot.receiptNo }}）</small>
            </td>
          </tr>
          <tr v-if="!selectedSlots.length">
            <td colspan="5" class="empty-state">请先在左侧多选库位</td>
          </tr>
        </tbody>
      </table></div>

      <div class="inline-actions">
        <button
          class="btn primary"
          data-testid="count-submit-batch"
          type="button"
          :disabled="locked || !selectedSlots.length"
          @click="submitBatch"
        >
          一次提交整组盘点
        </button>
        <span v-if="batchOutcomes.length" data-testid="count-batch-outcome" class="batch-outcome">
          {{ batchOutcomes.map((item) => `${item.location}:${item.result}`).join('；') }}
        </span>
      </div>

      <!-- 3. 差额与凭据 -->
      <h3>账实差与移库凭据</h3>
      <div class="stat-row">
        <article class="stat-card">
          <span class="stat-label">已盘账面</span>
          <strong class="stat-value" data-testid="count-book-total">{{ summary.bookTotal }}</strong>
        </article>
        <article class="stat-card">
          <span class="stat-label">已盘实盘</span>
          <strong class="stat-value" data-testid="count-actual-total">{{ summary.actualTotal }}</strong>
        </article>
        <article class="stat-card">
          <span class="stat-label">账实差（未解释前）</span>
          <strong class="stat-value" data-testid="count-raw-diff">{{ summary.rawDiff }}</strong>
        </article>
        <article class="stat-card">
          <span class="stat-label">已获凭据解释</span>
          <strong class="stat-value" data-testid="count-explained">{{ summary.explained }}</strong>
        </article>
        <article class="stat-card">
          <span class="stat-label">在途（凭出架签）</span>
          <strong class="stat-value" data-testid="count-in-transit">{{ summary.inTransit }}</strong>
        </article>
        <article class="stat-card">
          <span class="stat-label">待核差额</span>
          <strong class="stat-value" data-testid="count-pending-verify">{{ summary.pendingVerify }}</strong>
        </article>
      </div>
      <p class="hint" data-testid="count-diff-note">
        账面 {{ summary.bookTotal }} 件、实盘 {{ summary.actualTotal }} 件：原实盘数保留为 {{ summary.actualTotal }}，
        {{ summary.rawDiff }} 件差异中 {{ summary.explained }} 件已有移库凭据解释，
        {{ summary.inTransit }} 件凭出架签记在途，{{ summary.pendingVerify }} 件待核。
        同一笔移库只计在途或只计已解释一次，不重复记为盘亏。
      </p>

      <div class="table-scroll"><table class="data-table">
        <thead>
          <tr>
            <th>移库凭据</th>
            <th>备件</th>
            <th>方向</th>
            <th>数量</th>
            <th>出架签</th>
            <th>回签</th>
            <th>来源</th>
            <th>当前认定</th>
            <th>已解释差额</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, index) in summary.evidence" :key="line.id" :data-testid="`count-evidence-${index}`">
            <td>{{ line.voucherNo }}</td>
            <td>{{ line.spare }}</td>
            <td>{{ line.fromRack }} → {{ line.toRack }}</td>
            <td>{{ line.qty }}</td>
            <td>
              <input
                v-model="transferForm[line.id].outbound"
                :data-testid="`count-outbound-${index}`"
                :disabled="locked"
                placeholder="扫到出架签才可记在途"
              />
            </td>
            <td>
              <input
                v-model="transferForm[line.id].return"
                :data-testid="`count-return-${index}`"
                :disabled="locked"
                placeholder="C架回签"
              />
            </td>
            <td>{{ line.sourceDevice }}</td>
            <td data-testid="`count-transfer-state-${index}`">{{ line.state }}</td>
            <td data-testid="`count-transfer-explains-${index}`">{{ line.explains }}</td>
          </tr>
        </tbody>
      </table></div>
      <div class="inline-actions">
        <button class="btn" data-testid="count-save-signs" type="button" :disabled="locked" @click="saveTransferSigns">
          保存移库签号
        </button>
        <button class="btn" data-testid="count-add-transfer" type="button" :disabled="locked" @click="addTransferLine">
          追加移库凭据
        </button>
        <span class="hint">连出架签也没有时，当前认定保持「缺出架签待核」，不先认定任何一架盘亏。</span>
      </div>

      <!-- 4. 签收 -->
      <h3>整组签收</h3>
      <div class="sign-row">
        <label class="filter-item">
          <span>签收人员</span>
          <input v-model="signedBy" data-testid="count-signer" :disabled="locked" placeholder="接班库管姓名" />
        </label>
        <button
          class="btn primary"
          data-testid="count-sign"
          type="button"
          :disabled="locked"
          @click="sign"
        >
          签收差异单
        </button>
      </div>

      <p class="todo-box" data-testid="count-todo">
        <strong>交班待办：</strong>
        <span v-if="summary.todoSlots.length" data-testid="count-todo-text">{{ todoText }}</span>
        <span v-else>所选库位均已盘清，无未扫码待办。</span>
        <button
          v-if="active.sheet.signedSnapshot && summary.todoSlots.length && !handoverWritten"
          class="btn"
          data-testid="count-write-handover"
          type="button"
          @click="writeHandoverTodo"
        >
          写入班次交接待办
        </button>
      </p>

      <div v-if="active.sheet.signedSnapshot" class="snapshot-box">
        <h3>签收快照与原单复算</h3>
        <p data-testid="count-snapshot-diff">
          签收时所见：账面 {{ active.sheet.signedSnapshot.bookTotal }} 件、实盘 {{ active.sheet.signedSnapshot.actualTotal }} 件、账实差
          {{ active.sheet.signedSnapshot.rawDiff }} 件；在途 {{ active.sheet.signedSnapshot.inTransit }} 件，待核
          {{ active.sheet.signedSnapshot.pendingVerify }} 件，签收人 {{ active.sheet.signedSnapshot.signedBy }}。
        </p>
        <p data-testid="count-current-recompute">
          按原单当前复算：已解释 {{ summary.explained }} 件、在途 {{ summary.inTransit }} 件、待核 {{ summary.pendingVerify }} 件。
        </p>
        <div class="inline-actions">
          <button
            class="btn"
            data-testid="count-restore-transfer"
            type="button"
            :disabled="active.sheet.signedSnapshot.transfer?.posted ?? true"
            @click="restoreTransferRecord"
          >
            恢复另一部手机迟到的移库记录
          </button>
          <span class="hint" data-testid="count-followup">
            本班仍需追：{{ summary.todoSlots.length ? todoText : '无未扫码库位' }}
          </span>
        </div>
      </div>
    </template>

    <footer class="page-foot">
      <span>共 {{ sheets.length }} 张盘点差异单</span>
      <span>未扫码库位逐条对应原库位，不合并、不改派</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'

import { createEntry } from '@/api/local-service'
import { handoverTodoText } from '@/domain/count'
import { listRows } from '@/data/local-store'
import {
  addTransfer,
  attachTransferSign,
  createCountSheet,
  loadCountSheets,
  restoreTransfer,
  signSheet,
  submitScanBatch,
  toggleLocation,
  type LoadedCountSheet,
} from '@/api/count-service'
import type { ScanApplyOutcome, ScanSubmission } from '@/data/countsheet-model'

const sheets = ref<LoadedCountSheet[]>([])
const active = ref<LoadedCountSheet | null>(null)
const message = ref('')
const errorMessage = ref('')
const signedBy = ref('')
const scanForm = reactive<Record<string, { qty: string; receipt: string }>>({})
const transferForm = reactive<Record<string, { outbound: string; return: string }>>({})
const batchOutcomes = ref<ScanApplyOutcome[]>([])
const handoverWritten = ref(false)

const locked = computed(() => !active.value || active.value.sheet.status === '已签收' || active.value.sheet.status === '已撤回')
const selectedSlots = computed(() => active.value?.summary.selectedSlots ?? [])
const summary = computed(() => active.value?.summary ?? {
  selectedSlots: [],
  scannedSlots: [],
  todoSlots: [],
  bookTotal: 0,
  actualTotal: 0,
  rawDiff: 0,
  explained: 0,
  inTransit: 0,
  pendingVerify: 0,
  shortage: 0,
  unreturned: 0,
  evidence: [],
})
const todoText = computed(() => handoverTodoText(active.value?.sheet ?? null))

function syncForms(item: LoadedCountSheet | null) {
  if (!item) return
  for (const slot of item.sheet.slots) {
    scanForm[slot.id] = {
      qty: slot.actualQty === null ? '' : String(slot.actualQty),
      receipt: slot.receiptNo,
    }
  }
  for (const transfer of item.sheet.transfers) {
    transferForm[transfer.id] = {
      outbound: transfer.outboundSignNo,
      return: transfer.returnSignNo,
    }
  }
  signedBy.value = item.sheet.signedSnapshot?.signedBy ?? item.sheet.handoverTo
}

function applyLoaded(item: LoadedCountSheet) {
  active.value = item
  syncForms(item)
  const index = sheets.value.findIndex((entry) => entry.id === item.id)
  sheets.value = index >= 0
    ? sheets.value.map((entry, i) => (i === index ? item : entry))
    : [...sheets.value, item]
}

async function reload() {
  sheets.value = await loadCountSheets()
  if (!active.value && sheets.value.length) {
    active.value = sheets.value[0]
    syncForms(active.value)
  }
}

async function openSheet(id: number) {
  const item = sheets.value.find((entry) => entry.id === id)
  if (!item) return
  batchOutcomes.value = []
  message.value = ''
  active.value = item
  syncForms(item)
}

async function createNew() {
  const item = await createCountSheet()
  message.value = `已新建 ${item.sheet.sheetNo}，请多选库位后扫码`
  applyLoaded(item)
}

async function toggle(locationId: string) {
  if (!active.value || locked.value) return
  const loaded = await toggleLocation(active.value.sheet, active.value.id, locationId)
  applyLoaded(loaded)
}

async function submitBatch() {
  if (!active.value || locked.value) return
  errorMessage.value = ''
  message.value = ''
  const submissions: ScanSubmission[] = selectedSlots.value.map((slot) => {
    const form = scanForm[slot.id] ?? { qty: '', receipt: '' }
    const raw = form.qty.trim()
    return {
      slotId: slot.id,
      actualQty: raw === '' ? null : Number(raw),
      receiptNo: form.receipt.trim(),
    }
  })
  const { loaded, result } = await submitScanBatch(active.value.sheet, active.value.id, submissions)
  applyLoaded(loaded)
  batchOutcomes.value = result.outcomes
  message.value = `整组提交：采用 ${result.applied} 项、重复回执忽略 ${result.skipped} 项、无效 ${result.invalid} 项`
}

async function saveTransferSigns() {
  if (!active.value || locked.value) return
  let loaded = active.value
  for (const transfer of active.value.sheet.transfers) {
    const form = transferForm[transfer.id]
    if (!form) continue
    loaded = await attachTransferSign(loaded.sheet, loaded.id, transfer.id, {
      outboundSignNo: form.outbound.trim(),
      returnSignNo: form.return.trim(),
    })
  }
  applyLoaded(loaded)
  message.value = '移库签号已保存，差额按当前凭据重新认定'
}

async function addTransferLine() {
  if (!active.value || locked.value) return
  const loaded = await addTransfer(active.value.sheet, active.value.id)
  applyLoaded(loaded)
  message.value = '已追加一条移库凭据，填入签号后保存'
}

async function sign() {
  if (!active.value) return
  errorMessage.value = ''
  const result = await signSheet(active.value.sheet, active.value.id, signedBy.value)
  applyLoaded(result.loaded)
  if (!result.ok) {
    errorMessage.value = result.message
    return
  }
  message.value = result.message
  handoverWritten.value = false
  // 签收即移交：未扫码库位自动写入下一班交接待办，按钮保留作补写入口。
  if (summary.value.todoSlots.length) await writeHandoverTodo()
}

async function restoreTransferRecord() {
  if (!active.value || !active.value.sheet.signedSnapshot?.transfer) return
  const result = await restoreTransfer(active.value.sheet, active.value.id, active.value.sheet.signedSnapshot.transfer.id)
  if (!result.ok) {
    errorMessage.value = result.message
    return
  }
  applyLoaded(result.loaded)
  message.value = result.message
}

async function writeHandoverTodo(): Promise<boolean> {
  if (!active.value || !active.value.sheet.signedSnapshot || !summary.value.todoSlots.length) return false
  if (handoverWritten.value) return true
  const registerNo = `HAND-${active.value.sheet.sheetNo}`
  const existing = (await listRows('handover')).some((row) => String(row['登记编号'] ?? '') === registerNo)
  if (existing) {
    handoverWritten.value = true
    return true
  }
  const result = await createEntry('handover', {
    交出人员: active.value.sheet.handoverFrom,
    接班人员: active.value.sheet.handoverTo,
    未完成项: todoText.value,
    交接地点: active.value.sheet.shift,
    登记编号: registerNo,
    负责人: active.value.sheet.handoverFrom,
    生效版本: 'v1.0',
    附注: '来自盘点差异单交班待办',
  })
  if (!result.ok) {
    errorMessage.value = result.message
    return false
  }
  handoverWritten.value = true
  message.value = '未扫码库位已写入班次交接待办'
  return true
}

watch(active, (item) => syncForms(item))

onMounted(reload)
</script>

<style scoped>
.count-page { padding: 4px 0; }
.page-actions { display: flex; gap: 10px; flex-wrap: wrap; }
.sheet-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.sheet-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 10px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px 16px;
}
.meta-label { display: block; font-size: 12px; color: var(--muted); }
.location-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
.location-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 12px;
}
.location-card.selected { border-color: #708c70; box-shadow: 0 0 0 2px rgb(112 140 112 / 18%); }
.location-card.scanned { background: #f3f8ef; }
.location-name { font-weight: 700; }
.location-bin, .location-book, .location-state { font-size: 12px; color: var(--muted); }
.inline-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin: 10px 0; }
.batch-outcome { font-size: 12px; color: var(--muted); }
.notice { background: #f0f7ef; border: 1px solid #cfe3c8; border-radius: 8px; padding: 8px 12px; font-size: 13px; }
.sign-row { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
.todo-box { background: #fff8e8; border: 1px solid #f0d9a8; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
.snapshot-box { margin-top: 18px; padding: 12px 16px; background: #fff; border: 1px solid var(--border); border-radius: 10px; }
.hint { font-size: 12px; color: var(--muted); }
</style>
