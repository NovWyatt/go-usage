import { For, Show } from "solid-js"
import { usePlugin } from "@opencode/plugin/gui"
import { formatCountdown, formatLocalTime, formatPercent, formatPrice, formatTokens, formatUsd } from "../core/format.ts"
import { isPeakNow } from "../core/models.ts"
import { severity } from "../core/severity.ts"
import type { GoModel, Meter, MeterKey, Plan } from "../core/types.ts"
import { METER_KEYS, monthlyLimitFor, PLAN_LABEL, PLANS } from "../core/types.ts"
import { METER_LABEL } from "../core/usage.ts"
import type { definition } from "./definition.ts"
import { asPlan, type GoState } from "./state.ts"

const PLAN_SHORT: Record<Plan, string> = { go: "Go", "go-plus": "Plus", "go-teams": "Teams" }

function MeterRow(props: { k: MeterKey; m: Meter; now: number }) {
  const sev = () => severity(props.k, props.m, props.now)
  const reset = () => (props.m.resetsAt > props.now ? `reset sau ${formatCountdown(props.m.resetsAt, props.now)} · ${formatLocalTime(props.m.resetsAt)}` : "chưa có cửa sổ đang chạy")
  return (
    <div class="gu-meter" data-sev={sev()}>
      <div class="gu-meter-head">
        <span class="gu-meter-label">{METER_LABEL[props.k]}</span>
        <span class="gu-pct">{formatPercent(props.m.percent)}</span>
        <Show when={props.m.limited}>
          <span class="gu-tag gu-tag-warn">Đã chạm hạn mức</span>
        </Show>
        <span class="gu-reset">{reset()}</span>
      </div>
      <div class="gu-track">
        <div class="gu-fill" style={{ width: `${Math.min(100, Math.max(0, props.m.percent))}%` }} />
      </div>
    </div>
  )
}

function ModelRow(props: { m: GoModel; plan: Plan; isNew: boolean; now: number }) {
  const limit = () => {
    const v = monthlyLimitFor(props.m, props.plan)
    return v === null ? "Miễn phí" : v === undefined ? "—" : `${formatUsd(v)}/tháng`
  }
  const io = () => (props.m.kind === "chat" || props.m.inputPrice !== undefined ? `${formatPrice(props.m.inputPrice)} / ${formatPrice(props.m.outputPrice)} mỗi 1M` : "")
  return (
    <div class="gu-model">
      <div class="gu-model-top">
        <span class="gu-model-name">{props.m.name}</span>
        <Show when={props.isNew}>
          <span class="gu-tag gu-tag-new">MỚI</span>
        </Show>
        <span class="gu-model-limit">{limit()}</span>
      </div>
      <div class="gu-model-meta">
        {props.m.releaseDate ?? "?"} · ctx {formatTokens(props.m.contextWindow)} · {io()}
      </div>
      <div class="gu-tags">
        <Show when={props.m.kind !== "chat"}>
          <span class="gu-tag">{props.m.kind}</span>
        </Show>
        <Show when={props.m.reasoning}>
          <span class="gu-tag">reasoning</span>
        </Show>
        <Show when={props.m.vision}>
          <span class="gu-tag">ảnh</span>
        </Show>
        <Show when={props.m.openWeights}>
          <span class="gu-tag">open</span>
        </Show>
        <Show when={props.m.peakFactor}>
          <span class="gu-tag gu-tag-peak">{isPeakNow(props.m, props.now) ? `×${props.m.peakFactor} đang cao điểm` : `×${props.m.peakFactor} giờ cao điểm`}</span>
        </Show>
        <Show when={props.m.trainsOnData}>
          <span class="gu-tag gu-tag-warn">train dữ liệu</span>
        </Show>
        <Show when={props.m.limitedRegions}>
          <span class="gu-tag gu-tag-warn">giới hạn vùng</span>
        </Show>
      </div>
    </div>
  )
}

