// Cliente HTTP da API. No esboço envia o usuário de teste escolhido no seletor;
// com SSO, trocar `cabecalhosAuth()` pelo token Bearer.

const CHAVE_USUARIO_DEV = "almox.usuarioDev";

export function usuarioDevSalvo(): string | null {
  return localStorage.getItem(CHAVE_USUARIO_DEV);
}

export function salvarUsuarioDev(id: string) {
  localStorage.setItem(CHAVE_USUARIO_DEV, id);
}

function cabecalhosAuth(): Record<string, string> {
  const id = usuarioDevSalvo();
  return id ? { "X-Usuario-Dev": id } : {};
}

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string, public dados?: unknown) {
    super(mensagem);
  }
}

export async function api<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(`/api${caminho}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...cabecalhosAuth(), ...init.headers },
    });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor. Verifique a rede e tente de novo.");
  }
  const corpo = resp.headers.get("content-type")?.includes("json") ? await resp.json() : undefined;
  if (!resp.ok) {
    throw new ErroApi(resp.status, corpo?.erro ?? `Erro ${resp.status} no servidor.`, corpo);
  }
  return corpo as T;
}
