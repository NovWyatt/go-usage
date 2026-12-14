import { defineConfig } from "vite"
import { gui } from "@opencode/plugin/gui/vite"

// Đóng gói src/gui.tsx thành dist/gui-experimental.cjs (một file CommonJS duy nhất, đúng yêu cầu của OpenCode Desktop).
export default defineConfig({ plugins: [gui()] })
