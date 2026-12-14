// Hàm định dạng thuần, không phụ thuộc môi trường.

/** "3d 12h", "4h 20m", "12m", "45s". Trả "—" khi mốc reset không còn ở tương lai. */
export function formatCountdown(resetsAt: number, now: number): string {
  const ms = resetsAt - now
  if (!Number.isFinite(resetsAt) || resetsAt <= 0 || ms <= 0) return "—"
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86_400)
  const h = Math.floor((s % 86_400) / 3_600)
  const m = Math.floor((s % 3_600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m`
  return `${s}s`
}

/** Ngày giờ đầy đủ theo giờ máy, dạng "05/12 07:00". */
export function formatLocalTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—"
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function formatPercent(percent: number): string {
  return `${Math.round(percent)}%`
}

/** 1_000_000 -> "1M", 384_000 -> "384K". */
export function formatTokens(n: number | undefined): string {
  if (n === undefined) return "—"
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

/** Giá USD cho 1M token: 0.6 -> "$0.60", 0 -> "Free". */
export function formatPrice(price: number | undefined): string {
  if (price === undefined) return "—"
  if (price === 0) return "Free"
  return `$${price >= 10 ? price.toFixed(0) : price.toFixed(price < 1 ? 3 : 2).replace(/0+$/, "").replace(/\.$/, "")}`
}

export function formatUsd(n: number): string {
  return `$${Number.isInteger(n) ? n : n.toFixed(2)}`
}
