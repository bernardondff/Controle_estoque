// Cliente HTTP da API. A sessão vai no cookie httpOnly (o JavaScript não lê o token).
// Se a sessão terminar (401) ou a senha provisória precisar ser trocada, avisa a SessaoProvider.

export const EVENTO_SESSAO = "almox:sessao-mudou";

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string, public dados?: unknown) {
    super(mensagem);
  }
}

export async function api<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(`/api${caminho}`, {
      credentials: "same-origin",
      ...init,
      headers: { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor. Verifique a rede e tente de novo.");
  }
  const corpo = resp.headers.get("content-type")?.includes("json") ? await resp.json() : undefined;
  if (!resp.ok) {
    const codigo = corpo?.codigo as string | undefined;
    if (codigo === "SEM_SESSAO" || codigo === "TROCAR_SENHA") window.dispatchEvent(new Event(EVENTO_SESSAO));
    throw new ErroApi(resp.status, corpo?.erro ?? `Erro ${resp.status} no servidor.`, corpo);
  }
  return corpo as T;
}
