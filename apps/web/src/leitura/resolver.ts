import { api, ErroApi } from "../api";

export interface ItemLido {
  codigo: string;
  nome: string;
  categoria: "EST" | "MNT";
  ativo: boolean;
  foto: string | null;
  origem: "codigo" | "etiqueta_mnt";
}

export type ResultadoLeitura =
  | { tipo: "item"; item: ItemLido }
  | { tipo: "nao-encontrado"; lido: string }
  | { tipo: "erro"; mensagem: string };

/** GET /api/leitura/:conteudo — resolve o texto lido em um item. */
export async function resolverLeitura(texto: string): Promise<ResultadoLeitura> {
  const lido = texto.trim();
  try {
    const item = await api<ItemLido>(`/leitura/${encodeURIComponent(lido)}`);
    return { tipo: "item", item };
  } catch (e) {
    if (e instanceof ErroApi && e.status === 404) return { tipo: "nao-encontrado", lido };
    return { tipo: "erro", mensagem: e instanceof Error ? e.message : "Erro ao consultar o código." };
  }
}
