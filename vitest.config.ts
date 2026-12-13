import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Cấu hình Vitest dùng chung cho Unit Test, Integration Test giao diện và Backend Turso in-memory
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    css: false,
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
