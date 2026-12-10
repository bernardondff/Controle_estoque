/*
 * Simulação de ordens de serviço, para ver a barra lateral de OS com dados.
 *
 *   npm run simular-os                 cria as OS simuladas que faltam
 *   npm run simular-os -- --com-saidas também registra saídas de peças para algumas delas,
 *                                      pelas regras normais (só onde há saldo; nunca deixa negativo)
 *   npm run simular-os -- --limpar     apaga as OS simuladas (as saídas, se houver, ficam: são imutáveis)
 *
 * As OS ficam marcadas como `simulada`. Estações e números são fictícios: a lista oficial
 * de estações ainda não existe (CLAUDE.md §14).
 */
import { prisma } from "../src/repositorios/prisma.js";
import { registrarMovimentacao } from "../src/servicos/movimentacoes.js";
import { posicoes } from "../src/servicos/saldos.js";
import type { PrioridadeOS, StatusOS } from "../src/regras/ordens.js";

const HORA = 3600 * 1000;
const DIA = 24 * HORA;

interface OSSimulada {
  numero: string;
  titulo: string;
  estacao: string;
  motivo: string;
  prioridade: PrioridadeOS;
  status: StatusOS;
  descricao?: string;
  diasAtras: number;
  pecas?: { qtd: number }[]; // quantas saídas tentar (itens escolhidos entre os que têm saldo)
}

const OS: OSSimulada[] = [
  { numero: "OS-2026-0471", titulo: "Leitura de pressão travada", estacao: "ERP-112 Joinville Norte", motivo: "Manutenção corretiva", prioridade: "ALTA", status: "ABERTA", diasAtras: 0.1, descricao: "Cliente informou leitura constante há 2 dias no SCADA." },
  { numero: "OS-2026-0470", titulo: "Rádio sem comunicação", estacao: "ERP-087 Blumenau Centro", motivo: "Manutenção corretiva", prioridade: "ALTA", status: "EM_ANDAMENTO", diasAtras: 0.6, pecas: [{ qtd: 1 }] },
  { numero: "OS-2026-0468", titulo: "Troca de bateria da RTU", estacao: "ERP-031 Itajaí Porto", motivo: "Substituição / troca", prioridade: "NORMAL", status: "ABERTA", diasAtras: 1.2 },
  { numero: "OS-2026-0466", titulo: "Preventiva semestral do painel", estacao: "ERP-204 Criciúma", motivo: "Manutenção preventiva", prioridade: "NORMAL", status: "EM_ANDAMENTO", diasAtras: 2, pecas: [{ qtd: 2 }, { qtd: 1 }] },
  { numero: "OS-2026-0463", titulo: "Instalação de telemetria — cliente industrial", estacao: "CLI-5520 Jaraguá do Sul", motivo: "Instalação nova", prioridade: "NORMAL", status: "ABERTA", diasAtras: 3, descricao: "Kit completo: sensor, DPS, fonte 13,8 V e antena." },
  { numero: "OS-2026-0459", titulo: "Isolador danificado por descarga", estacao: "ERP-150 Tubarão", motivo: "Manutenção corretiva", prioridade: "ALTA", status: "CONCLUIDA", diasAtras: 5, pecas: [{ qtd: 1 }] },
  { numero: "OS-2026-0455", titulo: "Antena com conector oxidado", estacao: "ERP-019 Florianópolis Continente", motivo: "Substituição / troca", prioridade: "BAIXA", status: "ABERTA", diasAtras: 6 },
  { numero: "OS-2026-0451", titulo: "Sensor enviado para calibração", estacao: "ERP-112 Joinville Norte", motivo: "Envio para conserto / garantia", prioridade: "BAIXA", status: "CONCLUIDA", diasAtras: 9 },
  { numero: "OS-2026-0447", titulo: "Preventiva trimestral", estacao: "ERP-076 Brusque", motivo: "Manutenção preventiva", prioridade: "NORMAL", status: "CONCLUIDA", diasAtras: 12, pecas: [{ qtd: 1 }] },
  { numero: "OS-2026-0442", titulo: "Relé de interface queimado", estacao: "ERP-204 Criciúma", motivo: "Manutenção corretiva", prioridade: "NORMAL", status: "CONCLUIDA", diasAtras: 15 },
];

