// Usuários de teste do esboço: um por perfil.
// Em produção, nome/email/perfil vêm do SSO corporativo (ver autenticacao.ts).

export type Perfil = "CONSULTA" | "OPERADOR" | "ADMIN";

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
}

export const USUARIOS_TESTE: Usuario[] = [
  { id: "u-consulta", nome: "Consulta teste", email: "consulta@teste.local", perfil: "CONSULTA" },
  { id: "u-operador", nome: "Operador teste", email: "operador@teste.local", perfil: "OPERADOR" },
  { id: "u-admin", nome: "Admin teste", email: "admin@teste.local", perfil: "ADMIN" },
];
