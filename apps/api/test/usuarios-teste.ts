// Usuários dos testes automáticos (um por perfil). Identificados pelo cabeçalho
// X-Usuario-Teste, que só vale com NODE_ENV=test (ver src/auth/autenticacao.ts).
import { prisma } from "../src/repositorios/prisma.js";

export const USUARIOS_TESTE = [
  { id: "u-consulta", nome: "Consulta teste", matricula: "T-CONSULTA", perfil: "CONSULTA" as const },
  { id: "u-operador", nome: "Operador teste", matricula: "T-OPERADOR", perfil: "OPERADOR" as const },
  { id: "u-admin", nome: "Admin teste", matricula: "T-ADMIN", perfil: "ADMIN" as const },
];

export async function criarUsuariosTeste() {
  for (const u of USUARIOS_TESTE) {
    await prisma.usuario.upsert({
      where: { id: u.id },
      create: { ...u, senhaHash: "!", senhaProvisoria: false },
      update: {},
    });
  }
}