async function limpar() {
  const { count } = await prisma.ordemServico.deleteMany({ where: { simulada: true } });
  console.log(`${count} OS simuladas apagadas.`);
}

async function criar(comSaidas: boolean) {
  const responsavel = await prisma.usuario.findFirst({ where: { ativo: true }, orderBy: { criadoEm: "asc" }, select: { id: true, nome: true, perfil: true } });
  if (!responsavel) throw new Error('Nenhum usuário no banco. Crie o administrador com "npm run criar-admin".');

  const agora = Date.now();
  let novas = 0;
  for (const o of OS) {
    if (await prisma.ordemServico.findUnique({ where: { numero: o.numero }, select: { numero: true } })) continue;
    const abertaEm = new Date(agora - o.diasAtras * DIA);
    await prisma.ordemServico.create({
      data: {
        numero: o.numero, titulo: o.titulo, estacao: o.estacao, motivo: o.motivo, prioridade: o.prioridade,
        status: o.status, descricao: o.descricao, responsavelId: responsavel.id, simulada: true, abertaEm,
        concluidaEm: o.status === "CONCLUIDA" ? new Date(abertaEm.getTime() + 20 * HORA) : null,
      },
    });
    novas++;
  }
  console.log(`${novas} OS simuladas criadas (${OS.length - novas} já existiam). Responsável: ${responsavel.nome}.`);
  if (comSaidas) await registrarSaidas(responsavel);
}

async function registrarSaidas(usuario: { id: string; perfil: "CONSULTA" | "OPERADOR" | "ADMIN" }) {
  // Itens de estoque com saldo disponível no almoxarifado central, do maior para o menor.
  const pos = await posicoes();
  const itens = await prisma.item.findMany({ where: { categoria: "EST", ativo: true }, select: { codigo: true, nome: true } });
  const comSaldo: { codigo: string; nome: string; saldo: number }[] = [];
  for (const i of itens) {
    const p = pos.get(i.codigo);
    const disponivel = (p?.saldos.get("central") ?? 0) - (p?.reservados.get("central") ?? 0);
    if (disponivel > 0) comSaldo.push({ ...i, saldo: disponivel });
  }
  comSaldo.sort((a, b) => b.saldo - a.saldo);
  if (!comSaldo.length) {
    console.log("Nenhum item com saldo: faça um inventário ou entrada antes para simular saídas.");
    return;
  }

  let feitas = 0;
  let k = 0;
  for (const o of OS) {
    if (!o.pecas) continue;
    const ja = await prisma.movimentacao.count({ where: { os: o.numero, tipo: "SAIDA" } });
    if (ja) continue; // não repete as saídas ao rodar de novo
    for (const p of o.pecas) {
      const item = comSaldo[k++ % comSaldo.length];
      if (item.saldo < p.qtd) continue;
      const r = await registrarMovimentacao(
        { item: item.codigo, tipo: "SAIDA", quantidade: p.qtd, almoxarifado: "central", destino: undefined, estacao: o.estacao, os: o.numero, motivo: o.motivo as never, observacao: "Simulação de OS" },
        usuario,
      );
      if (r.tipo === "ok") {
        item.saldo = r.disponivel;
        feitas++;
        console.log(`  saída ${p.qtd} × ${item.nome} (${item.codigo}) → ${o.numero}`);
      }
    }
  }
  console.log(`${feitas} saídas simuladas registradas.`);
}

const args = process.argv.slice(2);
(args.includes("--limpar") ? limpar() : criar(args.includes("--com-saidas")))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
