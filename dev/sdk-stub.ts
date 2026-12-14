// Chỉ dùng cho trang xem thử (npm run dev): thay @opencode/plugin/gui, thứ mà trong OpenCode Desktop do app cung cấp.
let current: unknown
export const setMockCtx = (ctx: unknown) => void (current = ctx)
export const usePlugin = () => current
