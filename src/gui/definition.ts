import { Schema } from "effect"
import { Plugin, Store } from "@opencode/plugin/gui"

// Trạng thái lưu giữa các lần mở app (Store.global: một giá trị cho cả app, nạp xong trước khi setup chạy).
export const definition = Plugin.define({
  stores: {
    /** Mốc "đã thấy model nào, lúc nào" để phát hiện model mới. baselineAt = 0 nghĩa là chưa lập mốc. */
    seen: Store.global(
      Schema.Struct({
        baselineAt: Schema.Number,
        updatedAt: Schema.Number,
        firstSeen: Schema.Record(Schema.String, Schema.Number),
      }),
      { baselineAt: 0, updatedAt: 0, firstSeen: {} },
    ),
    /** Lựa chọn hiển thị. `plan` chỉ ảnh hưởng cột "hạn mức/tháng" của từng model. */
    prefs: Store.global(Schema.Struct({ plan: Schema.String, onlyChat: Schema.Boolean }), { plan: "go", onlyChat: true }),
    /** Cảnh báo đã bật: khóa `${thước đo}:${mốc reset}` → mức (1 = vàng, 2 = đỏ). Để không nhắc lại sau khi mở lại app. */
    alerts: Store.global(Schema.Struct({ marks: Schema.Record(Schema.String, Schema.Number) }), { marks: {} }),
  },
})
