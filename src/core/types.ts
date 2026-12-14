// Kiểu dữ liệu dùng chung cho CLI và panel GUI. Không import gì của Node/Electron/Solid để bundle được ở cả hai nơi.

export type MeterKey = "rolling" | "weekly" | "monthly"
export const METER_KEYS: readonly MeterKey[] = ["rolling", "weekly", "monthly"]

/** Một thước đo hạn mức: 5 giờ (rolling), tuần (weekly), tháng (monthly). */
export interface Meter {
  /** Phần trăm đã dùng, 0–100. */
  percent: number
  /** true khi đã chạm hạn mức và bị chặn. */
  limited: boolean
  /** Thời điểm reset, mili-giây Unix. 0 hoặc quá khứ nghĩa là chưa có cửa sổ đang chạy. */
  resetsAt: number
}

export type GoMeters = Record<MeterKey, Meter>

export interface Workspace {
  id: string
  name?: string
  /** Trang hoạt động của workspace trên console web. */
  usageURL: string
}

export interface UsageSnapshot {
  /** "opencode" = hỏi server OpenCode cục bộ (không cần khóa); "api-key" = gọi API chính thức bằng khóa cá nhân. */
  source: "opencode" | "api-key"
  workspace?: Workspace
  /** undefined khi workspace chưa đăng ký gói Go. */
  go?: GoMeters
  fetchedAt: number
}

export type Plan = "go" | "go-plus" | "go-teams"
export const PLANS: readonly Plan[] = ["go", "go-plus", "go-teams"]
export const PLAN_LABEL: Record<Plan, string> = { go: "Go ($10)", "go-plus": "Go Plus ($40)", "go-teams": "Go Teams ($20/thành viên)" }

export type ModelKind = "chat" | "decision" | "embedding" | "image" | "other"

export interface GoModel {
  id: string
  name: string
  kind: ModelKind
  description?: string
  family?: string
  /** YYYY-MM-DD, như models.dev công bố. */
  releaseDate?: string
  contextWindow?: number
  outputLimit?: number
  /** USD cho mỗi 1 triệu token. */
  inputPrice?: number
  outputPrice?: number
  reasoning: boolean
  vision: boolean
  openWeights: boolean
  /** Hạn mức tháng nếu chỉ dùng riêng model này, tính bằng USD, theo từng gói. */
  monthlyUsage?: Partial<Record<Plan, number>>
  /** Hệ số nhân vào giờ cao điểm (UTC), vd. 2 nghĩa là tốn gấp đôi. */
  peakFactor?: number
  /** Giờ cao điểm: các ngày trong tuần (mon…sun) và các khoảng giờ UTC "HH:MM". */
  peak?: { days: string[]; ranges: Array<{ from: string; to: string }> }
  featured: boolean
  /** Nhà cung cấp có thể dùng request để huấn luyện (go.training). */
  trainsOnData: boolean
  /** Zero data retention (go.zdr). */
  zeroRetention: boolean
  /** Chỉ chạy ở một số vùng (go.limited_regions). */
  limitedRegions: boolean
}

/** Mô hình giá/hạn mức đã gộp theo gói đang chọn, dùng để hiển thị. */
export function monthlyLimitFor(model: GoModel, plan: Plan): number | null | undefined {
  // undefined = API không cung cấp; null = miễn phí / không tính vào hạn mức
  if (!model.monthlyUsage) return model.inputPrice === 0 && model.outputPrice === 0 ? null : undefined
  return model.monthlyUsage[plan]
}
