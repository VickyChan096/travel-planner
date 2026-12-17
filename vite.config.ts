import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // 使用相對路徑，放在 GitHub Pages 的 /repo 名稱/ 底下也能運作
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': '/src' } }, // shadcn/ui 元件用 @/ 當開頭
  server: { port: 3000 },
});
