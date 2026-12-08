import { useNavigate } from "react-router";
import { useAvisar } from "../avisos";
import { FormSenhaNova } from "./Acesso";
import { useSessao } from "../sessao";

export function TrocarSenha() {
  const { usuario } = useSessao();
  const avisar = useAvisar();
  const navegar = useNavigate();
  if (!usuario) return null;
  return (
    <div className="tela-estreita">
      <h1 className="tela-titulo">Trocar senha</h1>
      <p className="tela-sub">Ao salvar, você continua conectado aqui e sai dos outros aparelhos.</p>
      <div className="cartao-simples">
        <FormSenhaNova
          usuario={usuario}
          pedirAtual
          aoConcluir={() => {
            avisar({ tipo: "sucesso", titulo: "Senha alterada", texto: "Use a nova senha no próximo acesso." });
            navegar("/");
          }}
        />
      </div>
    </div>
  );
}
