import { defineConfig } from 'vite'; import react from '@vitejs/plugin-react'; import tailwindcss from '@tailwindcss/vite'; import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({plugins:[react(),tailwindcss(),VitePWA({registerType:'autoUpdate',includeAssets:['favicon.svg'],manifest:{name:'Paletas POS',short_name:'Paletas POS',theme_color:'#f7f7f2',background_color:'#f7f7f2',display:'standalone',start_url:'/',icons:[{src:'/icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}]},workbox:{globPatterns:['**/*.{html,js,css,jpeg,svg}'],navigateFallback:'/index.html'}})]});

