import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  // フォントはCSSへ埋め込み、1ファイル版でも通信なしで表示できるようにする
  build: { target: 'es2020', assetsInlineLimit: 200_000, modulePreload: false },
  test: { include: ['tests/*.test.ts'], testTimeout: 60_000 },
});
