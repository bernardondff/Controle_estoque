# Controle de Estoque — Almoxarifado de Telemetria (SCGÁS)

Sistema web para controlar as peças de reposição da telemetria: **quanto há de cada item, onde está,
quem movimentou, para onde foi e quando repor**. Substitui a planilha e o HTML antigo, que guardava
o saldo só no navegador de quem usava.

Funciona no **celular, no tablet e no computador**, pelo navegador. Não precisa instalar aplicativo.

> Esta versão é um **esboço** para validar com a equipe. A plataforma definitiva ainda depende da
> aprovação da TI. A descrição completa do projeto está em [CLAUDE.md](CLAUDE.md).

---

## Sumário

1. [O que o sistema já faz](#1-o-que-o-sistema-já-faz)
2. [Quem pode fazer o quê](#2-quem-pode-fazer-o-quê)
3. [Instalar e ligar o sistema](#3-instalar-e-ligar-o-sistema)
4. [Primeiro acesso](#4-primeiro-acesso)
5. [Usar no dia a dia](#5-usar-no-dia-a-dia)
6. [Regras que o sistema garante](#6-regras-que-o-sistema-garante)
7. [Problemas comuns](#7-problemas-comuns)
8. [O que ainda vai ser feito](#8-o-que-ainda-vai-ser-feito)
9. [Para quem vai mexer no código](#9-para-quem-vai-mexer-no-código)

---

## 1. O que o sistema já faz

| Tela | O que tem |
| --- | --- |
| **Estoque** | Todos os itens com foto, código, saldo e situação (OK, Crítico, Zerado). Filtro "Críticos e zerados". Busca por nome ou código. Vista em cartões ou em tabela. Botão **Exportar saldo** (planilha para o Excel). |
| **Ficha do item** | Fotos (toque para ampliar), saldo, mínimo, local e as últimas movimentações. Formulário de **Saída**, **Entrada** e **Inventário**. |
| **Ler código** | Lê o QR Code ou o código de barras da etiqueta pela câmera, por uma foto ou por leitor USB/Bluetooth, e abre a ficha do item na hora. |
| **Movimentações** | Histórico completo com filtros por período, tipo, item, estação, OS/NF e usuário. Botão **Exportar CSV** com o que está filtrado. Tocar numa linha mostra o detalhe; o Administrador pode **estornar** dali. |
| **Catálogo MNT** | Itens controlados no Oracle (TDL, bateria, controlador de carga) com foto, código ALM e etiqueta MNT, só para identificação. Busca por nome, código ou etiqueta. |
| **Cadastro** (Administrador) | Novo item com o próximo código ALM; edição de nome, descrição, categoria, mínimo, local e etiqueta MNT; envio de fotos; "fora de uso". Pensado primeiro para o tablet. |
| **Imprimir etiquetas** (Administrador) | PDF em folha A4 com 14 etiquetas de 99 × 38 mm: QR Code, código de barras, nome e código. Escolhe quantas de cada item e aproveita folha já usada. |
| **Usuários** (Administrador) | Criar pessoas, mudar o perfil, redefinir a senha e desativar. |

O selo vermelho no topo mostra quantos itens estão críticos ou zerados. O saldo se atualiza sozinho
em todos os aparelhos em poucos segundos.

## 2. Quem pode fazer o quê

Os perfis são cumulativos: cada um pode tudo o que o anterior pode, e mais um pouco.

| Perfil | Para quem | Pode |
| --- | --- | --- |
| **Consulta** | Técnicos de campo, supervisão | Ver saldo, fotos e histórico; ler códigos; exportar para o Excel |
| **Operador** | Almoxarifes, técnicos autorizados | Tudo acima + registrar **saída, entrada e inventário** |
| **Administrador** | Responsável pelo almoxarifado | Tudo acima + **cadastro de itens**, fotos, mínimos, **etiquetas**, **estornos** e **usuários** |

A tela esconde os botões que o perfil não pode usar, e o servidor confere de novo a cada pedido.

## 3. Instalar e ligar o sistema

Faça isso uma vez, no computador que vai servir o sistema.

### O que precisa estar instalado

- **Node.js 22 ou mais novo** — baixe em <https://nodejs.org> (versão "LTS").
- **Git** — para baixar o projeto (<https://git-scm.com>).

### Passo a passo

Abra o terminal (no Windows: *PowerShell* ou *Git Bash*) e rode, um comando por vez:

```sh
git clone https://github.com/bernardondff/Controle_estoque.git
cd Controle_estoque
npm install            # baixa as bibliotecas (alguns minutos na primeira vez)
npm run db:preparar    # cria o banco e importa os 31 itens e as 61 fotos
npm run criar-admin    # cria o primeiro Administrador (pede nome, matrícula e senha)
npm run dev            # liga o sistema
```

Quando aparecer `Local: https://localhost:5173`, o sistema está no ar.
Abra esse endereço no navegador do próprio computador.

Para desligar, volte ao terminal e aperte **Ctrl + C**. Para ligar de novo outro dia, basta
`npm run dev` dentro da pasta do projeto.

### Abrir no celular ou no tablet

1. O aparelho precisa estar **na mesma rede** (Wi-Fi) que o computador.
2. No terminal, procure a linha `Network: https://…:5173` (por exemplo, `https://10.0.0.25:5173`).
3. Digite esse endereço no navegador do celular ou do tablet.
4. Na primeira vez aparece um aviso de "conexão não segura". Toque em **Avançado → Continuar**.
   O aviso aparece porque o certificado de teste é provisório. Na versão oficial será o
   certificado da empresa e o aviso some.

Dica: adicione o endereço à tela inicial do aparelho ("Adicionar à tela de início") para abrir como
se fosse um aplicativo.

## 4. Primeiro acesso

Não existe usuário nem senha padrão.

1. O comando `npm run criar-admin` cria o **primeiro Administrador**. A senha não aparece enquanto
   é digitada.
2. Esse Administrador entra no sistema, abre **Usuários** e cria as outras pessoas, escolhendo o
   perfil de cada uma.
3. O sistema mostra uma **senha provisória**, uma única vez. Entregue-a à pessoa.
4. No primeiro acesso, a pessoa cria a própria senha (mínimo de 8 caracteres, diferente da matrícula).

## 5. Usar no dia a dia

### Registrar uma saída (o caso mais comum)

1. Toque em **Ler código** (botão redondo no meio da barra de baixo) e aponte a câmera para a
   etiqueta. Sem etiqueta? Busque pelo nome em **Estoque**.
2. A ficha do item abre com **Saída** já selecionada.
3. Informe a quantidade, a **estação/cliente**, o **nº da OS ou chamado** e o **motivo**.
4. Confira a foto e o código do item e toque em **Registrar saída**.

Se a saída deixar o item no mínimo ou zerado, aparece um aviso e o selo do topo é atualizado.

### Registrar uma entrada

Na ficha do item, escolha **Entrada** e informe quantidade, origem/fornecedor, NF ou OS e motivo.

### Fazer inventário (contagem)

Na ficha do item, escolha **Inventário** e digite a quantidade contada na prateleira. O saldo
passa a ser o número contado, e a diferença fica registrada no histórico.

O saldo inicial de cada item também entra por aqui: todos os itens começam com saldo 0.

### Consultar o histórico

Abra **Movimentações**. Por padrão aparecem os **últimos 7 dias**. Dá para filtrar por:

- **Período:** hoje, 7 dias, 30 dias, tudo ou datas escolhidas;
- **Tipo:** saída, entrada, inventário ou estorno;
- **Item** (nome ou código), **estação/cliente**, **nº da OS ou NF** e **usuário**.

Como ler a coluna de quantidade:

| Mostra | Significa |
| --- | --- |
| **−2** | saíram 2 peças |
| **+5** | entraram 5 peças |
| **=7** · dif. −1 | inventário: foram contadas 7 peças, uma a menos do que o sistema tinha |

No celular, o botão **Filtros** abre os filtros por baixo da tela. O endereço da página guarda os
filtros, então dá para salvar ou mandar o link de uma consulta. Na ficha do item,
**Ver histórico completo** abre o histórico só daquele item.

### Exportar para o Excel

- **Estoque → Exportar saldo**: uma linha por item, com saldo, mínimo e situação.
- **Movimentações → Exportar CSV**: as movimentações **com os filtros que estão aplicados**.

O arquivo abre direto no Excel com dois cliques, com os acentos certos. As datas vêm no formato
dd/mm/aaaa HH:mm, no horário de Brasília.

### Cadastrar um item novo (Administrador)

1. Abra **Cadastro → Novo item**. O sistema já mostra o próximo código ALM (ele nunca é reutilizado).
2. Digite o nome como está na peça. Se já existir um item com nome parecido, o sistema mostra a
   foto e o código dele, para você conferir se não é o mesmo.
3. Escolha a categoria: **Estoque (EST)**, com mínimo e local, ou **MNT**, com o nº da etiqueta do Oracle.
4. Adicione as fotos (câmera ou galeria, várias de uma vez, até 8). A primeira é a **principal**:
   aparece na lista e nas confirmações. As fotos são reduzidas automaticamente.
5. Toque em **Cadastrar item**. Depois, use **Registrar inventário** para lançar o saldo inicial.

### Imprimir etiquetas (Administrador)

1. Abra **Cadastro → Etiquetas** (ícone de impressora). Na edição de um item e no fim do cadastro há
   o atalho **Imprimir etiqueta**, que já chega com o item marcado.
2. Marque os itens e ajuste quantas etiquetas de cada um. **Só marcados** mostra apenas os escolhidos.
3. **Folha já usada?** Na prévia da folha, toque na primeira etiqueta livre: as anteriores saem em branco.
4. Toque em **Gerar PDF**. O PDF abre numa aba nova; imprima em **tamanho real (100%)**, sem
   "ajustar à página", na folha de etiquetas de 99,1 × 38,1 mm (14 por folha).

O QR Code e o código de barras levam só o código ALM, que é o que a leitura do sistema reconhece.
Itens MNT saem com a marca **MNT · ORACLE**.

### Estornar um lançamento errado (Administrador)

1. Em **Movimentações**, toque na linha do lançamento e depois em **Estornar…**.
2. Confira o efeito no saldo (por exemplo, **3 → 4**) e escreva o motivo (há atalhos para os mais comuns).
3. Toque em **Estornar saída** (ou entrada, ou inventário).

O estorno desfaz a variação que o lançamento causou, aplicada ao **saldo de agora**. O original
continua no histórico, riscado e marcado como **estornada**. Não dá para estornar duas vezes, nem
estornar um estorno, nem estornar quando o saldo ficaria negativo (por exemplo, uma entrada cujas
peças já saíram). Item fora de uso precisa **voltar a usar** antes.

### Editar um item ou tirar de uso (Administrador)

Na ficha do item, toque em **Editar cadastro** (ou abra **Cadastro** e escolha o item).

- Fotos enviadas, removidas ou trocadas de principal são **salvas na hora**; o resto do formulário
  só vale depois de **Salvar alterações**.
- A **categoria** só pode mudar enquanto o item não tem movimentações.
- **Marcar como fora de uso** tira o item do estoque e bloqueia novas movimentações, sem apagar o
  histórico. Se ainda houver saldo, o sistema mostra quanto antes de confirmar. Dá para **Voltar a usar** depois.

## 6. Regras que o sistema garante

- **Saldo nunca fica negativo.** Uma saída maior do que o saldo é recusada, e o sistema mostra quanto
  há. Se a peça está na prateleira, faça um inventário antes.
- **Toda saída precisa de estação/cliente e nº da OS.**
- **Itens MNT** (TDL, bateria TDL 7,2V, controlador de carga 2410) são controlados no **Oracle**.
  Aqui eles só aparecem para identificação, sem saldo e sem movimentação.
- **Nada é apagado.** Uma movimentação errada é corrigida com um **estorno** (um lançamento ao
  contrário, ligado ao original). Itens e usuários que saem de uso são **desativados**, nunca apagados.
- **Nomes parecidos são itens diferentes.** Por exemplo, PEPERL FUCHS e PEPPERL FUCHS. Por isso a
  foto e o código aparecem sempre na confirmação.
- **Quem e quando:** usuário, data e hora de cada lançamento são gravados pelo servidor e não podem
  ser alterados por quem registra.
- **Situação do item:** *Zerado* com saldo 0; *Crítico* com saldo igual ou abaixo do mínimo;
  *OK* nos outros casos.

### Senhas e sessão

- 5 senhas erradas seguidas bloqueiam a matrícula por 15 minutos. O Administrador pode
  desbloquear redefinindo a senha.
- "Manter conectado neste aparelho" vale por 30 dias. Sem marcar, a sessão termina ao fechar o
  navegador.

## 7. Problemas comuns

| Problema | O que fazer |
| --- | --- |
| "Conexão não segura" ao abrir | Normal no esboço: toque em **Avançado → Continuar** (seção 3). |
| A câmera não abre no celular | Use o endereço que começa com **https**. Se o navegador perguntar, toque em **Permitir**. Se negou antes, libere a câmera nas configurações do site. Também dá para usar **Tirar foto da etiqueta**. |
| O celular não abre o endereço | Confira se o celular e o computador estão no mesmo Wi-Fi e se o terminal com `npm run dev` continua aberto. Redes corporativas às vezes bloqueiam a conexão entre aparelhos: fale com a TI. |
| Esqueci a senha / matrícula bloqueada | Peça ao Administrador: **Usuários → Editar → Redefinir senha**. |
| O Administrador esqueceu a senha | No computador do sistema, rode `npm run criar-admin` com a mesma matrícula e responda "s" para definir uma nova senha. |
| A saída foi recusada por saldo | O sistema não deixa o saldo ficar negativo. Conte a prateleira e registre um **Inventário**. |
| A etiqueta saiu deslocada ou pequena | Imprima em **tamanho real (100%)**, sem "ajustar à página". Se a folha comprada tiver margens diferentes, as medidas ficam em `apps/api/src/regras/etiquetas.ts` (`FOLHA`). |
| O PDF de etiquetas não abriu | O navegador pode ter bloqueado a aba nova: permita pop-ups para o endereço do sistema e toque em **Gerar PDF** de novo. |
| O CSV abriu com tudo numa coluna só | Abra pelo Excel com dois cliques no arquivo (não pelo "Importar texto"). O Excel em português separa as colunas pelo `;` automaticamente. |
| `npm run dev` diz que a porta está em uso | O sistema já está ligado em outro terminal. Feche aquele terminal ou use o que já está aberto. |

## 8. O que ainda vai ser feito

| Etapa | Conteúdo |
| --- | --- |
| 9 | Revisão em celulares e tablets reais e ajustes |

**Pendências que dependem da equipe** (o sistema não inventa esses valores):

- descrição com modelo de cada item;
- estoque mínimo e local/prateleira de cada item;
- lista oficial de estações/clientes;
- quem serão os Operadores e Administradores;
- plataforma definitiva (aprovação da TI);
- manual de identidade visual e logos oficiais.

---

## 9. Para quem vai mexer no código

### Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Liga a API (porta 3333) e o front (https://localhost:5173) juntos |
| `npm test` | Roda os testes da API (regras e integração, num banco temporário: não mexe nos dados reais) |
| `npm run typecheck` | Confere os tipos do TypeScript na API e no front |
| `npm run db:preparar` | Cria/atualiza o banco e importa itens e fotos |
| `npm run db:seed -w apps/api` | Importa de `/dados` só os itens e fotos que ainda não existem no banco (não altera itens já cadastrados nem movimentações) |
| `npm run criar-admin` | Cria um Administrador ou promove uma matrícula existente |

### Como o projeto está organizado

```
apps/web            tela (React + Vite + TypeScript, CSS próprio)
  src/telas           uma pasta por tela: Estoque, FichaItem, Movimentacoes, LerCodigo, Usuarios…
  src/componentes     peças reaproveitadas (cabeçalho, formulário de movimentação, foto…)
  src/estilos         CSS; tokens.css tem as cores e medidas da identidade visual
  src/leitura         leitura de QR Code e código de barras
apps/api            servidor (Express + Prisma + Zod)
  src/rotas           endereços da API (/api/...) e validação do que chega
  src/servicos        juntam regras e dados para cada operação
  src/regras          regras de negócio puras, com testes (saldo, situação, CSV, período…)
  src/repositorios    único lugar que fala com o banco: trocar de banco muda só esta pasta
  src/auth            login, senhas e perfis
  prisma/             estrutura do banco (schema.prisma), migrações e importação inicial
dados               itens.json e as fotos originais (fonte da importação)
docs/prototipos     propostas de layout aprovadas, com capturas de tela
```

### Principais endereços da API

Todos exigem login, exceto `POST /api/auth/entrar`.

| Método e endereço | Perfil | Para quê |
| --- | --- | --- |
| `GET /api/itens` | Consulta | lista com saldo e situação |
| `GET /api/itens/:codigo` | Consulta | ficha do item com fotos e últimas movimentações |
| `GET /api/leitura/:conteudo` | Consulta | resolve o texto lido de uma etiqueta |
| `POST /api/movimentacoes` | Operador | registra saída, entrada ou inventário |
| `GET /api/movimentacoes` | Consulta | histórico com filtros `item, de, ate, tipo, estacao, os, usuario, pagina, porPagina` |
| `GET /api/exportar/movimentacoes.csv` | Consulta | CSV com os mesmos filtros |
| `GET /api/exportar/saldo.csv` | Consulta | CSV do saldo atual |
| `GET /api/cadastro/itens` | Administrador | lista do cadastro, inclusive itens fora de uso |
| `GET /api/cadastro/proximo-codigo` | Administrador | próximo código ALM |
| `GET /api/cadastro/parecidos?nome=` | Administrador | itens com nome parecido (RN09) |
| `POST /api/itens` · `PATCH /api/itens/:codigo` | Administrador | cria ou edita um item |
| `POST /api/itens/:codigo/fotos` | Administrador | envia uma foto (campo `foto`; reduzida para ~1200 px e < 300 KB) |
| `DELETE /api/itens/:codigo/fotos/:id` | Administrador | remove uma foto |
| `POST /api/itens/:codigo/fotos/:id/principal` | Administrador | define a foto principal |
| `POST /api/movimentacoes/:id/estorno` | Administrador | estorna um lançamento (corpo: `{ "motivo": "..." }`) |
| `GET /api/etiquetas.pdf?codigos=ALM000020:2,ALM000023&inicio=3` | Administrador | PDF de etiquetas (`código:cópias`, posição inicial de 1 a 14) |
| `GET/POST/PATCH /api/usuarios` | Administrador | gerenciar usuários |

### Banco de dados

No esboço o banco é um arquivo SQLite (`apps/api/dados-dev.db`). Para usar PostgreSQL, troque o
`provider` em `apps/api/prisma/schema.prisma`. As regras e as telas não mudam.

O saldo **não é guardado numa coluna**: ele vem das movimentações (cada lançamento grava o saldo
antes e depois). As movimentações só recebem inclusões, nunca alterações ou exclusões.

### Antes de enviar uma mudança

1. Rode `npm test` e `npm run typecheck`. Os dois precisam passar.
2. Mudanças visuais: confira em 360 px (celular), 768 px (tablet) e 1280 px (computador).
