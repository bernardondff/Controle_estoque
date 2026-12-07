# Controle de Estoque — Almoxarifado de Telemetria (SCGÁS)

Esboço do sistema descrito em [CLAUDE.md](CLAUDE.md).

## Rodar localmente

Requer Node.js 22+.

```sh
npm install            # instala tudo e gera o client do Prisma
npm run db:preparar    # cria o banco SQLite e importa os 31 itens e 61 fotos de /dados
npm run dev            # API em :3333 e front em http://localhost:5173
```

No celular (mesma rede), abra o endereço "Network" que o Vite mostra no terminal.

Usuários de teste: o seletor no canto superior direito troca entre Consulta, Operador e Administrador.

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
