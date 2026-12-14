// Xem mức dùng gói OpenCode Go ngay trong terminal.
//   node cli/go-usage.ts              mức dùng + model mới
//   node cli/go-usage.ts --models     thêm bảng đầy đủ các model của gói
//   node cli/go-usage.ts --json       xuất JSON (cho script khác dùng)
//
// Nguồn mức dùng, theo thứ tự:
//   1. OpenCode đang chạy trên máy (dịch vụ nền cục bộ), dùng chính phiên đăng nhập của bạn. Không cần khóa.
//   2. Biến môi trường OPENCODE_API_KEY (khóa cá nhân của gói Go) gọi API chính thức.
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { formatCountdown, formatLocalTime, formatPercent, formatPrice, formatTokens, formatUsd } from "../src/core/format.ts"
import { fetchGoModels, isPeakNow, sortByRelease } from "../src/core/models.ts"
import { parseSeenState, reconcile, type SeenState } from "../src/core/seen.ts"
import { severity, type Severity } from "../src/core/severity.ts"
import type { GoModel, Plan, UsageSnapshot } from "../src/core/types.ts"
import { METER_KEYS, PLAN_LABEL, PLANS, monthlyLimitFor } from "../src/core/types.ts"
import { fromOpenCodeLimits, fetchPublicUsage, METER_LABEL } from "../src/core/usage.ts"

const { values: args } = parseArgs({
  options: {
    models: { type: "boolean", short: "m" },
    json: { type: "boolean" },
    plan: { type: "string" },
    "no-color": { type: "boolean" },
    "reset-seen": { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
})

if (args.help) {
  console.log(`go-usage — xem mức dùng gói OpenCode Go

  --models, -m    in bảng đầy đủ các model của gói
  --plan <gói>    go | go-plus | go-teams (mặc định: go, hoặc biến OPENCODE_GO_PLAN) — chỉ để hiển thị hạn mức mỗi model
  --json          xuất JSON thay vì bảng
  --no-color      tắt màu
  --reset-seen    xoá mốc "đã thấy" để lập lại danh sách model mới từ đầu`)
  process.exit(0)
}

const color = !args["no-color"] && !process.env.NO_COLOR && !args.json && process.stdout.isTTY !== false
const paint = (code: string) => (s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s)
const dim = paint("2")
const bold = paint("1")
const SEV_COLOR: Record<Severity, (s: string) => string> = { ok: paint("32"), warn: paint("33"), critical: paint("31") }
const cyan = paint("36")

const planArg = (args.plan ?? process.env.OPENCODE_GO_PLAN ?? "go") as Plan
if (!PLANS.includes(planArg)) {
  console.error(`Gói không hợp lệ: "${planArg}". Chọn một trong: ${PLANS.join(", ")}`)
  process.exit(2)
}
const plan: Plan = planArg

const STATE_FILE = fileURLToPath(new URL("../.state/go-models-seen.json", import.meta.url))

async function loadSeen(): Promise<SeenState | undefined> {
  if (args["reset-seen"]) return undefined
  try {
    return parseSeenState(JSON.parse(await readFile(STATE_FILE, "utf8")))
  } catch {
    return undefined
  }
}

async function saveSeen(state: SeenState): Promise<void> {
  await mkdir(fileURLToPath(new URL("../.state/", import.meta.url)), { recursive: true })
  await writeFile(STATE_FILE, JSON.stringify(state, null, 2), "utf8")
}

async function getUsage(): Promise<{ snapshot?: UsageSnapshot; notes: string[] }> {
  const notes: string[] = []
  try {
    const { OpenCode } = await import("@opencode/client")
    const { Service } = await import("@opencode/client/service")
    const endpoint = await Service.discover()
    if (endpoint) {
      const client = OpenCode.make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) })
      const snapshot = fromOpenCodeLimits((await client.experimental.usage.limits()).data, Date.now())
      if (snapshot) return { snapshot, notes }
      notes.push("OpenCode đang chạy nhưng chưa đăng nhập Console (opencode.ai).")
    } else {
      notes.push("Không thấy OpenCode đang chạy trên máy.")
    }
  } catch (e) {
    notes.push(`Không hỏi được OpenCode cục bộ: ${(e as Error).message}`)
  }
  const key = process.env.OPENCODE_API_KEY
  if (key) {
    try {
      return { snapshot: await fetchPublicUsage(key), notes }
    } catch (e) {
      notes.push((e as Error).message)
    }
  } else {
    notes.push("Hoặc đặt biến môi trường OPENCODE_API_KEY (khóa cá nhân của gói Go) để gọi API chính thức.")
  }
  return { notes }
}

const bar = (percent: number, width = 24): string => {
  const filled = Math.min(width, Math.round((Math.min(percent, 100) / 100) * width))
  return "█".repeat(filled) + "░".repeat(width - filled)
}

function tags(m: GoModel, now: number): string {
  const t: string[] = []
  if (m.reasoning) t.push("reasoning")
  if (m.vision) t.push("ảnh")
  if (m.openWeights) t.push("open")
  if (m.peakFactor) t.push(isPeakNow(m, now) ? `×${m.peakFactor} ĐANG CAO ĐIỂM` : `×${m.peakFactor} cao điểm`)
  if (m.trainsOnData) t.push("train dữ liệu")
  if (m.limitedRegions) t.push("giới hạn vùng")
  return t.join(", ")
}

function limitText(m: GoModel): string {
  const v = monthlyLimitFor(m, plan)
  if (v === null) return "miễn phí"
  if (v === undefined) return "—"
  return formatUsd(v)
}

