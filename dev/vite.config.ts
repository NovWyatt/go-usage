import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Trang xem thử panel ngoài OpenCode Desktop: `npm run dev`, rồi mở http://localhost:5199
export default defineConfig({
  root: here("."),
  plugins: [solid()],
  resolve: { alias: { "@opencode/plugin/gui": here("./sdk-stub.ts") } },
  server: { port: 5199, strictPort: true, fs: { allow: [here("..")] } },
})
