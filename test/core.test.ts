import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { formatCountdown, formatPrice, formatTokens } from "../src/core/format.ts"
import { isPeakNow, parseGoModels, sortByRelease } from "../src/core/models.ts"
import { NEW_SINCE_SEEN_MS, parseSeenState, reconcile } from "../src/core/seen.ts"
import { severity } from "../src/core/severity.ts"
import { monthlyLimitFor } from "../src/core/types.ts"
import { elapsedFraction, fromOpenCodeLimits, fromPublicUsage } from "../src/core/usage.ts"

const fixture = JSON.parse(readFileSync(new URL("./fixtures/go-models.sample.json", import.meta.url), "utf8"))
const models = parseGoModels(fixture)
const byId = (id: string) => models.find((m) => m.id === id)!
const DAY = 86_400_000

test("formatCountdown", () => {
  const now = Date.UTC(2026, 11, 2, 0, 0, 0)
  assert.equal(formatCountdown(now + 3 * DAY + 12 * 3_600_000 + 5000, now), "3d 12h")
  assert.equal(formatCountdown(now + 4 * 3_600_000 + 20 * 60_000, now), "4h 20m")
  assert.equal(formatCountdown(now + 12 * 60_000, now), "12m")
  assert.equal(formatCountdown(now + 45_000, now), "45s")
  assert.equal(formatCountdown(now - 1, now), "—")
  assert.equal(formatCountdown(0, now), "—")
})

test("formatPrice / formatTokens", () => {
  assert.equal(formatPrice(0), "Free")
  assert.equal(formatPrice(0.6), "$0.6")
  assert.equal(formatPrice(0.042), "$0.042")
  assert.equal(formatPrice(15), "$15")
  assert.equal(formatTokens(1_000_000), "1M")
  assert.equal(formatTokens(384_000), "384K")
})

test("fromPublicUsage đọc đúng ví dụ trong tài liệu chính thức", () => {
  const body = {
    usage: {
      rolling: { status: "ok", percent: 30, resetsAt: "2026-11-21T15:00:00.000Z" },
      weekly: { status: "rate-limited", percent: 100, resetsAt: "2026-11-23T00:00:00.000Z" },
      monthly: { status: "ok", percent: 50, resetsAt: "2026-12-01T00:00:00.000Z" },
    },
  }
  const snap = fromPublicUsage(body, 1)
  assert.equal(snap.source, "api-key")
  assert.equal(snap.go!.rolling.percent, 30)
  assert.equal(snap.go!.rolling.limited, false)
  assert.equal(snap.go!.weekly.limited, true)
  assert.equal(snap.go!.monthly.resetsAt, Date.parse("2026-12-01T00:00:00.000Z"))
  assert.throws(() => fromPublicUsage({}, 1), /usage/)
  assert.throws(() => fromPublicUsage({ usage: { rolling: {} } }, 1), /weekly|"weekly"/)
})

test("fromOpenCodeLimits: null nghĩa là chưa đăng nhập; không có go nghĩa là chưa mua gói", () => {
  assert.equal(fromOpenCodeLimits(null, 1), null)
  const ws = { id: "org_x", name: "Personal", usageURL: "https://example.test" }
  assert.equal(fromOpenCodeLimits({ workspace: ws }, 1)!.go, undefined)
  const m = { percent: 97, limited: false, resetsAt: 5 }
  const snap = fromOpenCodeLimits({ workspace: ws, go: { rolling: m, weekly: m, monthly: m } }, 9)!
  assert.equal(snap.source, "opencode")
  assert.equal(snap.go!.weekly.percent, 97)
  assert.equal(snap.fetchedAt, 9)
})

test("elapsedFraction", () => {
  const now = Date.UTC(2026, 11, 2)
  const weekly = { percent: 50, limited: false, resetsAt: now + 3.5 * DAY }
  assert.ok(Math.abs(elapsedFraction("weekly", weekly, now) - 0.5) < 1e-9)
  assert.equal(elapsedFraction("weekly", { ...weekly, resetsAt: now - 1 }, now), 1)
})

test("parseGoModels đọc đúng trường từ dữ liệu thật", () => {
  assert.equal(models.length, 5)
  const flash = byId("deepseek-v4.1-flash")
  assert.equal(flash.kind, "chat")
  assert.equal(flash.reasoning, true)
  assert.equal(flash.vision, true)
  assert.equal(flash.monthlyUsage?.go, 100)
  assert.equal(flash.monthlyUsage?.["go-plus"], 200)
  assert.equal(flash.peakFactor, 2)
  assert.equal(flash.trainsOnData, false)
  assert.equal(byId("jev-1.14").kind, "decision")
  assert.equal(byId("text-embedding-3-small").kind, "embedding")
  const beam = byId("beam-contributor")
  assert.equal(beam.trainsOnData, true)
  assert.equal(monthlyLimitFor(beam, "go"), null) // miễn phí
  assert.equal(monthlyLimitFor(flash, "go-teams"), 105)
  assert.throws(() => parseGoModels({}), /data/)
  assert.deepEqual(parseGoModels({ data: [{ nope: 1 }] }), [])
})

test("isPeakNow: ngày thường 01:00–04:00 và 06:00–10:00 UTC", () => {
  const flash = byId("deepseek-v4.1-flash")
  assert.equal(isPeakNow(flash, Date.UTC(2026, 11, 2, 2, 30)), true) // thứ Tư 02:30 UTC
  assert.equal(isPeakNow(flash, Date.UTC(2026, 11, 2, 4, 0)), false) // hết khoảng (lt 04:00)
  assert.equal(isPeakNow(flash, Date.UTC(2026, 11, 2, 5, 0)), false)
  assert.equal(isPeakNow(flash, Date.UTC(2026, 11, 2, 9, 59)), true)
  assert.equal(isPeakNow(flash, Date.UTC(2026, 11, 5, 2, 30)), false) // thứ Bảy
  assert.equal(isPeakNow(byId("glm-5.3"), Date.UTC(2026, 11, 2, 2, 30)), false)
})

