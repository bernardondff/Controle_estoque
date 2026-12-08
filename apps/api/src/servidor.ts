import { app } from "./app.js";
import { apagarSessoesVencidas } from "./repositorios/usuarios.js";

const PORTA = Number(process.env.PORTA ?? 3333);
app.listen(PORTA, "0.0.0.0", () => {
  console.log(`API em http://localhost:${PORTA}/api`);
});

// Limpeza de sessões vencidas: ao iniciar e a cada 6 h.
const limpar = () => apagarSessoesVencidas().catch((e) => console.error("Limpeza de sessões:", e));
void limpar();
setInterval(limpar, 6 * 60 * 60 * 1000).unref();
