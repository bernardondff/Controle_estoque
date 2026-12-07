import { Link } from "react-router";
import { Logo } from "./Logo";
import { CampoLeitor } from "./CampoLeitor";
import { Relogio } from "./Relogio";
import { SeloAlertas } from "./SeloAlertas";
import { SeletorUsuario } from "./SeletorUsuario";
import { useContagemAlertas } from "../hooks/useContagemAlertas";

export function Cabecalho() {
  const alertas = useContagemAlertas();
  return (
    <header className="cab">
      <div className="cab-in">
        <Link to="/" className="marca" aria-label="Almoxarifado de Telemetria — ir para o Estoque">
          <Logo />
          <span className="produto" aria-hidden>
            Almoxarifado<small>Telemetria</small>
          </span>
        </Link>
        <CampoLeitor />
        <div className="cab-dir">
          <Relogio />
          <SeloAlertas quantidade={alertas} />
          <SeletorUsuario />
        </div>
      </div>
    </header>
  );
}
