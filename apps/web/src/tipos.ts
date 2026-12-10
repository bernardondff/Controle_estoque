export type Situacao = "zerado" | "critico" | "repor" | "excesso" | "ok";
export type Alerta = "zerado" | "critico" | "repor";
export type SituacaoPedido = "pendente" | "aprovada" | "rejeitada";

export interface Almoxarifado {
  id: string;
  nome: string;
  ativo: boolean;
  unidades: number;
  reservado: number;
}

export interface SaldoLocal {
  almoxarifadoId: string;
  nome: string;
  ativo: boolean;
  saldo: number;
  reservado: number;
  disponivel: number;
}

export interface ItemComSaldo {
  codigo: string;
  numero: number;
  nome: string;
  descricao: string | null;
  categoria: "EST" | "MNT";
  etiquetaMnt: string | null;
  estoqueMinimo: number;
  pontoReposicao: number;
  estoqueMaximo: number;
  exigeAprovacao: boolean;
  local: string | null;
  foto: string | null;
  /** Do almoxarifado filtrado ou, sem filtro, o total. */
  saldo: number | null;
  saldoTotal: number | null;
  reservadoTotal: number | null;
  saldosPorAlmoxarifado: SaldoLocal[];
  situacao: Situacao | null;
}

export type TipoMovimentacao = "ENTRADA" | "SAIDA" | "TRANSFERENCIA" | "INVENTARIO" | "ESTORNO";

export interface Movimentacao {
  id: string;
  itemCodigo: string;
  tipo: TipoMovimentacao;
  quantidade: number;
  saldoAnterior: number;
  saldoPosterior: number;
  dataHora: string;
  estacao: string | null;
  os: string | null;
  motivo: string;
  observacao: string | null;
  estornoDe: string | null;
  estornada: boolean;
  usuario: { id: string; nome: string };
  almoxarifado: { id: string; nome: string };
  almoxarifadoDestino: { id: string; nome: string } | null;
  /** null = valeu direto, sem aprovação. */
  situacao: SituacaoPedido | null;
  aprovacao: {
    aprovada: boolean;
    motivoRejeicao: string | null;
    dataHora: string;
    usuario: { id: string; nome: string };
  } | null;
}

/** Resposta de POST /movimentacoes, aprovação e estorno. */
export interface RespostaSaldo {
  movimentacao: Movimentacao;
  pendente: boolean;
  saldo: number;
  saldoAlmoxarifado: number;
  disponivel: number;
  situacao: Situacao;
  alerta?: Alerta;
}

export interface PedidoNaFila extends Movimentacao {
  item: { codigo: string; nome: string; foto: string | null };
  saldoAtual: number;
  disponivel: number;
}

export interface Indicadores {
  itensEmControle: number;
  unidadesEmEstoque: number;
  noPontoReposicao: number;
  criticosOuZerados: number;
  aguardandoAprovacao: number;
}

export interface LinhaSugestao {
  codigo: string;
  nome: string;
  foto: string | null;
  saldo: number;
  estoqueMinimo: number;
  pontoReposicao: number;
  estoqueMaximo: number;
  situacao: Situacao;
  saidas90: number;
  comprar: number | null;
}

export interface MovimentoMes {
  mes: string;
  rotulo: string;
  entradas: number;
  saidas: number;
}

export interface LinhaConsumo {
  chave: string;
  rotulo: string;
  detalhe: string | null;
  foto: string | null;
  quantidade: number;
}

export interface FichaItem {
  item: Omit<ItemComSaldo, "foto"> & {
    ativo: boolean;
    fotos: { id: number; url: string; ordem: number }[];
  };
  movimentacoes: Movimentacao[];
}

export interface LinhaHistorico extends Movimentacao {
  item: { codigo: string; nome: string; foto: string | null };
}

export interface PaginaHistorico {
  movimentacoes: LinhaHistorico[];
  total: number;
  pagina: number;
  porPagina: number;
}

export interface ItemCadastro {
  codigo: string;
  nome: string;
  categoria: "EST" | "MNT";
  etiquetaMnt: string | null;
  ativo: boolean;
  foto: string | null;
  temMovimentacoes: boolean;
}

export interface FotoCadastro {
  id: number;
  url: string;
  ordem: number;
}

export type StatusOS = "ABERTA" | "EM_ANDAMENTO" | "CONCLUIDA";
export type PrioridadeOS = "ALTA" | "NORMAL" | "BAIXA";

export interface OrdemServico {
  numero: string;
  titulo: string;
  estacao: string;
  motivo: string;
  prioridade: PrioridadeOS;
  status: StatusOS;
  descricao: string | null;
  abertaEm: string;
  concluidaEm: string | null;
  responsavel: { id: string; nome: string } | null;
  pecas: number;
}

export interface ListaOS {
  ordens: OrdemServico[];
  contagem: Record<StatusOS, number>;
}

export interface FichaOS {
  os: OrdemServico;
  movimentacoes: LinhaHistorico[];
}
