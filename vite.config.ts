import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // Lắng nghe trên mọi địa chỉ mạng để điện thoại cùng Wi-Fi mở được bằng IP của máy
  server: { host: true, port: 5179 },
  preview: { host: true, port: 4179 },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.spec.ts'],
  },
})
