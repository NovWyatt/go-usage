// Smoke test tích hợp: nạp chính dist/gui-experimental.cjs với SDK GUI giả, nhưng client thật nối vào OpenCode đang chạy.
// Chạy: npm run build && npm test   (tự bỏ qua nếu chưa build hoặc OpenCode không chạy)
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { test } from "node:test"

const BUNDLE = fileURLToPath(new URL("../dist/gui-experimental.cjs", import.meta.url))

type Item = (...a: unknown[]) => any
const registered: Record<string, unknown[]> = {}
const registry = (name: string) => ({ __registry: name })

function makeStore<T>(initial: T) {
  let value = initial
  return {
    get value() {
      return value
    },
    set(next: T) {
      value = next
    },
    update(fn: (d: T) => void) {
      fn(value)
    },
    ready: () => true,
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until<T>(fn: () => T | undefined | false, ms = 20_000): Promise<T> {
  const end = Date.now() + ms
  for (;;) {
    const v = fn()
    if (v) return v
    if (Date.now() > end) throw new Error("hết thời gian chờ")
    await sleep(100)
  }
}

test("bundle GUI nạp được và hoạt động với OpenCode thật", { timeout: 60_000 }, async (t) => {
  if (!existsSync(BUNDLE)) return t.skip("chưa build (npm run build)")
  const { OpenCode } = await import("@opencode/client")
  const { Service } = await import("@opencode/client/service")
  const endpoint = await Service.discover()
  if (!endpoint) return t.skip("OpenCode không chạy trên máy này")

  const effect = await import("effect")
  const solid = await import("solid-js") // chạy với --conditions=browser để có bản phản ứng (reactive)
  const modules: Record<string, unknown> = {
    effect,
    "solid-js": solid,
    "solid-js/web": new Proxy({}, { get: () => () => ({}) }), // chỉ cần cho JSX, setup không render
    "@opencode/plugin/gui": {
      Plugin: { define: (x: unknown) => x },
      Store: { global: (_schema: unknown, initial: unknown) => ({ initial }) },
      Command: registry("Command"),
      MenuItem: registry("MenuItem"),
      Panel: registry("Panel"),
      Style: registry("Style"),
      TitlebarItem: registry("TitlebarItem"),
      usePlugin: () => {
        throw new Error("usePlugin chỉ dùng khi render")
      },
    },
  }
  const mod = { exports: {} as any }
  new Function("module", "exports", "require", readFileSync(BUNDLE, "utf8"))(mod, mod.exports, (id: string) => {
    if (!(id in modules)) throw new Error(`Module không được app cung cấp: ${id}`)
    return modules[id]
  })
  const plugin = mod.exports.default ?? mod.exports
  assert.equal(typeof plugin.setup, "function")
  assert.ok(plugin.stores?.seen && plugin.stores?.prefs && plugin.stores?.alerts, "khai báo đủ 3 store")

  const toasts: any[] = []
  const stores = {
    seen: makeStore({ baselineAt: 0, updatedAt: 0, firstSeen: {} as Record<string, number> }),
    prefs: makeStore({ plan: "go", onlyChat: true }),
    alerts: makeStore({ marks: {} as Record<string, number> }),
  }
  const ctx = {
    id: "go-usage",
    client: OpenCode.make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) }),
    stores,
    toast: { show: (o: unknown) => (toasts.push(o), { dismiss() {} }) },
    sessions: { current: () => undefined },
    layout: { open() {}, state: () => "closed" },
    system: { openExternal() {} },
    add(reg: { __registry: string }, item: unknown) {
      ;(registered[reg.__registry] ??= []).push(item)
      return () => {}
    },
  }

  const cleanup = plugin.setup(ctx)
  assert.equal(typeof cleanup, "function", "setup phải trả hàm dọn dẹp")
  try {
    assert.equal(registered.Style?.length, 1)
    assert.equal(registered.Panel?.length, 1)
    const panel = registered.Panel![0] as any
    assert.equal(panel.region, "side")
    assert.deepEqual(panel.list({ open: [] }), [])
    assert.equal(panel.list({ open: ["main"] })[0].title, "OpenCode Go")

    const cmd = (registered.Command![0] as Item)()
    assert.equal(cmd.slash.name, "go")
    const menu = (registered.MenuItem![0] as Item)()
    assert.equal(menu.menu, "session.panel")

    // Chip thanh tiêu đề chỉ hiện sau khi tải được mức dùng thật.
    const chip = await until(() => (registered.TitlebarItem![0] as Item)())
    console.log("   chip:", chip.label, "| icon:", chip.icon)
    assert.match(chip.label, /Cửa sổ 5 giờ \d+%.*Tuần \d+%.*Tháng \d+%/)

    // Danh mục model được tải và lập mốc.
    await until(() => stores.seen.value.baselineAt > 0)
    assert.ok(Object.keys(stores.seen.value.firstSeen).length >= 20, "mốc 'đã thấy' có đủ model")

    // Toast cảnh báo: mỗi mức chỉ bật một lần cho mỗi cửa sổ (không lặp lại khi thăm dò tiếp).
    console.log("   toast cảnh báo:", toasts.map((x) => x.title))
    const marksAfterFirst = JSON.stringify(stores.alerts.value.marks)
    const before = toasts.length
    await sleep(300)
    assert.equal(toasts.length, before)
    assert.ok(marksAfterFirst.length > 2, "đã ghi dấu cảnh báo vào store")
  } finally {
    cleanup()
  }
})
