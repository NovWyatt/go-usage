import type { Meter, MeterKey } from "./types.ts"
import { elapsedFraction } from "./usage.ts"

export type Severity = "ok" | "warn" | "critical"

/** Chưa trôi qua đủ phần này của cửa sổ thì chưa đủ dữ liệu để ngoại suy nhịp dùng. */
const MIN_ELAPSED = 0.1
/** Dùng dưới mức này thì còn dư dả, ngoại suy chỉ là nhiễu. */
const MIN_PERCENT = 25
/** Sắp hết hạn mức: coi là có rủi ro dù chưa chắc hết trước giờ reset. */
const NEARLY_OUT = 90
const WATCH = 80
/** Ước lượng vượt mức này nghĩa là hết hạn mức sớm hơn giờ reset một khoảng đáng kể. */
const FAR_OVER = 150

/**
 * Mức cảnh báo (xanh / vàng / đỏ) của một thước đo, tính theo **nhịp dùng**, không chỉ theo phần trăm.
 * Điều khiển màu thanh trong panel, màu cột trong CLI và lúc bật toast.
 *
 * Ý tưởng: ước lượng mức dùng lúc hết cửa sổ, `projected = percent / elapsed`, rồi hỏi "với tốc độ này có hết
 * hạn mức trước giờ reset không?".
 *  - 🔴 critical: đã bị chặn, hoặc sẽ hết trước giờ reset và (đã gần hết, hoặc ước lượng vượt xa 100%).
 *  - 🟡 warn: sẽ hết trước giờ reset, hoặc đã dùng ≥ 80%.
 *  - 🟢 ok: còn lại.
 *
 * Nhờ vậy "tuần 97% còn 4 ngày" là đỏ, còn "tuần 97% còn 3 giờ nữa reset" chỉ là vàng.
 */
export function severity(key: MeterKey, meter: Meter, now: number): Severity {
  if (meter.limited || meter.percent >= 100) return "critical"
  // Không có cửa sổ đang chạy (vd. cửa sổ 5 giờ chỉ bắt đầu khi bạn dùng lần đầu): không có gì để cảnh báo.
  if (meter.resetsAt <= now) return "ok"

  const elapsed = elapsedFraction(key, meter, now)
  const canProject = elapsed >= MIN_ELAPSED && meter.percent >= MIN_PERCENT
  const projected = canProject ? meter.percent / elapsed : meter.percent

  const willRunOut = projected > 100
  const nearlyOut = meter.percent >= NEARLY_OUT

  if (willRunOut && (nearlyOut || projected >= FAR_OVER)) return "critical"
  if (willRunOut || nearlyOut || meter.percent >= WATCH) return "warn"
  return "ok"
}
