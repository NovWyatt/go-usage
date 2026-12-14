import type { GoModel } from "./types.ts"

/** Một model được coi là "mới" trong bao lâu kể từ lúc plugin lần đầu thấy nó. */
export const NEW_SINCE_SEEN_MS = 7 * 86_400_000
/** …hoặc nếu ngày phát hành nằm trong khoảng này (để lần chạy đầu tiên cũng hiện được model vừa ra). */
export const NEW_SINCE_RELEASE_MS = 14 * 86_400_000

/**
 * Trạng thái lưu giữa các lần chạy.
 * `firstSeen[id] = 0` nghĩa là model đã có sẵn lúc lập mốc ban đầu (không tính là "thêm mới").
 */
export interface SeenState {
  baselineAt: number
  updatedAt: number
  firstSeen: Record<string, number>
}

export interface Reconciled {
  state: SeenState
  /** Model xuất hiện trong danh mục kể từ lần kiểm tra trước (rỗng ở lần đầu). */
  added: GoModel[]
  /** id model đã biến mất khỏi danh mục Go. */
  removed: string[]
  isNew(model: GoModel): boolean
}

function releasedRecently(model: GoModel, now: number): boolean {
  if (!model.releaseDate) return false
  const t = Date.parse(`${model.releaseDate}T00:00:00Z`)
  return Number.isFinite(t) && now - t >= 0 && now - t < NEW_SINCE_RELEASE_MS
}

export function reconcile(prev: SeenState | undefined, models: readonly GoModel[], now: number): Reconciled {
  const isNewWith = (first: Record<string, number>) => (model: GoModel) => {
    const seen = first[model.id]
    return (seen !== undefined && seen > 0 && now - seen < NEW_SINCE_SEEN_MS) || releasedRecently(model, now)
  }

  // Phản hồi rỗng thường là lỗi tạm thời: giữ nguyên trạng thái, đừng coi cả danh mục là "đã biến mất".
  if (models.length === 0) {
    const state = prev ?? { baselineAt: now, updatedAt: now, firstSeen: {} }
    return { state, added: [], removed: [], isNew: isNewWith(state.firstSeen) }
  }

  if (!prev) {
    const firstSeen = Object.fromEntries(models.map((m) => [m.id, 0]))
    const state: SeenState = { baselineAt: now, updatedAt: now, firstSeen }
    return { state, added: [], removed: [], isNew: isNewWith(firstSeen) }
  }

  const ids = new Set(models.map((m) => m.id))
  const firstSeen: Record<string, number> = {}
  const added: GoModel[] = []
  for (const m of models) {
    const known = prev.firstSeen[m.id]
    if (known === undefined) {
      firstSeen[m.id] = now
      added.push(m)
    } else {
      firstSeen[m.id] = known
    }
  }
  const removed = Object.keys(prev.firstSeen).filter((id) => !ids.has(id))
  return { state: { baselineAt: prev.baselineAt, updatedAt: now, firstSeen }, added, removed, isNew: isNewWith(firstSeen) }
}

/** Đọc trạng thái đã lưu một cách an toàn: sai cấu trúc thì coi như chưa có. */
export function parseSeenState(raw: unknown): SeenState | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const r = raw as Partial<SeenState>
  if (typeof r.baselineAt !== "number" || !r.firstSeen || typeof r.firstSeen !== "object") return undefined
  const firstSeen: Record<string, number> = {}
  for (const [k, v] of Object.entries(r.firstSeen)) if (typeof v === "number") firstSeen[k] = v
  return { baselineAt: r.baselineAt, updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : r.baselineAt, firstSeen }
}
