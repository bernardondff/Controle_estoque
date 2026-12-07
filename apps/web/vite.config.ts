import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";

// HTTPS com certificado provisório (autoassinado): o celular só libera a câmera ao vivo
// em conexão segura. Na primeira visita o navegador avisa; basta continuar.
export default defineConfig({
  plugins: [react(), basicSsl({ name: "almoxarifado-dev" })],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3333" },
  },
});
