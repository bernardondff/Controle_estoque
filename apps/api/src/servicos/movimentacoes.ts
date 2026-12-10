import { buscarAlmoxarifado } from "../repositorios/almoxarifados.js";
import { buscarItem } from "../repositorios/itens.js";
import {
  buscarMovimentacao,
  comTransacaoDoItem,
  listarPendentes,
  type MovimentacaoVista,
  type TransacaoItem,
} from "../repositorios/movimentacoes.js";
import { vale } from "../regras/aprovacao.js";
import { descricaoDoEstorno, destinoAposEstorno, impedimentoDoEstorno, saldoAposEstorno } from "../regras/estorno.js";
import { ficaPendente, type NovaMovimentacao, type Perfil } from "../regras/movimentacao.js";
import { aplicarEfeito, cabeNaAprovacao, calcularSaldos, saldoPosterior, somaSaldos, type Saldos } from "../regras/saldo.js";
import { alertaDa, situacaoDoSaldo, type Alerta, type Niveis, type Situacao } from "../regras/situacao.js";
import { urlFoto } from "./estoque.js";
import { posicoes, POSICAO_VAZIA } from "./saldos.js";

/** Resposta de uma gravação que mexeu (ou poderia mexer) no saldo. */
export interface ResultadoSaldo {
  movimentacao: MovimentacaoVista;
  pendente: boolean;
  saldo: number; // total do item, todos os almoxarifados
  saldoAlmoxarifado: number; // do almoxarifado da movimentação (origem)
  disponivel: number; // da origem, já descontadas as reservas
  situacao: Situacao;
  alerta?: Alerta;
}

export interface Insuficiente {
  saldo: number;
  reservado: number;
  disponivel: number;
}

async function montarResultado(
  t: TransacaoItem,
  movimentacao: MovimentacaoVista,
  saldos: Saldos,
  niveis: Niveis,
  pendente: boolean,
): Promise<ResultadoSaldo> {
  const origem = movimentacao.almoxarifado.id;
  const total = somaSaldos(saldos);
  const saldoAlmoxarifado = saldos.get(origem) ?? 0;
  const situacao = situacaoDoSaldo(total, niveis);
  const alerta = pendente ? undefined : alertaDa(situacao);
  return {
    movimentacao,
    pendente,
    saldo: total,
    saldoAlmoxarifado,
    disponivel: saldoAlmoxarifado - (await t.reservado(origem)),
    situacao,
    ...(alerta ? { alerta } : {}),
  };
}

/* ---------------- Nova movimentação (Operador) ---------------- */

export type ResultadoRegistro =
  | ({ tipo: "ok" } & ResultadoSaldo)
  | { tipo: "item-nao-encontrado" }
  | { tipo: "item-mnt" }
  | { tipo: "item-inativo" }
  | { tipo: "almoxarifado-invalido"; campo: "almoxarifado" | "destino"; mensagem: string }
  | ({ tipo: "saldo-insuficiente" } & Insuficiente);

async function conferirAlmoxarifado(id: string, campo: "almoxarifado" | "destino") {
  const a = await buscarAlmoxarifado(id);
  if (!a) return { tipo: "almoxarifado-invalido" as const, campo, mensagem: "Almoxarifado não encontrado." };
  if (!a.ativo) return { tipo: "almoxarifado-invalido" as const, campo, mensagem: `${a.nome} está desativado: não recebe movimentações.` };
  return null;
}

export async function registrarMovimentacao(
  dados: NovaMovimentacao,
  usuario: { id: string; perfil: Perfil },
): Promise<ResultadoRegistro> {
  const item = await buscarItem(dados.item);
  if (!item) return { tipo: "item-nao-encontrado" };
  if (item.categoria === "MNT") return { tipo: "item-mnt" }; // RN03
  if (!item.ativo) return { tipo: "item-inativo" }; // RN04

  const problema =
    (await conferirAlmoxarifado(dados.almoxarifado, "almoxarifado")) ??
    (dados.destino ? await conferirAlmoxarifado(dados.destino, "destino") : null);
  if (problema) return problema;

  const pendente = ficaPendente(dados.tipo, item.exigeAprovacao, usuario.perfil); // RN11

  return comTransacaoDoItem(item.codigo, async (t): Promise<ResultadoRegistro> => {
    const saldos = calcularSaldos(await t.efeitos());
    const estado = { saldo: saldos.get(dados.almoxarifado) ?? 0, reservado: await t.reservado(dados.almoxarifado) };
    const posterior = saldoPosterior(dados.tipo, dados.quantidade, estado); // RN01 + RN12
    if (posterior === null) return { tipo: "saldo-insuficiente", ...estado, disponivel: estado.saldo - estado.reservado };

    const movimentacao = await t.inserir({
      itemCodigo: item.codigo,
      tipo: dados.tipo,
      quantidade: dados.quantidade,
      usuarioId: usuario.id,
      almoxarifadoId: dados.almoxarifado,
      almoxarifadoDestinoId: dados.destino,
      pendente,
      // Num pedido pendente, são o que seria no momento do pedido; o efeito real fica na aprovação.
      saldoAnterior: estado.saldo,
      saldoPosterior: posterior,
      estacao: dados.estacao,
      os: dados.os,
      motivo: dados.motivo,
      observacao: dados.observacao,
    });
    if (!pendente) aplicarEfeito(saldos, efeitoDe(movimentacao));
    return { tipo: "ok", ...(await montarResultado(t, movimentacao, saldos, item, pendente)) };
  });
}

