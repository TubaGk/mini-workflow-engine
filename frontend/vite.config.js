import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Backend (Spring Boot, EngineApplication) tarafında herhangi bir CORS yapılandırması
// (@CrossOrigin, CorsConfigurationSource vb.) bulunmuyor. Bu yüzden bu arayüzü backend
// koduna dokunmadan çalıştırabilmek için istekleri dev server üzerinden proxy'liyoruz:
// tarayıcı her zaman http://localhost:5173'e istek atar (same-origin), Vite bu isteği
// arka planda http://localhost:8080'e yönlendirir. Böylece CORS hiç devreye girmiyor.
//
// NOT: Bu proxy sadece `npm run dev` (geliştirme) için geçerlidir. Bu arayüzü prod'a
// alacaksan (ör. `npm run build` çıktısını ayrı bir sunucudan servis edeceksen) backend'e
// gerçek bir CORS yapılandırması eklemen gerekir.
//const BACKEND_URL = 'http://localhost:8080'
const BACKEND_URL = 'http://127.0.0.1:8080'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/definitions': BACKEND_URL,
      '/instances': BACKEND_URL,
      '/tasks': BACKEND_URL,
      '/api': BACKEND_URL,
    },
  },
})
