import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [vue(), tailwindcss()],
  // three 与 three/addons 必须共用同一份实例：否则开发态会打出
  // "Multiple instances of Three.js being imported"，两套实例还会各占一份内存
  resolve: {
    dedupe: ['three']
  },
  optimizeDeps: {
    // 凡是 addons 里直接 import three 的模块都要列进来一起预构建，
    // 漏一个就会多出一份 three 实例（开发态报 Multiple instances，渲染直接空白）
    include: [
      'three',
      'three/addons/environments/RoomEnvironment.js',
      'three/addons/geometries/RoundedBoxGeometry.js'
    ]
  },
  // dev 故意和离线包（双击启动脚本的 4173）用不同端口：两套 origin 就是两份
  // localStorage，调参不会污染交付数据。要对齐内容，用后台「数据备份与迁移」
  // 导出/导入，或两边各点一次 ⑥ 一键复原。
  server: {
    port: 5273,
    host: '127.0.0.1',
    // 端口被占时直接报错，不要悄悄退到 5274：换端口就换了一份 localStorage
    strictPort: true
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        // three 单独成包：它被大屏粒子、3D 检视器、成品预览、锦匣共用，
        // 混在公共 chunk 里会把那个 chunk 顶过 500 kB 的告警线。
        // three 自己就分 core 与 module 两个入口文件，顺着这个边界再拆一层，
        // 两个包各自都在告警线以内（合在一起约 580 kB，拆开各 200~400 kB）。
        manualChunks(id) {
          if (!/node_modules[\\/]three[\\/]/.test(id)) return
          if (/three[\\/]build[\\/]three\.core/.test(id)) return 'three-core'
          return 'three'
        }
      }
    }
  }
})
