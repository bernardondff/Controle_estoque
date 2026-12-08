export type Situacao = "ok" | "critico" | "zerado";

export interface ItemComSaldo {
  codigo: string;
  numero: number;
  nome: string;
  descricao: string | null;
  categoria: "EST" | "MNT";
  etiquetaMnt: string | null;
  estoqueMinimo: number;
  local: string | null;
  foto: string | null;
  saldo: number | null;
  situacao: Situacao | null;
}

export type TipoMovimentacao = "ENTRADA" | "SAIDA" | "INVENTARIO" | "ESTORNO";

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
