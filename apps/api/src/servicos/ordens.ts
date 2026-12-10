import {
  buscarOS, contarPorStatus, criarOS, gravarStatus, listarOS, movimentacoesDaOS, pecasPorOS, type OSVista,
} from "../repositorios/ordens.js";
import { correspondeBusca } from "../regras/busca.js";
import { compararOS, normalizarNumeroOS, podeMudarStatus, type FiltrosOS, type NovaOS, type StatusOS } from "../regras/ordens.js";
import { urlFoto } from "./estoque.js";

export interface OSResumo extends OSVista {
  pecas: number; // peças retiradas para a OS (saídas que valem, não estornadas)
}

export async function consultarOS(f: FiltrosOS): Promise<{ ordens: OSResumo[]; contagem: Record<StatusOS, number> }> {
  const [todas, contagem] = await Promise.all([listarOS(f.status), contarPorStatus()]);
  const filtradas = f.busca
    ? todas.filter((o) => correspondeBusca(f.busca!, [o.numero, o.titulo, o.estacao, o.motivo, o.responsavel?.nome]))
    : todas;
  const pecas = await pecasPorOS(filtradas.map((o) => o.numero));
  return {
    ordens: filtradas.sort(compararOS).map((o) => ({ ...o, pecas: pecas.get(o.numero) ?? 0 })),
    contagem,
  };
}

export async function fichaOS(numeroTexto: string) {
  const numero = normalizarNumeroOS(numeroTexto);
  const os = await buscarOS(numero);
  if (!os) return null;
  const movs = await movimentacoesDaOS(numero);
  // Só saídas que valem: pedido pendente ou rejeitado não conta (RN13).
  const pecas = movs
    .filter((m) => m.tipo === "SAIDA" && !m.estornada && (m.situacao === null || m.situacao === "aprovada"))
    .reduce((s, m) => s + m.quantidade, 0);
  return {
    os: { ...os, pecas },
    movimentacoes: movs.map(({ item: { fotoPrincipal, ...item }, ...m }) => ({
      ...m,
      item: { ...item, foto: fotoPrincipal ? urlFoto(fotoPrincipal) : null },
    })),
  };
}

export type ResultadoCriarOS = { tipo: "ok"; os: OSResumo } | { tipo: "duplicada" };

export async function abrirOS(dados: NovaOS, usuarioId: string): Promise<ResultadoCriarOS> {
  const os = await criarOS(dados, usuarioId);
  return os ? { tipo: "ok", os: { ...os, pecas: 0 } } : { tipo: "duplicada" };
}

export type ResultadoStatus =
  | { tipo: "ok"; os: OSVista }
  | { tipo: "nao-encontrada" }
  | { tipo: "transicao-invalida"; atual: StatusOS };

export async function mudarStatusOS(numeroTexto: string, status: StatusOS): Promise<ResultadoStatus> {
  const numero = normalizarNumeroOS(numeroTexto);
  const os = await buscarOS(numero);
  if (!os) return { tipo: "nao-encontrada" };
  if (os.status === status) return { tipo: "ok", os };
  if (!podeMudarStatus(os.status, status)) return { tipo: "transicao-invalida", atual: os.status };
  return { tipo: "ok", os: await gravarStatus(numero, status) };
}
