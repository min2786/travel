import { defineConfig } from 'vite';
// 관리자 페이지(index.html)가 데이터 탭을 열 때만 불러오는 파일 하나로 묶어요
export default defineConfig({
  define: { 'process.env.NODE_ENV': '"production"' },
  build: { outDir: '../public', emptyOutDir: false, target: 'es2022', lib: { entry: 'src/main.jsx', formats: ['iife'], name: 'DTAB', fileName: () => 'datatab.js' } },
});