test("sortByRelease: mới nhất lên đầu", () => {
  assert.equal(sortByRelease(models)[0]!.id, "beam-contributor")
})

test("reconcile: lần đầu lập mốc, không có model 'thêm mới'", () => {
  const now = Date.UTC(2026, 11, 2)
  const r = reconcile(undefined, models, now)
  assert.equal(r.added.length, 0)
  assert.equal(Object.keys(r.state.firstSeen).length, 5)
  // model ra mắt 01/12 vẫn được coi là mới nhờ ngày phát hành, dù là lần chạy đầu
  assert.equal(r.isNew(byId("beam-contributor")), true)
  // model ra mắt tháng 4 thì không
  assert.equal(r.isNew(byId("glm-5.3")), false)
})

test("reconcile: phát hiện model thêm mới và model rời đi", () => {
  const t0 = Date.UTC(2026, 11, 2)
  const base = reconcile(undefined, models.filter((m) => m.id !== "glm-5.3"), t0).state
  const t1 = t0 + DAY
  const r = reconcile(base, models.filter((m) => m.id !== "jev-1.14"), t1)
  assert.deepEqual(r.added.map((m) => m.id), ["glm-5.3"])
  assert.deepEqual(r.removed, ["jev-1.14"])
  assert.equal(r.isNew(byId("glm-5.3")), true)
  // 7 ngày sau (và ngày phát hành đã quá 14 ngày) thì hết "mới"
  const later = reconcile(r.state, models.filter((m) => m.id !== "jev-1.14"), t1 + NEW_SINCE_SEEN_MS + DAY)
  assert.equal(later.added.length, 0)
  assert.equal(later.isNew(byId("glm-5.3")), false)
})

test("reconcile: phản hồi rỗng không làm hỏng trạng thái", () => {
  const t0 = Date.UTC(2026, 11, 2)
  const base = reconcile(undefined, models, t0).state
  const r = reconcile(base, [], t0 + DAY)
  assert.deepEqual(r.state, base)
  assert.equal(r.removed.length, 0)
})

test("parseSeenState chịu được dữ liệu hỏng", () => {
  assert.equal(parseSeenState(null), undefined)
  assert.equal(parseSeenState({ baselineAt: "x" }), undefined)
  assert.deepEqual(parseSeenState({ baselineAt: 1, firstSeen: { a: 0, b: "x" } })!.firstSeen, { a: 0 })
})

test("severity theo nhịp dùng: cùng phần trăm nhưng khác thời gian còn lại thì khác mức", () => {
  const now = Date.UTC(2026, 11, 2)
  const H = 3_600_000
  const at = (percent: number, remainingMs: number, limited = false) => ({ percent, limited, resetsAt: now + remainingMs })

  // Số liệu thật của Wyatt (2026-12-02): tuần 99% còn 4d21h, tháng 98% còn 3d11h, 5 giờ 9% còn 4h42m.
  assert.equal(severity("weekly", at(99, 4 * DAY + 21 * H), now), "critical")
  assert.equal(severity("monthly", at(98, 3 * DAY + 11 * H), now), "critical")
  assert.equal(severity("rolling", at(9, 4.7 * H), now), "ok")

  // Điểm mấu chốt: cùng 97% nhưng sát giờ reset thì chỉ là vàng, còn 4 ngày nữa mới reset thì là đỏ.
  assert.equal(severity("weekly", at(97, 4 * DAY), now), "critical")
  assert.equal(severity("weekly", at(97, 3 * H), now), "warn")

  // Sắp hết nhưng chưa chắc hết trước giờ reset: vàng.
  assert.equal(severity("weekly", at(85, DAY), now), "warn")
  // Đốt đúng nhịp đều (50% khi qua nửa tháng) là dùng trọn gói, không phải vấn đề.
  assert.equal(severity("monthly", at(50, 15 * DAY), now), "ok")
  // Ước lượng vượt xa 100%: đỏ; vượt vừa phải: vàng.
  assert.equal(severity("weekly", at(60, 4.9 * DAY), now), "critical") // ~200%
  assert.equal(severity("weekly", at(40, 4.9 * DAY), now), "warn") // ~133%

  // Cửa sổ 5 giờ: đủ dữ liệu thì ngoại suy, dùng ít thì không báo bừa.
  assert.equal(severity("rolling", at(30, 4.2 * H), now), "critical")
  assert.equal(severity("rolling", at(20, 4 * H), now), "ok")
  // Đầu cửa sổ chưa đủ dữ liệu: dù 24% sau vài phút cũng không nhảy lên ước lượng hàng trăm phần trăm.
  assert.equal(severity("rolling", at(24, 4.9 * H), now), "ok")
  assert.equal(severity("weekly", at(30, 6.8 * DAY), now), "ok")
})

test("severity: bị chặn luôn là đỏ; cửa sổ đã hết hạn thì không cảnh báo", () => {
  const now = Date.UTC(2026, 11, 2)
  assert.equal(severity("weekly", { percent: 100, limited: true, resetsAt: now + DAY }, now), "critical")
  assert.equal(severity("weekly", { percent: 100, limited: false, resetsAt: now + DAY }, now), "critical")
  assert.equal(severity("weekly", { percent: 99, limited: false, resetsAt: now - 1 }, now), "ok")
  assert.equal(severity("rolling", { percent: 0, limited: false, resetsAt: 0 }, now), "ok")
})
