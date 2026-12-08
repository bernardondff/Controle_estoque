/*
 * Cria (ou promove) um Administrador. Uso: npm run criar-admin
 * Pergunta nome, matrícula e senha no terminal; a senha não aparece na tela.
 * Não existe usuário nem senha padrão no sistema: o primeiro administrador nasce aqui.
 */
import readline from "node:readline";
import { prisma } from "../src/repositorios/prisma.js";
import { FORMATO_MATRICULA, gerarHash, normalizarMatricula, problemaNaSenhaNova } from "../src/auth/senha.js";

const terminal = process.stdin.isTTY === true;
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal });
const linhas = rl[Symbol.asyncIterator]();

// Enquanto a senha é digitada, o eco do terminal mostra "*" no lugar de cada caractere.
let ocultar = false;
const interno = rl as unknown as { _writeToOutput: (s: string) => void };
const ecoOriginal = interno._writeToOutput.bind(rl);
interno._writeToOutput = (s: string) => {
  const quebra = s === "\r\n" || s === "\n" || s === "\r";
  ecoOriginal(ocultar && !quebra ? "*".repeat(s.length) : s);
};

async function perguntar(texto: string, oculto = false): Promise<string> {
  process.stdout.write(texto);
  ocultar = oculto;
  const { value, done } = await linhas.next();
  ocultar = false;
  if (!terminal) process.stdout.write("\n");
  if (done) throw new Error("A entrada terminou antes de responder tudo.");
  return String(value);
}

async function main() {
  console.log("Criar administrador do Almoxarifado de Telemetria\n");

  let nome = "";
  while (nome.trim().length < 2) nome = await perguntar("Nome completo: ");

  let matricula = "";
  while (!FORMATO_MATRICULA.test(matricula)) {
    matricula = normalizarMatricula(await perguntar("Matrícula: "));
    if (!FORMATO_MATRICULA.test(matricula)) console.log("  Use só letras, números, ponto ou hífen (até 20).");
  }

  const existente = await prisma.usuario.findUnique({ where: { matricula } });
  if (existente) {
    const r = await perguntar(`Já existe ${existente.nome} com a matrícula ${matricula}. Tornar Administrador e definir esta senha? (s/N) `);
    if (r.trim().toLowerCase() !== "s") return console.log("Nada foi alterado.");
  }

  let senha = "";
  for (;;) {
    senha = await perguntar("Senha (mín. 8 caracteres): ", true);
    const problema = problemaNaSenhaNova(senha, matricula);
    if (problema) {
      console.log("  " + problema);
      continue;
    }
    if ((await perguntar("Repita a senha: ", true)) !== senha) {
      console.log("  As senhas não conferem.");
      continue;
    }
    break;
  }

  const dados = {
    nome: nome.trim(), perfil: "ADMIN" as const, senhaHash: await gerarHash(senha),
    senhaProvisoria: false, ativo: true, tentativasFalhas: 0, bloqueadoAte: null,
  };
  if (existente) await prisma.usuario.update({ where: { id: existente.id }, data: dados });
  else await prisma.usuario.create({ data: { ...dados, matricula } });
  console.log(`\nPronto: ${dados.nome} (matrícula ${matricula}) é Administrador. Entre no sistema com a matrícula e a senha.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => {
    rl.close();
    void prisma.$disconnect();
  });
