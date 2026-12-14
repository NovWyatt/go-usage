import { createSignal } from "solid-js"
import type { SetupContext } from "@opencode/plugin/gui"
import { formatCountdown, formatPercent } from "../core/format.ts"
import { fetchGoModels, sortByRelease } from "../core/models.ts"
import { reconcile, type SeenState } from "../core/seen.ts"
import { severity, type Severity } from "../core/severity.ts"
import type { GoModel, Meter, MeterKey, Plan, UsageSnapshot } from "../core/types.ts"
import { METER_KEYS, PLANS } from "../core/types.ts"
import { fromOpenCodeLimits, METER_LABEL } from "../core/usage.ts"
import type { definition } from "./definition.ts"

export type Ctx = SetupContext<typeof definition>

const USAGE_EVERY_MS = 2 * 60_000
const MODELS_EVERY_MS = 30 * 60_000
const TICK_MS = 30_000

const RANK: Record<Severity, number> = { ok: 0, warn: 1, critical: 2 }
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

export function asPlan(value: string): Plan {
  return (PLANS as readonly string[]).includes(value) ? (value as Plan) : "go"
}

/**
 * Trạng thái phản ứng (signals) dùng chung cho panel, chip thanh tiêu đề và vòng thăm dò nền.
 * Tạo một lần trong `setup`; chỉ dùng `createSignal` nên không cần reactive root.
 */
export function createGoState(ctx: Ctx, openPanel: () => void) {
  /** undefined = chưa tải xong lần đầu · null = OpenCode chưa đăng nhập Console · còn lại = dữ liệu. */
  const [usage, setUsage] = createSignal<UsageSnapshot | null | undefined>(undefined)
  const [usageError, setUsageError] = createSignal<string | undefined>()
  const [models, setModels] = createSignal<readonly GoModel[]>([])
  const [newIds, setNewIds] = createSignal<ReadonlySet<string>>(new Set())
  const [modelsError, setModelsError] = createSignal<string | undefined>()
  const [loading, setLoading] = createSignal(false)
  const [now, setNow] = createSignal(Date.now())

  /** Bật toast khi một thước đo vượt lên mức cảnh báo cao hơn trong cùng một cửa sổ, mỗi mức đúng một lần. */
  function notifyMeters(snap: UsageSnapshot): void {
    const go = snap.go
    if (!go) return
    const t = Date.now()
    const marks: Record<string, number> = { ...ctx.stores.alerts.value.marks }
    const live = new Set<string>()
    let changed = false
    for (const key of METER_KEYS) {
      const meter: Meter = go[key]
      const id = `${key}:${meter.resetsAt}`
      live.add(id)
      const rank = RANK[severity(key, meter, t)]
      if (rank > (marks[id] ?? 0)) {
        marks[id] = rank
        changed = true
        ctx.toast.show({
          title: `Gói Go · ${METER_LABEL[key]}: đã dùng ${formatPercent(meter.percent)}`,
          description: meter.limited ? `Đã chạm hạn mức. Reset sau ${formatCountdown(meter.resetsAt, t)}.` : `Reset sau ${formatCountdown(meter.resetsAt, t)}.`,
          variant: rank === RANK.critical ? "error" : "default",
          duration: 8_000,
          actions: [{ label: "Xem chi tiết", run: openPanel }],
        })
      }
    }
    // Dọn dấu của các cửa sổ đã qua để store không phình ra mãi.
    for (const id of Object.keys(marks)) {
      if (live.has(id)) continue
      delete marks[id]
      changed = true
    }
    if (changed) ctx.stores.alerts.set({ marks })
  }

  async function refreshUsage(): Promise<void> {
    try {
      // Đọc ctx.client tại chỗ gọi: nó đổi sau khi server của app khởi động lại.
      const res = await ctx.client.experimental.usage.limits()
      const snap = fromOpenCodeLimits(res.data, Date.now())
      setUsage(snap)
      setUsageError(undefined)
      if (snap) notifyMeters(snap)
    } catch (e) {
      setUsageError(message(e))
    }
  }

  async function refreshModels(): Promise<void> {
    try {
      const list = sortByRelease(await fetchGoModels(AbortSignal.timeout(20_000)))
      const stored = ctx.stores.seen.value
      const prev: SeenState | undefined = stored.baselineAt > 0 ? { baselineAt: stored.baselineAt, updatedAt: stored.updatedAt, firstSeen: { ...stored.firstSeen } } : undefined
      const r = reconcile(prev, list, Date.now())
      ctx.stores.seen.set(r.state)
      setModels(list)
      setNewIds(new Set(list.filter((m) => r.isNew(m)).map((m) => m.id)))
      setModelsError(undefined)
      if (r.added.length) {
        ctx.toast.show({
          title: r.added.length === 1 ? "Gói Go có model mới" : `Gói Go có ${r.added.length} model mới`,
          description: r.added.map((m) => m.name).join(", "),
          duration: 12_000,
          actions: [{ label: "Xem", run: openPanel }],
        })
      }
    } catch (e) {
      setModelsError(message(e))
    }
  }

  async function refresh(): Promise<void> {
    setLoading(true)
    try {
      await Promise.all([refreshUsage(), refreshModels()])
    } finally {
      setNow(Date.now())
      setLoading(false)
    }
  }

  let timers: ReturnType<typeof setInterval>[] = []
  return {
    usage,
    usageError,
    models,
    newIds,
    modelsError,
    loading,
    now,
    refresh,
    /** Bắt đầu tải lần đầu và thăm dò nền. Trả hàm dừng. */
    start(): () => void {
      void refresh()
      timers = [
        setInterval(() => setNow(Date.now()), TICK_MS),
        setInterval(() => void refreshUsage(), USAGE_EVERY_MS),
        setInterval(() => void refreshModels(), MODELS_EVERY_MS),
      ]
      return () => {
        timers.forEach(clearInterval)
        timers = []
      }
    },
  }
}

export type GoState = ReturnType<typeof createGoState>

/** Mức cảnh báo nặng nhất trong ba thước đo, để tô màu chip trên thanh tiêu đề. */
export function worstSeverity(snap: UsageSnapshot | null | undefined, t: number): Severity {
  if (!snap?.go) return "ok"
  let worst: Severity = "ok"
  for (const key of METER_KEYS as readonly MeterKey[]) {
    const s = severity(key, snap.go[key], t)
    if (RANK[s] > RANK[worst]) worst = s
  }
  return worst
}