const efeitoDe = (m: MovimentacaoVista) => ({
  tipo: m.tipo,
  quantidade: m.quantidade,
  almoxarifadoId: m.almoxarifado.id,
  almoxarifadoDestinoId: m.almoxarifadoDestino?.id ?? null,
  saldoAnterior: m.saldoAnterior,
  saldoPosterior: m.saldoPosterior,
});

/* ---------------- Aprovação (Administrador) ---------------- */

export type ResultadoDecisao =
  | ({ tipo: "ok" } & ResultadoSaldo)
  | { tipo: "nao-encontrada" }
  | { tipo: "nao-pendente" }
  | { tipo: "ja-decidida" }
  | { tipo: "item-inativo" }
  | ({ tipo: "disponivel-insuficiente" } & Insuficiente);

const ehDuplicada = (e: unknown) => (e as { code?: string }).code === "P2002";

/** RN14: aprova um pedido pendente, conferindo de novo o disponível. */
export async function aprovarMovimentacao(id: string, usuarioId: string): Promise<ResultadoDecisao> {
  const pedido = await buscarMovimentacao(id);
  if (!pedido) return { tipo: "nao-encontrada" };
  if (!pedido.pendente) return { tipo: "nao-pendente" };
  if (pedido.aprovacao) return { tipo: "ja-decidida" };
  if (!pedido.item.ativo) return { tipo: "item-inativo" };
  const origem = pedido.almoxarifadoId;

  try {
    return await comTransacaoDoItem(pedido.itemCodigo, async (t): Promise<ResultadoDecisao> => {
      if (await t.decidido(id)) return { tipo: "ja-decidida" };
      const saldos = calcularSaldos(await t.efeitos());
      const estado = { saldo: saldos.get(origem) ?? 0, reservado: await t.reservado(origem) };

      let posterior: number;
      if (pedido.tipo === "INVENTARIO") {
        posterior = pedido.quantidade; // RN16: substitui o saldo daquele almoxarifado
      } else {
        if (!cabeNaAprovacao(pedido.quantidade, estado)) {
          // Disponível sem contar este pedido: é o que impede a aprovação.
          const reservadoOutros = estado.reservado - pedido.quantidade;
          return { tipo: "disponivel-insuficiente", saldo: estado.saldo, reservado: reservadoOutros, disponivel: estado.saldo - reservadoOutros };
        }
        posterior = estado.saldo - pedido.quantidade;
      }

      const movimentacao = await t.decidir({
        movimentacaoId: id, aprovada: true, usuarioId, saldoAnterior: estado.saldo, saldoPosterior: posterior,
      });
      aplicarEfeito(saldos, efeitoDe(movimentacao));
      return { tipo: "ok", ...(await montarResultado(t, movimentacao, saldos, pedido.item, false)) };
    });
  } catch (e) {
    if (ehDuplicada(e)) return { tipo: "ja-decidida" }; // duas decisões ao mesmo tempo
    throw e;
  }
}

export type ResultadoRejeicao =
  | { tipo: "ok"; movimentacao: MovimentacaoVista }
  | { tipo: "nao-encontrada" }
  | { tipo: "nao-pendente" }
  | { tipo: "ja-decidida" };

