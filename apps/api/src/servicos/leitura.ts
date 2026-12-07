import { buscarItem, buscarPorEtiquetaMnt } from "../repositorios/itens.js";
import { extrairCodigoAlm, normalizarEtiqueta } from "../regras/leitura.js";
import { urlFoto } from "./estoque.js";

export interface ItemLido {
  codigo: string;
  nome: string;
  categoria: "EST" | "MNT";
  ativo: boolean;
  foto: string | null;
  origem: "codigo" | "etiqueta_mnt";
}

/**
 * Resolve o texto lido de uma etiqueta: primeiro o código ALM contido nele,
 * depois o nº da etiqueta MNT. Devolve null se nenhum item corresponder.
 */
export async function resolverLeitura(conteudo: string): Promise<ItemLido | null> {
  const codigo = extrairCodigoAlm(conteudo);
  if (codigo) {
    const item = await buscarItem(codigo);
    return item ? resumo(item, "codigo") : null;
  }

  const etiqueta = normalizarEtiqueta(conteudo);
  if (!etiqueta) return null;
  const achados = await buscarPorEtiquetaMnt(etiqueta, normalizarEtiqueta);
  const escolhido = achados.find((i) => i.ativo) ?? achados[0];
  if (!escolhido) return null;
  const item = await buscarItem(escolhido.codigo);
  return item ? resumo(item, "etiqueta_mnt") : null;
}

function resumo(item: NonNullable<Awaited<ReturnType<typeof buscarItem>>>, origem: ItemLido["origem"]): ItemLido {
  return {
    codigo: item.codigo,
    nome: item.nome,
    categoria: item.categoria,
    ativo: item.ativo,
    foto: item.fotos[0] ? urlFoto(item.fotos[0].caminho) : null,
    origem,
  };
}