const pad = (s: string, n: number) => (s.length >= n ? s : s + " ".repeat(n - s.length))
const padL = (s: string, n: number) => (s.length >= n ? s : " ".repeat(n - s.length) + s)

async function main() {
  const now = Date.now()
  const [usage, modelsResult] = await Promise.all([getUsage(), fetchGoModels(AbortSignal.timeout(20_000)).then((m) => ({ ok: true as const, m }), (e: Error) => ({ ok: false as const, e }))])

  let models: GoModel[] = []
  let reconciled: ReturnType<typeof reconcile> | undefined
  if (modelsResult.ok) {
    models = sortByRelease(modelsResult.m)
    reconciled = reconcile(await loadSeen(), models, now)
    await saveSeen(reconciled.state)
  }

  if (args.json) {
    console.log(
      JSON.stringify(
        {
          fetchedAt: now,
          plan,
          usage: usage.snapshot ?? null,
          notes: usage.notes,
          models: models.map((m) => ({ ...m, isNew: reconciled?.isNew(m) ?? false, peakNow: isPeakNow(m, now) })),
          added: reconciled?.added.map((m) => m.id) ?? [],
          removed: reconciled?.removed ?? [],
          modelsError: modelsResult.ok ? null : modelsResult.e.message,
        },
        null,
        2,
      ),
    )
    return
  }

  // ── Mức dùng ───────────────────────────────────────────────────────────
  const ws = usage.snapshot?.workspace
  console.log(bold(`OpenCode Go${ws?.name ? ` — workspace "${ws.name}"` : ""}`) + dim(`   (nguồn: ${usage.snapshot?.source === "opencode" ? "OpenCode cục bộ" : usage.snapshot ? "API chính thức" : "không có"})`))
  if (!usage.snapshot) {
    console.log(`  Chưa lấy được mức dùng.`)
    for (const n of usage.notes) console.log(dim(`  · ${n}`))
  } else if (!usage.snapshot.go) {
    console.log("  Workspace này chưa đăng ký gói Go.")
  } else {
    for (const key of METER_KEYS) {
      const m = usage.snapshot.go[key]
      const sev = severity(key, m, now)
      const paintSev = SEV_COLOR[sev]
      const reset = m.resetsAt > now ? `reset sau ${formatCountdown(m.resetsAt, now)} (${formatLocalTime(m.resetsAt)})` : "chưa có cửa sổ đang chạy"
      console.log(`  ${pad(METER_LABEL[key], 13)} ${paintSev(bar(m.percent))} ${paintSev(padL(formatPercent(m.percent), 4))}  ${dim(reset)}${m.limited ? paintSev("  ĐÃ CHẠM HẠN MỨC") : ""}`)
    }
    if (ws?.usageURL) console.log(dim(`  Chi tiết: ${ws.usageURL}`))
  }

  // ── Model ──────────────────────────────────────────────────────────────
  console.log()
  if (!modelsResult.ok) {
    console.log(`Không lấy được danh mục model: ${modelsResult.e.message}`)
    return
  }
  const chat = models.filter((m) => m.kind === "chat")
  console.log(bold(`Model của gói Go: ${models.length}`) + dim(` (${chat.length} chat, ${models.length - chat.length} decision/embedding) · hạn mức hiển thị theo gói ${PLAN_LABEL[plan]}`))

  if (reconciled!.added.length) {
    console.log(cyan(`  ★ Mới xuất hiện kể từ lần kiểm tra trước: ${reconciled!.added.map((m) => m.name).join(", ")}`))
  }
  if (reconciled!.removed.length) console.log(dim(`  − Đã rời khỏi gói Go: ${reconciled!.removed.join(", ")}`))

  const fresh = models.filter((m) => reconciled!.isNew(m))
  if (fresh.length) {
    console.log(`\n  ${cyan("Model mới (≤ 14 ngày kể từ ngày ra mắt, hoặc ≤ 7 ngày kể từ lúc thấy):")}`)
    for (const m of fresh) {
      console.log(`   ${cyan("★")} ${pad(m.name, 28)} ${dim(pad(m.releaseDate ?? "?", 11))} hạn mức tháng ${pad(limitText(m), 9)} ${dim(tags(m, now))}`)
    }
  } else {
    console.log(dim("  Không có model mới trong 14 ngày gần đây."))
  }

  if (args.models) {
    console.log(`\n  ${bold(pad("Model", 28))} ${pad("Ngày ra", 11)} ${padL("Ctx", 6)} ${padL("Vào/Ra ($/1M)", 15)}  ${pad("Hạn mức/tháng", 14)} Ghi chú`)
    for (const m of models) {
      const star = reconciled!.isNew(m) ? cyan("★") : " "
      const io = m.kind === "chat" || m.inputPrice !== undefined ? `${formatPrice(m.inputPrice)} / ${formatPrice(m.outputPrice)}` : "—"
      console.log(` ${star}${pad(m.name, 28)} ${dim(pad(m.releaseDate ?? "?", 11))} ${padL(formatTokens(m.contextWindow), 6)} ${padL(io, 15)}  ${pad(limitText(m), 14)} ${dim(tags(m, now))}`)
    }
    console.log(dim(`\n  Hạn mức/tháng = số USD dùng riêng model đó sẽ ăn hết 100% hạn mức tháng của gói ${PLAN_LABEL[plan]}.`))
  } else {
    console.log(dim("\n  Thêm --models để xem bảng đầy đủ."))
  }
}

main().catch((e) => {
  console.error(`Lỗi: ${(e as Error).message}`)
  process.exit(1)
})
