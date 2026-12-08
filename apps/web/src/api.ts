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

/**
 * Envia um arquivo (multipart, campo "foto") informando o progresso de 0 a 1.
 * Usa XMLHttpRequest porque o fetch não informa o progresso do envio.
 */
export function enviarArquivo<T>(caminho: string, arquivo: Blob, aoProgresso?: (fracao: number) => void): Promise<T> {
  return new Promise((resolver, rejeitar) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api${caminho}`);
    xhr.withCredentials = true;
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => e.lengthComputable && aoProgresso?.(e.loaded / e.total);
    xhr.onerror = () => rejeitar(new ErroApi(0, "Sem conexão com o servidor. Verifique a rede e tente de novo."));
    xhr.onload = () => {
      const corpo = xhr.response as { erro?: string; codigo?: string } | null;
      if (xhr.status >= 200 && xhr.status < 300) return resolver(corpo as T);
      if (corpo?.codigo === "SEM_SESSAO" || corpo?.codigo === "TROCAR_SENHA") window.dispatchEvent(new Event(EVENTO_SESSAO));
      rejeitar(new ErroApi(xhr.status, corpo?.erro ?? `Erro ${xhr.status} ao enviar a foto.`, corpo));
    };
    const form = new FormData();
    form.append("foto", arquivo, arquivo instanceof File ? arquivo.name : "foto.jpg");
    xhr.send(form);
  });
}