/** RF19: rejeita com motivo. O pedido deixa de reservar e nunca altera o saldo (RN13). */
export async function rejeitarMovimentacao(id: string, motivo: string, usuarioId: string): Promise<ResultadoRejeicao> {
  const pedido = await buscarMovimentacao(id);
  if (!pedido) return { tipo: "nao-encontrada" };
  if (!pedido.pendente) return { tipo: "nao-pendente" };
  if (pedido.aprovacao) return { tipo: "ja-decidida" };
  try {
    return await comTransacaoDoItem(pedido.itemCodigo, async (t): Promise<ResultadoRejeicao> => {
      if (await t.decidido(id)) return { tipo: "ja-decidida" };
      const movimentacao = await t.decidir({ movimentacaoId: id, aprovada: false, usuarioId, motivoRejeicao: motivo });
      return { tipo: "ok", movimentacao };
    });
  } catch (e) {
    if (ehDuplicada(e)) return { tipo: "ja-decidida" };
    throw e;
  }
}

export interface PedidoNaFila extends MovimentacaoVista {
  item: { codigo: string; nome: string; foto: string | null };
  /** Disponível agora no almoxarifado de origem (saída/transferência) e saldo (inventário). */
  saldoAtual: number;
  disponivel: number;
}

/** Fila da aba Aprovações, do mais antigo para o mais novo. */
export async function filaDeAprovacao(): Promise<PedidoNaFila[]> {
  const pedidos = await listarPendentes();
  const pos = await posicoes([...new Set(pedidos.map((p) => p.itemCodigo))]);
  return pedidos.map(({ item: { fotoPrincipal, ...item }, ...m }) => {
    const p = pos.get(m.itemCodigo) ?? POSICAO_VAZIA;
    const saldoAtual = p.saldos.get(m.almoxarifado.id) ?? 0;
    return {
      ...m,
      item: { ...item, foto: fotoPrincipal ? urlFoto(fotoPrincipal) : null },
      saldoAtual,
      disponivel: saldoAtual - (p.reservados.get(m.almoxarifado.id) ?? 0),
    };
  });
}

/* ---------------- Estorno (Administrador) ---------------- */

export type ResultadoEstorno =
  | ({ tipo: "ok" } & ResultadoSaldo)
  | { tipo: "nao-encontrada" }
  | { tipo: "e-estorno" }
  | { tipo: "nao-vale" }
  | { tipo: "ja-estornado" }
  | { tipo: "sem-diferenca" }
  | { tipo: "item-mnt" }
  | { tipo: "item-inativo" }
  | { tipo: "saldo-insuficiente"; saldo: number; almoxarifado: string };

export async function estornarMovimentacao(id: string, motivo: string, usuarioId: string): Promise<ResultadoEstorno> {
  const original = await buscarMovimentacao(id);
  if (!original) return { tipo: "nao-encontrada" };
  const impedimento = impedimentoDoEstorno(original, original.estornada, vale(original.pendente, original.aprovacao));
  if (impedimento) return { tipo: impedimento };
  if (original.item.categoria === "MNT") return { tipo: "item-mnt" }; // RN03 (não deveria existir)
  if (!original.item.ativo) return { tipo: "item-inativo" }; // decisão 08/12: voltar a usar antes

  try {
    return await comTransacaoDoItem(original.itemCodigo, async (t): Promise<ResultadoEstorno> => {
      const saldos = calcularSaldos(await t.efeitos());
      const origem = original.almoxarifado;
      const destino = original.almoxarifadoDestino;
      const saldoOrigem = saldos.get(origem.id) ?? 0;
      const posterior = saldoAposEstorno(original, saldoOrigem); // RN01
      if (posterior === null) return { tipo: "saldo-insuficiente", saldo: saldoOrigem, almoxarifado: origem.nome };
      if (destino) {
        const saldoDestino = saldos.get(destino.id) ?? 0;
        if (destinoAposEstorno(original.quantidade, saldoDestino) === null) {
          return { tipo: "saldo-insuficiente", saldo: saldoDestino, almoxarifado: destino.nome };
        }
      }

      const movimentacao = await t.inserir({
        itemCodigo: original.itemCodigo,
        tipo: "ESTORNO",
        quantidade: Math.abs(original.saldoPosterior - original.saldoAnterior),
        usuarioId,
        almoxarifadoId: origem.id,
        almoxarifadoDestinoId: destino?.id,
        pendente: false,
        saldoAnterior: saldoOrigem,
        saldoPosterior: posterior,
        estacao: original.estacao ?? undefined,
        os: original.os ?? undefined,
        motivo,
        observacao: descricaoDoEstorno(original),
        estornoDe: original.id,
      });
      aplicarEfeito(saldos, efeitoDe(movimentacao));
      return { tipo: "ok", ...(await montarResultado(t, movimentacao, saldos, original.item, false)) };
    });
  } catch (e) {
    // Dois estornos simultâneos do mesmo lançamento: o índice único de estorno_de barra o segundo.
    if (ehDuplicada(e)) return { tipo: "ja-estornado" };
    throw e;
  }
}
