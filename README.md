# go-usage — xem mức dùng gói OpenCode Go ngay trong máy

Không cần lên web nữa. Hai cách xem, dùng chung một lõi:

| Cách | Xem được gì |
| --- | --- |
| **Panel trong OpenCode Desktop** (plugin GUI) | Thanh 5 giờ / tuần / tháng + thời gian reset, danh sách model của gói Go kèm hạn mức từng model, nhãn **MỚI**, toast khi sắp hết hạn mức hoặc khi có model mới, chip trên thanh tiêu đề |
| **CLI `go-usage`** (terminal) | Cùng số liệu dạng bảng, `--models` để xem đủ model, `--json` cho script |

## Nguồn dữ liệu (không cần dán khóa API)

- **Mức dùng**: server của OpenCode đang chạy trên máy có sẵn `GET /api/experimental/usage/limits`, trả `go.rolling / weekly / monthly` cho workspace bạn đã đăng nhập (`/connect` → OpenCode). Panel gọi qua `ctx.client`, CLI gọi qua `Service.discover()`. Không đụng tới khóa hay cookie nào.
- **Dự phòng cho CLI** khi OpenCode không chạy: đặt biến môi trường `OPENCODE_API_KEY` (khóa cá nhân tạo ở *Account › Personal API keys*) để gọi API chính thức `GET https://opencode.ai/inference/go/v1/usage`.
- **Model của gói Go**: `GET https://opencode.ai/inference/go/v1/models` (công khai, không cần khóa).

## Cài vào OpenCode Desktop

```powershell
cd D:\Code\plugin_opencode
npm install
npm run build        # tạo dist/gui-experimental.cjs
```

Rồi thêm vào `C:\Users\Wyatt\.config\opencode\opencode.json`:

```jsonc
{
  "plugins": ["D:/Code/plugin_opencode"]
}
```

Mở lại OpenCode Desktop. Panel có ở: menu **+** của vùng bên phiên → *OpenCode Go*, bảng lệnh → *Mở mức dùng OpenCode Go*, hoặc gõ `/go` ở ô soạn. Sửa mã thì chạy `npm run watch`; mỗi lần build lại, panel tự nạp lại.

## CLI

```powershell
.\go-usage.cmd              # mức dùng + model mới
.\go-usage.cmd --models     # thêm bảng đầy đủ các model
.\go-usage.cmd --plan go-plus --models   # hạn mức từng model theo gói Plus
.\go-usage.cmd --json
```

Mốc "model nào đã thấy" lưu ở `.state/go-models-seen.json` (xoá bằng `--reset-seen`).

## Cách tính "model mới"

Một model là **mới** nếu ngày phát hành ≤ 14 ngày, hoặc plugin lần đầu thấy nó ≤ 7 ngày. Lần chạy đầu chỉ lập mốc (không báo cả danh mục là "mới"); các lần sau, model xuất hiện thêm sẽ bật toast / dòng ★ trong CLI, model biến mất được ghi nhận là "rời khỏi gói Go".

## Gói của bạn

API không cho biết bạn đang ở Go, Go Plus hay Go Teams. Chọn gói bằng nút *Go / Plus / Teams* trong panel (hoặc `--plan`): chỉ ảnh hưởng cột "hạn mức/tháng" của từng model, không ảnh hưởng ba thanh mức dùng.

## Mức cảnh báo

`src/core/severity.ts` quyết định màu xanh/vàng/đỏ và lúc bật toast cảnh báo, **theo nhịp dùng** thay vì ngưỡng cố định. Với mỗi cửa sổ, plugin ước lượng mức dùng lúc hết cửa sổ (`percent ÷ phần thời gian đã trôi`) rồi hỏi: với tốc độ này có hết hạn mức trước giờ reset không?

| Mức | Khi nào |
| --- | --- |
| 🔴 đỏ | Đã chạm hạn mức; hoặc sẽ hết trước giờ reset **và** (đã dùng ≥ 90% hoặc ước lượng ≥ 150%) |
| 🟡 vàng | Sẽ hết trước giờ reset, hoặc đã dùng ≥ 80% |
| 🟢 xanh | Còn lại |

Ví dụ: tuần 97% còn 4 ngày là đỏ, nhưng tuần 97% khi 3 giờ nữa reset chỉ là vàng. Chưa ngoại suy khi cửa sổ mới trôi < 10% thời gian hoặc mức dùng < 25% (tránh cảnh báo nhiễu đầu cửa sổ). Chỉnh các hằng số ở đầu file nếu muốn nhạy hơn hoặc êm hơn.

## Phát triển

```powershell
npm test             # 14 test: lõi + smoke test nạp bundle với OpenCode đang chạy
npm run typecheck
npm run dev          # trang xem thử panel ở http://localhost:5199 (?demo=ok|warn|limited)
```

Plugin GUI của OpenCode còn ở dạng thử nghiệm (`./gui-experimental`) và có thể đổi giữa các bản; mã đang đối chiếu với `@opencode/plugin` 2.4.3, đúng bản của OpenCode Desktop trên máy này.
