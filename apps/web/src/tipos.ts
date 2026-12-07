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
