import type { GoMeters, Meter, MeterKey, UsageSnapshot } from "./types.ts"
import { METER_KEYS } from "./types.ts"

export const PUBLIC_USAGE_URL = "https://opencode.ai/inference/go/v1/usage"

export const METER_LABEL: Record<MeterKey, string> = { rolling: "Cửa sổ 5 giờ", weekly: "Tuần", monthly: "Tháng" }
/** Độ dài danh nghĩa của mỗi cửa sổ (ms): dùng để suy ra mốc bắt đầu từ mốc reset. */
export const METER_WINDOW_MS: Record<MeterKey, number> = {
  rolling: 5 * 3_600_000,
  weekly: 7 * 86_400_000,
  monthly: 30 * 86_400_000,
}

/** Phần của `UsageLimits.Info` mà OpenCode server trả về (client.experimental.usage.limits().data). */
export interface LimitsInfoLike {
  workspace: { id: string; name?: string; usageURL: string }
  go?: { rolling: Meter; weekly: Meter; monthly: Meter }
}

const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback)

function cleanMeter(m: Meter): Meter {
  return { percent: Math.max(0, num(m.percent)), limited: m.limited === true, resetsAt: num(m.resetsAt) }
}

/** Chuẩn hoá phản hồi của OpenCode server. `data === null` nghĩa là chưa đăng nhập OpenCode Console. */
export function fromOpenCodeLimits(data: LimitsInfoLike | null | undefined, now: number): UsageSnapshot | null {
  if (!data) return null
  const go: GoMeters | undefined = data.go
    ? { rolling: cleanMeter(data.go.rolling), weekly: cleanMeter(data.go.weekly), monthly: cleanMeter(data.go.monthly) }
    : undefined
  return { source: "opencode", workspace: data.workspace, go, fetchedAt: now }
}

/**
 * Chuẩn hoá phản hồi của API chính thức `GET /inference/go/v1/usage`:
 * `{ usage: { rolling|weekly|monthly: { status, percent, resetsAt: ISO } } }`.
 */
export function fromPublicUsage(body: unknown, now: number): UsageSnapshot {
  const usage = (body as { usage?: Record<string, { status?: string; percent?: number; resetsAt?: string }> } | null)?.usage
  if (!usage || typeof usage !== "object") throw new Error("Phản hồi /usage không có trường `usage`")
  const go = {} as GoMeters
  for (const key of METER_KEYS) {
    const m = usage[key]
    if (!m) throw new Error(`Phản hồi /usage thiếu thước đo "${key}"`)
    const t = m.resetsAt ? Date.parse(m.resetsAt) : 0
    go[key] = { percent: Math.max(0, num(m.percent)), limited: m.status === "rate-limited", resetsAt: Number.isFinite(t) ? t : 0 }
  }
  return { source: "api-key", go, fetchedAt: now }
}

/** Gọi API chính thức bằng khóa cá nhân của gói Go (Authorization: Bearer). */
export async function fetchPublicUsage(apiKey: string, signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<UsageSnapshot> {
  const res = await fetchImpl(PUBLIC_USAGE_URL, { headers: { authorization: `Bearer ${apiKey}` }, signal })
  if (res.status === 401 || res.status === 403) throw new Error("Khóa API bị từ chối (401/403). Kiểm tra lại khóa cá nhân của gói Go.")
  if (!res.ok) throw new Error(`/usage trả về HTTP ${res.status}`)
  return fromPublicUsage(await res.json(), Date.now())
}

/** Mốc bắt đầu của cửa sổ hiện tại, suy từ mốc reset. Cửa sổ 5 giờ chỉ bắt đầu khi bạn dùng lần đầu. */
export function windowStart(key: MeterKey, meter: Meter): number {
  return meter.resetsAt - METER_WINDOW_MS[key]
}

/** Tỷ lệ thời gian đã trôi qua trong cửa sổ, 0–1 (giới hạn trong khoảng). */
export function elapsedFraction(key: MeterKey, meter: Meter, now: number): number {
  if (meter.resetsAt <= now) return 1
  const start = windowStart(key, meter)
  return Math.min(1, Math.max(0, (now - start) / METER_WINDOW_MS[key]))
}
