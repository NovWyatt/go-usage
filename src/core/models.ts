import type { GoModel, ModelKind, Plan } from "./types.ts"
import { PLANS } from "./types.ts"

/** Danh mục model của gói Go. Công khai, không cần khóa, cho phép CORS (*). */
export const GO_MODELS_URL = "https://opencode.ai/inference/go/v1/models"

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {})
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined)

function kindOf(t: unknown): ModelKind {
  return t === "chat" || t === "decision" || t === "embedding" || t === "image" ? t : "other"
}

/**
 * `cost.multipliers[0]` có dạng
 * `{ when: { utc_days: { in: ["mon",…] }, any: [ { all: [ {utc_hours:{gte:"01:00"}}, {utc_hours:{lt:"04:00"}} ] }, … ] }, factor: 2 }`
 */
function parsePeak(raw: unknown): Pick<GoModel, "peakFactor" | "peak"> {
  const first = obj(Array.isArray(raw) ? raw[0] : undefined)
  const factor = num(first.factor)
  if (factor === undefined) return {}
  const when = obj(first.when)
  const days = Array.isArray(obj(when.utc_days).in) ? (obj(when.utc_days).in as unknown[]).filter((d): d is string => typeof d === "string") : []
  const ranges: Array<{ from: string; to: string }> = []
  for (const group of Array.isArray(when.any) ? when.any : []) {
    let from: string | undefined
    let to: string | undefined
    for (const cond of Array.isArray(obj(group).all) ? (obj(group).all as unknown[]) : []) {
      const h = obj(obj(cond).utc_hours)
      from = str(h.gte) ?? from
      to = str(h.lt) ?? to
    }
    if (from && to) ranges.push({ from, to })
  }
  return days.length && ranges.length ? { peakFactor: factor, peak: { days, ranges } } : { peakFactor: factor }
}

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
const minutes = (hhmm: string): number => {
  const [h = "0", m = "0"] = hhmm.split(":")
  return Number(h) * 60 + Number(m)
}

/** Giờ hiện tại có đang là giờ cao điểm của model này không (tính theo UTC). */
export function isPeakNow(model: GoModel, now: number): boolean {
  if (!model.peak) return false
  const d = new Date(now)
  if (!model.peak.days.includes(DAYS[d.getUTCDay()]!)) return false
  const cur = d.getUTCHours() * 60 + d.getUTCMinutes()
  return model.peak.ranges.some((r) => cur >= minutes(r.from) && cur < minutes(r.to))
}

export function parseGoModels(body: unknown): GoModel[] {
  const data = obj(body).data
  if (!Array.isArray(data)) throw new Error("Phản hồi danh mục model không có mảng `data`")
  const out: GoModel[] = []
  for (const raw of data) {
    const m = obj(raw)
    const id = str(m.id)
    if (!id) continue
    const go = obj(m.go)
    const usage = obj(go.monthly_usage)
    const monthlyUsage: Partial<Record<Plan, number>> = {}
    for (const plan of PLANS) {
      const v = num(usage[plan])
      if (v !== undefined) monthlyUsage[plan] = v
    }
    const text = obj(obj(m.cost).text)
    const caps = obj(m.capabilities)
    const input = Array.isArray(obj(m.modalities).input) ? (obj(m.modalities).input as unknown[]) : []
    out.push({
      id,
      name: str(m.name) ?? id,
      kind: kindOf(m.type),
      description: str(m.description),
      family: str(m.family),
      releaseDate: str(m.release_date),
      contextWindow: num(obj(m.limit).context),
      outputLimit: num(obj(m.limit).output),
      inputPrice: num(obj(text.input).price),
      outputPrice: num(obj(text.output).price),
      reasoning: obj(caps.reasoning).supported === true,
      vision: input.some((x) => typeof x === "string" && x.startsWith("image/")),
      openWeights: m.open_weights === true,
      monthlyUsage: Object.keys(monthlyUsage).length ? monthlyUsage : undefined,
      ...parsePeak(obj(m.cost).multipliers),
      featured: go.featured === true,
      trainsOnData: go.training === true,
      zeroRetention: go.zdr === true,
      limitedRegions: go.limited_regions === true,
    })
  }
  return out
}

export async function fetchGoModels(signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<GoModel[]> {
  const res = await fetchImpl(GO_MODELS_URL, { signal })
  if (!res.ok) throw new Error(`Danh mục model trả về HTTP ${res.status}`)
  return parseGoModels(await res.json())
}

/** Mới nhất lên đầu; cùng ngày thì theo tên. */
export function sortByRelease(models: readonly GoModel[]): GoModel[] {
  return [...models].sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "") || a.name.localeCompare(b.name))
}
