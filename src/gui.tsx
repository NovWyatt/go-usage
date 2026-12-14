// Điểm vào của phần GUI (./gui-experimental). Chạy `setup` trong mọi cửa sổ OpenCode Desktop.
import { Command, MenuItem, Panel, Plugin, Style, TitlebarItem, type PanelTab } from "@opencode/plugin/gui"
import { formatPercent } from "./core/format.ts"
import { METER_KEYS } from "./core/types.ts"
import { METER_LABEL } from "./core/usage.ts"
import { definition } from "./gui/definition.ts"
import { createGoState, worstSeverity } from "./gui/state.ts"
import { css } from "./gui/style.ts"
import { GoPanel } from "./gui/view.tsx"

export default Plugin.define({
  ...definition,
  setup(ctx) {
    const key = `${ctx.id}:main`

    const openPanel = () => {
      const session = ctx.sessions.current()
      if (session) ctx.layout.open(key, session)
      else ctx.toast.show({ title: "Hãy mở một phiên làm việc trước", description: "Panel OpenCode Go nằm ở vùng bên của phiên." })
    }

    const state = createGoState(ctx, openPanel)

    ctx.add(Style, css)

    const tab: PanelTab = {
      id: "main",
      get title() {
        return "OpenCode Go"
      },
      closable: "compact",
      fallback: true,
    }
    ctx.add(Panel, {
      id: "main",
      region: "side",
      width: 420,
      list: (input) => (input.open.includes("main") ? [tab] : []),
      render: () => <GoPanel state={state} />,
    })

    ctx.add(Command, (): Command => ({
      id: "open",
      title: "Mở mức dùng OpenCode Go",
      description: "Hạn mức 5 giờ / tuần / tháng, model của gói Go và model mới",
      keywords: "go usage quota limit hạn mức mức dùng model mới",
      slash: { name: "go" },
      featured: true,
      run: openPanel,
    }))

    ctx.add(MenuItem, (): MenuItem => {
      const session = ctx.sessions.current()
      return {
        menu: "session.panel",
        id: "open",
        title: "OpenCode Go",
        description: "mức dùng & model",
        icon: "status",
        opened: !!session && ctx.layout.state(key, session) !== "closed",
        run: openPanel,
      }
    })

    // Chip trên thanh tiêu đề: rê chuột để xem ba thước đo, bấm để mở panel. Ẩn khi chưa có gói Go.
    ctx.add(TitlebarItem, (): TitlebarItem | undefined => {
      const snap = state.usage()
      if (!snap?.go) return undefined
      const go = snap.go
      const sev = worstSeverity(snap, state.now())
      return {
        id: "usage",
        icon: sev === "ok" ? "status" : "status-active",
        label: `Go · ${METER_KEYS.map((k) => `${METER_LABEL[k]} ${formatPercent(go[k].percent)}`).join(" · ")}`,
        title: "Mức dùng OpenCode Go",
        run: openPanel,
      }
    })

    return state.start()
  },
})
