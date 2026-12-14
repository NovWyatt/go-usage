import { createSignal } from "solid-js"
import { render } from "solid-js/web"
import { createGoState } from "../src/gui/state.ts"
import { css } from "../src/gui/style.ts"
import { GoPanel } from "../src/gui/view.tsx"
import { setMockCtx } from "./sdk-stub.ts"

// Store giả có tính phản ứng, giống Store.global của app.
function makeStore<T extends object>(initial: T) {
  const [value, setValue] = createSignal<T>(initial, { equals: false })
  return {
    get value() {
      return value()
    },
    set: (next: T) => void setValue(() => next),
    update: (fn: (d: T) => void) => {
      const draft = structuredClone(value())
      fn(draft)
      setValue(() => draft)
    },
    ready: () => true,
  }
}

const H = 3_600_000
const D = 24 * H
const t = Date.now()
// Số liệu mô phỏng theo mức dùng thật đã đo được; đổi `?demo=ok|warn` trên URL để xem các màu khác.
const demo = new URLSearchParams(location.search).get("demo") ?? "real"
const meters =
  demo === "ok"
    ? { rolling: 12, weekly: 31, monthly: 44 }
    : demo === "warn"
      ? { rolling: 64, weekly: 85, monthly: 72 }
      : demo === "late" // 97% nhưng tuần sắp reset trong 3 giờ: chỉ vàng, khác với "real" (còn 4 ngày: đỏ)
        ? { rolling: 9, weekly: 97, monthly: 40 }
        : { rolling: 9, weekly: 99, monthly: 98 }
const weeklyRemaining = demo === "late" ? 3 * H : 4 * D + 21 * H

const ctx = {
  id: "go-usage",
  client: {
    experimental: {
      usage: {
        limits: async () => ({
          location: { directory: "C:\\Users\\Wyatt" },
          data: {
            workspace: { id: "org_demo", name: "Personal", usageURL: "https://opencode.ai/console" },
            go: {
              rolling: { percent: meters.rolling, limited: false, resetsAt: t + 4.7 * H },
              weekly: { percent: meters.weekly, limited: demo === "limited", resetsAt: t + weeklyRemaining },
              monthly: { percent: meters.monthly, limited: false, resetsAt: t + 3 * D + 11 * H },
            },
            budgets: [],
          },
        }),
      },
    },
  },
  stores: {
    seen: makeStore({ baselineAt: 0, updatedAt: 0, firstSeen: {} as Record<string, number> }),
    prefs: makeStore({ plan: "go", onlyChat: true }),
    alerts: makeStore({ marks: {} as Record<string, number> }),
  },
  toast: { show: (o: { title: string }) => (console.log("[toast]", o.title), { dismiss() {} }) },
  system: { openExternal: (u: string) => console.log("[openExternal]", u) },
}
setMockCtx(ctx)

const state = createGoState(ctx as never, () => console.log("[openPanel]"))
state.start()

const style = document.createElement("style")
style.textContent = css
document.head.append(style)
render(() => <GoPanel state={state} />, document.getElementById("frame")!)

const setTheme = (name: string) => (document.body.dataset.theme = name)
document.getElementById("light")!.onclick = () => setTheme("light")
document.getElementById("dark")!.onclick = () => setTheme("dark")
setTheme(matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
