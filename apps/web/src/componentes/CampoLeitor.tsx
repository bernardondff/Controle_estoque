import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Camera, ScanLine } from "lucide-react";

/*
 * Campo do leitor no cabeçalho (desktop). Aceita digitação e leitor USB/Bluetooth,
 * que "digita" o código e envia Enter. A resolução do conteúdo lido
 * (GET /api/leitura/:conteudo) e a câmera entram na etapa 4.
 */
export function CampoLeitor() {
  const [texto, setTexto] = useState("");
  const navegar = useNavigate();

  function enviar(e: FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    navegar(`/?busca=${encodeURIComponent(t)}`);
    setTexto("");
  }

  return (
    <form className="leitor" role="search" onSubmit={enviar}>
      <label>
        <ScanLine className="icone" size={22} aria-hidden />
        <input
          type="text"
          inputMode="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Ler código ou buscar item"
          aria-label="Ler código ou buscar item"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <span className="dica" aria-hidden>leitor USB</span>
      </label>
      <button type="button" className="cam" onClick={() => navegar("/ler")}>
        <Camera className="icone" size={22} aria-hidden />
        Câmera
      </button>
    </form>
  );
}
