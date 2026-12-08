import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

/*
 * Senhas: hash scrypt com sal aleatório (node:crypto, sem dependência externa).
 * Formato gravado: scrypt$N$r$p$sal$hash (base64). A senha em si nunca é gravada.
 */
const N = 16384, R = 8, P = 1, TAMANHO = 64;

function scrypt(senha: string, sal: Buffer, opcoes: ScryptOptions): Promise<Buffer> {
  return new Promise((ok, falha) => scryptCb(senha, sal, TAMANHO, opcoes, (e, chave) => (e ? falha(e) : ok(chave))));
}

export async function gerarHash(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scrypt(senha, sal, { N, r: R, p: P });
  return ["scrypt", N, R, P, sal.toString("base64"), hash.toString("base64")].join("$");
}

// Hash de referência para gastar o mesmo tempo quando a matrícula não existe.
let hashFicticio: Promise<string> | null = null;

export async function conferirSenha(senha: string, guardado: string | null): Promise<boolean> {
  const alvo = guardado ?? (await (hashFicticio ??= gerarHash(randomBytes(12).toString("hex"))));
  const partes = alvo.split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") {
    await (hashFicticio ??= gerarHash(randomBytes(12).toString("hex")));
    return false; // ex.: "!" dos usuários de teste antigos: nunca confere
  }
  const [, n, r, p, sal, hash] = partes;
  const esperado = Buffer.from(hash, "base64");
  const obtido = await scrypt(senha, Buffer.from(sal, "base64"), { N: Number(n), r: Number(r), p: Number(p) });
  return guardado !== null && obtido.length === esperado.length && timingSafeEqual(obtido, esperado);
}

// Sem letras/números que se confundem ao ditar ou ler (0/O, 1/I/L).
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Senha provisória para o primeiro acesso, ex.: K7M4-Q9TP. */
export function gerarSenhaProvisoria(): string {
  const c = () => ALFABETO[randomInt(ALFABETO.length)];
  return Array.from({ length: 8 }, c).join("").replace(/^(.{4})/, "$1-");
}

export const SENHA_MINIMO = 8;
export const SENHA_MAXIMO = 128;

/** Regras da senha nova. Devolve a mensagem do primeiro problema, ou null se está boa. */
export function problemaNaSenhaNova(senha: string, matricula: string): string | null {
  if (senha.length < SENHA_MINIMO) return `A senha deve ter pelo menos ${SENHA_MINIMO} caracteres.`;
  if (senha.length > SENHA_MAXIMO) return `A senha deve ter no máximo ${SENHA_MAXIMO} caracteres.`;
  if (senha.trim().toUpperCase() === matricula.toUpperCase()) return "A senha não pode ser a matrícula.";
  return null;
}

/** Matrícula como é guardada: sem espaços, em maiúsculas. */
export function normalizarMatricula(m: string): string {
  return m.replace(/\s+/g, "").toUpperCase();
}
export const FORMATO_MATRICULA = /^[A-Z0-9.\-]{1,20}$/;
