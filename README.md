# Controle de Estoque — Almoxarifado de Telemetria (SCGÁS)

Esboço do sistema descrito em [CLAUDE.md](CLAUDE.md).

## Rodar localmente

Requer Node.js 22+.

```sh
npm install            # instala tudo e gera o client do Prisma
npm run db:preparar    # cria o banco SQLite e importa os 31 itens e 61 fotos de /dados
npm run criar-admin    # cria o primeiro Administrador (pergunta nome, matrícula e senha)
npm run dev            # API em :3333 e front em https://localhost:5173
```

No celular (mesma rede), abra o endereço "Network" que o Vite mostra no terminal (https://…:5173).

O servidor de teste usa HTTPS com certificado provisório (autoassinado), porque o celular só
libera a câmera ao vivo em conexão segura. Na primeira visita o navegador mostra um aviso de
conexão não segura: toque em "Avançado" › "Continuar". Em produção, o certificado será o da empresa.

## Acesso

Cada pessoa entra com **matrícula e senha**. Não existe usuário nem senha padrão:

1. `npm run criar-admin` cria o primeiro Administrador (a senha não aparece no terminal).
2. Esse Administrador entra no sistema e, em **Usuários**, cria as outras pessoas com o perfil
   Consulta, Operador ou Administrador. O sistema mostra uma senha provisória uma única vez.
3. No primeiro acesso, a pessoa cria a própria senha (mínimo de 8 caracteres, diferente da matrícula).

Regras: 5 senhas erradas seguidas bloqueiam a matrícula por 15 minutos (o Administrador pode
desbloquear redefinindo a senha). "Manter conectado neste aparelho" vale 30 dias; sem marcar, a
sessão termina ao fechar o navegador. Usuários nunca são apagados, só desativados.

## Outros comandos

| Comando | O que faz |
| --- | --- |
| `npm test` | testes da API (regras e integração, em banco temporário) |
| `npm run typecheck` | checagem de tipos da API e do front |
| `npm run db:seed -w apps/api` | reimporta itens e fotos (não apaga movimentações) |

## Estrutura

```
apps/web     front-end (React + Vite)
apps/api     back-end (Express + Prisma): src/rotas, src/regras, src/repositorios, src/servicos
dados        itens.json e fotos originais (fonte do seed)
docs         propostas de layout aprovadas
```
