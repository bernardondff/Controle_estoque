import { Link } from "react-router";
import { Logo } from "./Logo";
import { CampoLeitor } from "./CampoLeitor";
import { Relogio } from "./Relogio";
import { SeloAlertas } from "./SeloAlertas";
import { MenuUsuario } from "./MenuUsuario";
import { useIndicadores } from "../indicadores";

export function Cabecalho() {
  const alertas = useIndicadores()?.criticosOuZerados ?? 0;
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
          <MenuUsuario />
        </div>
      </div>
    </header>
  );
}