export function GoPanel(props: { state: GoState }) {
  const ctx = usePlugin<typeof definition>()
  const s = props.state
  const plan = () => asPlan(ctx.stores.prefs.value.plan)
  const onlyChat = () => ctx.stores.prefs.value.onlyChat
  const visible = () => s.models().filter((m) => !onlyChat() || m.kind === "chat")
  const fresh = () => visible().filter((m) => s.newIds().has(m.id))
  const rest = () => visible().filter((m) => !s.newIds().has(m.id))
  const usage = () => s.usage()
  const go = () => usage()?.go

  return (
    <div class="gu">
      <div class="gu-head">
        <span class="gu-title">OpenCode Go</span>
        <Show when={usage()?.workspace?.name}>
          <span class="gu-sub">· {usage()!.workspace!.name}</span>
        </Show>
        <span class="gu-spacer" />
        <Show when={usage()?.workspace?.usageURL}>
          <button class="gu-btn" onClick={() => ctx.system.openExternal(usage()!.workspace!.usageURL)}>
            Mở console
          </button>
        </Show>
        <button class="gu-btn" disabled={s.loading()} onClick={() => void s.refresh()}>
          {s.loading() ? "Đang tải…" : "Làm mới"}
        </button>
      </div>

      <div class="gu-card">
        <Show
          when={go()}
          fallback={
            <div class="gu-note">
              <Show when={s.usageError()} fallback={usage() === undefined ? "Đang tải mức dùng…" : usage() === null ? "OpenCode chưa đăng nhập Console (opencode.ai). Hãy chạy /connect rồi chọn OpenCode." : "Workspace này chưa đăng ký gói Go."}>
                <span class="gu-err">Không lấy được mức dùng: {s.usageError()}</span>
              </Show>
            </div>
          }
        >
          {(g) => <For each={METER_KEYS as MeterKey[]}>{(k) => <MeterRow k={k} m={g()[k]} now={s.now()} />}</For>}
        </Show>
      </div>

      <div class="gu-h">
        <b>Model của gói Go</b>
        <span class="gu-sub">{visible().length}</span>
        <span class="gu-spacer" />
        <div class="gu-seg" title="Gói của bạn: chỉ đổi cột hạn mức/tháng của từng model">
          <For each={PLANS as Plan[]}>
            {(p) => (
              <button
                aria-pressed={plan() === p}
                title={PLAN_LABEL[p]}
                onClick={() =>
                  ctx.stores.prefs.update((d) => {
                    d.plan = p
                  })
                }
              >
                {PLAN_SHORT[p]}
              </button>
            )}
          </For>
        </div>
        <div class="gu-seg">
          <button
            aria-pressed={onlyChat()}
            onClick={() =>
              ctx.stores.prefs.update((d) => {
                d.onlyChat = !d.onlyChat
              })
            }
          >
            Chỉ chat
          </button>
        </div>
      </div>

      <Show when={s.modelsError()}>
        <div class="gu-note gu-err">Không lấy được danh mục model: {s.modelsError()}</div>
      </Show>

      <Show when={fresh().length > 0}>
        <div class="gu-sub" style={{ margin: "0 0 6px" }}>Model mới</div>
        <div class="gu-card">
          <For each={fresh()}>{(m) => <ModelRow m={m} plan={plan()} isNew={true} now={s.now()} />}</For>
        </div>
      </Show>

      <Show when={rest().length > 0}>
        <Show when={fresh().length > 0}>
          <div class="gu-sub" style={{ margin: "0 0 6px" }}>Các model khác</div>
        </Show>
        <div class="gu-card">
          <For each={rest()}>{(m) => <ModelRow m={m} plan={plan()} isNew={false} now={s.now()} />}</For>
        </div>
      </Show>

      <div class="gu-foot">
        Màu thanh theo nhịp dùng: đỏ = với tốc độ hiện tại sẽ hết hạn mức trước giờ reset (hoặc đã chạm), vàng = có thể hết hoặc đã dùng ≥ 80%, xanh = ổn.
      </div>
      <div class="gu-foot">
        Hạn mức/tháng = số USD dùng riêng model đó sẽ ăn hết 100% hạn mức tháng của gói {PLAN_LABEL[plan()]}. Cửa sổ 5 giờ = 20% và tuần = 50% hạn mức tháng; tuần reset thứ Hai 00:00 UTC.
      </div>
    </div>
  )
}
