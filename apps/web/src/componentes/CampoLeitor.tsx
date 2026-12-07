import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Camera, LoaderCircle, ScanLine } from "lucide-react";
import { resolverLeitura } from "../leitura/resolver";

/*
 * Campo do leitor no cabeçalho (desktop). Aceita digitação e leitor USB/Bluetooth,
 * que "digita" o código e envia Enter. Se o texto corresponde a um item
 * (código ALM ou etiqueta MNT), abre a ficha direto; senão, busca no Estoque.
 */
export function CampoLeitor() {
  const [texto, setTexto] = useState("");
  const [consultando, setConsultando] = useState(false);
  const navegar = useNavigate();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t || consultando) return;
    setConsultando(true);
    const r = await resolverLeitura(t);
    setConsultando(false);
    setTexto("");
    navegar(r.tipo === "item" ? `/itens/${r.item.codigo}` : `/?busca=${encodeURIComponent(t)}`);
  }

  return (
    <form className="leitor" role="search" onSubmit={enviar}>
      <label>
        {consultando ? <LoaderCircle className="icone gira" size={22} aria-hidden /> : <ScanLine className="icone" size={22} aria-hidden />}
        <input
          id="campo-leitor"
          type="text"
          inputMode="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Ler código ou buscar item"
          aria-label="Ler código ou buscar item"
          aria-busy={consultando}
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
