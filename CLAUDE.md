# Sistema de Controle de Estoque — Almoxarifado de Telemetria (SCGÁS)

Contexto completo do projeto para o Claude Code. Leia este arquivo inteiro antes de escrever código.
Fonte de verdade do projeto: documento "Projeto — Sistema de Controle de Estoque do Almoxarifado (Telemetria)".
Última atualização: 08/12/2026.

> **Atualização de 10/12/2026 (funções no estilo Storeroom):** leia também [ATUALIZACAO-STOREROOM.md](ATUALIZACAO-STOREROOM.md) — vários almoxarifados, transferência, aprovação, três níveis de estoque e relatórios. Onde houver conflito, a atualização prevalece (RN07 e o cálculo do saldo da §5 foram substituídos).

---

## 1. O que é o sistema

Aplicação web para controlar o estoque de peças de reposição da operação de **telemetria e monitoramento de gás natural da SCGÁS**. Substitui uma planilha e um HTML que salvava o saldo só no navegador.

Objetivo: saber a qualquer momento **quanto há de cada item, onde está, quem movimentou, para onde foi e quando repor**.

Resultados esperados:
- Saldo único e em tempo real para toda a equipe (celular e PC).
- 100% das saídas rastreadas: responsável, estação/cliente, nº da OS e motivo.
- Alerta de estoque crítico antes de faltar peça em campo.
- Identificação do item por foto, QR Code ou código de barras.

Usuário típico: técnico ou almoxarife **em pé, no almoxarifado, com pressa, usando o celular**. Toda decisão de interface parte disso.

## 2. Escopo

**Dentro (categoria `EST`)** — 28 itens hoje: sensores de pressão, DPS, isoladores, barreiras, fontes, antenas, conexões inox, manifolds, relés, bornes etc. Têm saldo e movimentação.

**Catálogo MNT (categoria `MNT`)** — controlados no **Oracle** da empresa, aparecem aqui só para identificação (foto, nome, nº da etiqueta MNT), **sem saldo e sem movimentação**:
- ALM000031 TDL (é a bateria)
- ALM000005 BATERIA TDL 7,2V (bateria interna da TDL)
- ALM000007 CONTROLADOR DE CARGA 2410
- Futuras versões de controladores e baterias entram como MNT.

**Fora desta versão:** compras/requisição a fornecedor, custo/valoração, múltiplos almoxarifados, integração automática com Oracle.

Premissas: um almoxarifado; unidade = peça (inteiros); usuários com conta corporativa e internet; código interno `ALM` + 6 dígitos.

## 3. Perfis de acesso (cumulativos)

| Perfil | Quem | Pode |
| --- | --- | --- |
| Consulta | Técnicos de campo, supervisão | Ver saldo, fotos, histórico; ler QR/código; exportar |
| Operador | Almoxarife, técnicos autorizados | + registrar entrada, saída e inventário |
| Administrador | Responsável pelo almoxarifado | + cadastrar/editar itens, fotos, mínimos, categorias; estornar; gerenciar usuários (criar, perfil, senha, desativar) |

O front-end esconde o que o perfil não pode; **o back-end sempre valida de novo**.

## 4. Regras de negócio (implementar no back-end, com testes)

- **RN01** Saldo nunca negativo: saída > saldo → bloqueada (HTTP 409).
- **RN02** Saída exige estação/cliente e nº da OS/chamado.
- **RN03** Item `MNT` não tem saldo nem movimentação (HTTP 422 se tentar).
- **RN04** Código ALM único, sequencial, nunca reutilizado. Item sai de uso → `ativo=false`, nunca DELETE.
- **RN05** Movimentação é imutável: sem UPDATE/DELETE. Erro → **estorno** (lançamento inverso com `estorno_de`).
- **RN06** Inventário substitui o saldo pela contagem e guarda a diferença.
- **RN07** Situação: `zerado` se saldo = 0; `critico` se mínimo > 0 e saldo ≤ mínimo; senão `ok`.
- **RN08** Só Administrador altera cadastro e mínimo.
- **RN09** Itens com nomes parecidos são DIFERENTES (PEPERL FUCHS ≠ PEPPERL FUCHS; FONTE 13.8V PAINEL AC ≠ FONTE DE ALIMENTAÇÃO 13.8V PAINEL AC). Mostrar sempre foto + código na confirmação.
- **RN10** Quantidades inteiras > 0 (no inventário, ≥ 0).

## 5. Modelo de dados

O saldo **não é coluna gravada**: é calculado das movimentações em ordem de `data_hora` (ENTRADA soma, SAIDA subtrai, INVENTARIO substitui, ESTORNO aplica o inverso do original). Pode haver uma view/consulta materializada para performance, mas a fonte de verdade são as movimentações.

**itens**
| campo | tipo | obs |
| --- | --- | --- |
| codigo | text PK | `ALM000001`; é o conteúdo do QR e do Code 128 |
| numero | int unique | sequência para gerar o próximo código |
| nome | text | obrigatório |
| descricao | text | modelo, fabricante, aplicação, faixa |
| categoria | `EST` \| `MNT` | |
| etiqueta_mnt | text null | nº patrimônio MNT / Oracle |
| estoque_minimo | int default 0 | |
| local | text null | prateleira/posição |
| ativo | bool default true | |
| criado_em, atualizado_em | timestamp | |

**fotos_item**: id, item_codigo FK, caminho, ordem, criado_em.

**movimentacoes**
| campo | tipo | obs |
| --- | --- | --- |
| id | uuid PK | |
| item_codigo | FK itens | |
| tipo | `ENTRADA` \| `SAIDA` \| `INVENTARIO` \| `ESTORNO` | |
| quantidade | int | no inventário = quantidade contada |
| saldo_anterior, saldo_posterior | int | gravados no momento, para auditoria |
| data_hora | timestamptz | definido pelo servidor |
| usuario_id | FK usuarios | definido pelo servidor |
| estacao | text | destino (saída) ou origem/fornecedor (entrada) |
| os | text | nº OS/chamado (saída) ou NF (entrada) |
| motivo | text | lista fechada abaixo |
| observacao | text null | |
| estorno_de | uuid null FK movimentacoes | |

**estacoes**: id (código SCGÁS), nome, cidade. (No esboço, autocompletar a partir das estações já usadas.)
**usuarios**: id, nome, email, perfil (`CONSULTA` \| `OPERADOR` \| `ADMIN`). Movimentações guardam só o id (LGPD).

Motivos de saída: Manutenção corretiva · Manutenção preventiva · Instalação nova · Substituição / troca · Envio para conserto / garantia · Descarte · Outro.
Motivos de entrada: Compra / recebimento · Devolução de campo · Retorno de conserto · Transferência · Outro.

Gravar saída com concorrência segura: transação que lê o saldo atual do item (com lock por item) e só insere se RN01 passar.

## 6. API (REST + JSON, tudo autenticado)

| Método | Rota | Perfil | Função |
| --- | --- | --- | --- |
| GET | /api/me | todos | usuário e perfil |
| GET | /api/itens?busca=&categoria=&situacao= | Consulta | lista com saldo e situação |
| GET | /api/itens/:codigo | Consulta | ficha: dados, fotos, saldo, últimas 12 movimentações |
| GET | /api/leitura/:conteudo | Consulta | resolve texto lido (extrai `ALM\d{6}` ou busca etiqueta_mnt) → item |
| POST | /api/itens | Admin | cria item, gera próximo código |
| PATCH | /api/itens/:codigo | Admin | edita cadastro |
| POST | /api/itens/:codigo/fotos | Admin | upload multipart; servidor redimensiona p/ ~1200px, <300 KB |
| DELETE | /api/itens/:codigo/fotos/:id | Admin | remove foto |
| POST | /api/movimentacoes | Operador | entrada, saída ou inventário |
| POST | /api/movimentacoes/:id/estorno | Admin | estorno com motivo |
| GET | /api/movimentacoes?item=&de=&ate=&estacao=&os=&usuario=&tipo=&pagina= | Consulta | histórico paginado |
| GET | /api/saldos?situacao=critico | Consulta | saldos; filtro críticos/zerados |
| GET | /api/estacoes?busca= | Consulta | autocompletar |
| GET | /api/exportar/saldo.csv | Consulta | CSV `;` com BOM UTF-8 (abre direto no Excel) |
| GET | /api/exportar/movimentacoes.csv?de=&ate= | Consulta | idem |
| GET | /api/etiquetas.pdf?codigos= | Admin | A4, 2×7 etiquetas 99×38 mm: QR + Code 128 + nome + código; MNT com marca "MNT · ORACLE" |

Exemplo `POST /api/movimentacoes`:
```json
{ "item": "ALM000023", "tipo": "SAIDA", "quantidade": 1,
  "estacao": "ERP-123", "os": "OS-2026-0456",
  "motivo": "Manutenção corretiva", "observacao": "Sensor com leitura travada" }
```
Resposta 201: `{ movimentacao, saldo, situacao, alerta?: "critico" | "zerado" }`.
Erros: 400 validação (mensagem por campo, em português) · 403 perfil · 404 item · 409 saldo insuficiente (incluir saldo atual) · 422 item MNT.

## 7. Arquitetura

```
Usuários (celular · PC · leitor USB/Bluetooth)
        │ toque, câmera, leitor
Front-end web (SPA responsiva)
  ├─ Telas: Estoque · Ficha do item · Movimentações · MNT · Cadastro
  └─ Leitura de código: câmera (foto → decodifica QR/Code 128) ou digitação do leitor
        │ HTTPS + JSON
Back-end
  ├─ Autenticação (login próprio: matrícula + senha; SSO corporativo só se a TI aprovar)
  ├─ API de regras (RN01–RN10, saldo, alertas)
  └─ Arquivos (fotos, PDF de etiquetas, CSV)
        │
Dados: banco relacional + pasta/bucket de fotos
Oracle (externo): só itens MNT, integração na fase 5
```

**Plataforma definitiva ainda não aprovada pela TI** (Microsoft 365, aplicação própria ou outra). Por isso o esboço deve manter regras de negócio isoladas e o acesso a dados atrás de uma camada de repositório, para trocar banco/plataforma sem reescrever.

### Stack do esboço (provisória)
- **Front:** React + Vite + TypeScript, CSS próprio com variáveis (tokens da seção 9). Sem bibliotecas de componentes prontas (shadcn, MUI, Tailwind UI) — elas trazem a "cara genérica".
- **Leitura de código:** `BarcodeDetector` nativo quando existir; fallback `@zxing/browser` (QR + Code 128). Entrada por foto (`<input type="file" accept="image/*" capture="environment">`) e por câmera ao vivo quando o navegador permitir. O campo de código aceita o leitor USB (que digita + Enter).
- **Back:** Node.js + Express (ou Fastify) + TypeScript, validação com Zod.
- **Banco:** SQLite no esboço via Prisma (migrar para PostgreSQL trocando o provider).
- **Fotos:** pasta `uploads/` no esboço; redimensionar com `sharp`.
- **Etiquetas PDF:** `pdfkit` + `bwip-js` (QR e Code 128).
- **Auth (decidido em 08/12/2026):** login próprio por **matrícula + senha individual**, com os 3 perfis da seção 3. O Administrador cria, edita, redefine a senha e desativa usuários (nunca apaga: as movimentações guardam o id). Manter o ponto de troca para um SSO (Entra ID/Azure AD) claro, caso a TI o aprove depois.

Estrutura sugerida:
```
/apps/web        front-end
/apps/api        back-end (src/rotas, src/regras, src/repositorios)
/dados           itens.json (seed) e fotos/ (fotos originais dos itens)
/assets/marca    logos SCGÁS
```

## 8. Fluxos

**Saída (o mais importante, meta ≤ 30 s da leitura à gravação)**
1. Ler QR/código → item não encontrado? oferecer busca por nome/foto.
2. Item MNT? → aviso "Controlado no Oracle", sem botões de movimentação.
3. Escolher Saída: quantidade (stepper − / +), estação/cliente (autocompletar), OS, motivo, observação.
4. Confirmar com **foto + nome + código** do item visíveis.
5. Saldo insuficiente → bloquear, mostrar saldo atual e sugerir inventário.
6. Gravar (usuário e data/hora pelo servidor) → toast de sucesso.
7. Saldo ≤ mínimo → alerta de estoque crítico (toast + selo no cabeçalho).

**Entrada:** ler → Entrada → quantidade, origem/fornecedor, NF/OS, motivo → grava e soma.
**Inventário:** ler na prateleira → Inventário → quantidade contada (pré-preenchida com o saldo atual) → substitui o saldo e registra a diferença.
**Cadastro (Admin):** Novo item → código ALM proposto → nome, descrição com modelo, categoria, mínimo, local → fotos → gerar etiqueta → registrar entrada/inventário inicial.
**Estorno (Admin):** no histórico, Estornar → motivo → lançamento inverso ligado ao original.

## 9. Identidade visual

Referências: logo oficial SCGÁS (em `/assets/marca`) e o SCADA (SCADAFlex) que a equipe de telemetria já usa. Objetivo: parecer **da casa**, familiar, sem copiar o SCADA e sem a cara genérica de IA. O manual de IDV oficial, quando chegar, prevalece sobre estes valores.

**Cores (tokens CSS)**
```css
:root{
  --marca-marinho:#28285C;   /* primária — medida do logo oficial */
  --marca-azul:#0079BC;      /* secundária — medida do logo oficial */
  --fundo:#F1F3F6;           /* fundo da página (padrão SCADA) */
  --cartao:#FFFFFF;
  --borda:#E2E6EB;
  --texto:#1A1D26;
  --texto-suave:#5B6573;
  --acao:#0079BC;  --acao-hover:#28285C;
  --ok:#39753A;      /* pílula, texto branco */
  --critico:#FF8D03; /* pílula, texto #1A1A1A (branco não tem contraste) */
  --zerado:#B44043;  /* pílula, texto branco */
  --alerta:#DF4B30;  /* notificações, selo de alertas */
  --mnt:#28285C;     /* selo "MNT · Oracle" */
}
```
- Cores de situação NUNCA usam o azul da marca; azul da marca NUNCA indica alarme.
- Modo escuro: fora do escopo do esboço.

**Tipografia:** Fira Sans (Google Fonts) em toda a interface — confirmar com o manual. Saldo em Fira Sans 600, `font-variant-numeric: tabular-nums`, 28–34 px. Corpo 16 px; nada abaixo de 13 px. Rótulos em caixa normal (sem CAIXA ALTA forçada), exceto códigos ALM.

**Cabeçalho:** degradê horizontal `--marca-marinho → --marca-azul`, texto branco. Logo SCGÁS **versão branca horizontal** à esquerda; à direita data/hora, usuário e **selo de alertas** com nº de itens críticos/zerados (padrão do SCADA). Logo de produto do SCADA não aparece.

**Navegação:** abas com ícone acima do rótulo (padrão SCADA), fundo `--fundo`; aba ativa com fundo branco, texto `--marca-azul` e sublinhado `--marca-marinho`. No celular (< 640 px) as abas viram **barra inferior fixa** com 4 itens: Estoque · Ler código (botão central destacado) · Movimentações · Mais.

**Leitor de código:** sempre acessível — campo + botão de câmera no cabeçalho no desktop; botão central da barra inferior no celular. Abrir o item imediatamente após a leitura.

**Lista de estoque:** grade de cartões com **foto real** do item (4:3), nome, código, local, saldo grande à direita e pílula de situação. Filtro rápido "Críticos e zerados". No desktop, alternar para tabela densa.

**Ficha do item:** galeria de fotos (rolagem lateral, toque amplia), saldo/mínimo/local, segmento Saída · Entrada · Inventário (Saída selecionada por padrão; laranja quando ativa), formulário em uma coluna, botão de confirmar fixo no rodapé no celular, últimas movimentações abaixo.

**Logo — regras:** usar só os arquivos oficiais; não recolorir, distorcer, girar nem recortar o símbolo; fundo claro → versão colorida, fundo escuro → versão branca; manter área livre ao redor (confirmar medida no manual). Os arquivos atuais vieram em JPEG pelo WhatsApp (fundo #F7F7F7). Para o cabeçalho, usar `scgas-horizontal-branco-transparente.png` (gerado a partir da versão preta oficial, só com fundo removido). Tudo provisório: substituir pelos SVG/PNG oficiais quando chegarem.

**Ícones:** Lucide (traço simples). Nunca emoji.

**Evitar:** roxo e gradientes fora do cabeçalho; sombras pesadas; cards todos iguais sem hierarquia; "Bem-vindo ao sistema"; ilustrações genéricas; Inter/Roboto como identidade; cor como única indicação de estado (sempre texto na pílula).

## 10. Requisitos não funcionais

- Celular primeiro: funciona em 360 px; alvos de toque ≥ 44 px; inputs 16 px (evita zoom no iPhone).
- Tablet também é uso principal (almoxarifes cadastram itens pelo tablet — 08/12/2026): conferir 768 px em pé e 1024 px deitado; telas de cadastro pensadas primeiro para o tablet.
- Saldo atualizado nos outros aparelhos em ≤ 5 s (polling ou SSE no esboço).
- Português do Brasil, datas `dd/mm/aaaa HH:mm`, fuso America/Sao_Paulo.
- Acessibilidade: foco visível, contraste AA, `aria-label` nos botões de ícone, `prefers-reduced-motion`.
- Fotos ~1200 px / < 300 KB; carregamento lazy na lista.
- Capacidade: até 200 itens e 10 mil movimentações/ano sem degradação.
- Estados vazios, carregando e erro em todas as telas, com mensagens úteis em português.

## 11. Dados iniciais

`/dados/itens.json` tem os 31 itens (código, número, nome, categoria, fotos) e `/dados/fotos/` as 61 fotos. Criar um script de seed que importa ambos. Todos começam com saldo 0 — o saldo inicial vem do **inventário inicial**, não do seed.

Pendências de cadastro (não inventar valores): descrição com modelo de cada item, estoque mínimo, local/prateleira, lista oficial de estações.

## 12. Ordem de construção do esboço

1. Estrutura do monorepo, tokens CSS, fontes, cabeçalho e navegação (com logo).
2. Banco + seed dos 31 itens e fotos; `GET /api/itens` e tela de Estoque.
3. Ficha do item com galeria.
4. Leitura de código (campo + câmera) e `GET /api/leitura`.
5. `POST /api/movimentacoes` com RN01–RN10 **e testes**; formulários de Saída/Entrada/Inventário.
6. Histórico de movimentações com filtros e exportação CSV.
7. Catálogo MNT; cadastro/edição de itens e upload de fotos (Admin).
8. Etiquetas PDF; estorno.
9. Revisão no celular real (servidor local acessível pela rede) e ajustes.

Antes de cada etapa visual, proponha o layout; mostre no navegador e confira em 360 px, 768 px (tablet) e 1280 px.

## 13. Critérios de aceite do esboço

- Ler a etiqueta de um item pela câmera do celular abre a ficha correta.
- Uma saída é registrada em ≤ 30 s e aparece no histórico com usuário, estação, OS e motivo.
- Saída maior que o saldo é recusada com mensagem clara.
- Item MNT não oferece movimentação.
- Item que chega ao mínimo aparece como crítico na lista e no selo do cabeçalho.
- Perfil Consulta não vê botões de movimentação; a API recusa (403) se forçado.
- CSV abre corretamente no Excel com acentos.

## 14. Em aberto (não decidir sozinho — perguntar)

- Plataforma definitiva aprovada pela TI.
- Quem são Administradores e Operadores.
- Estoque mínimo e local de cada item.
- Lista oficial de estações/clientes com código.
- Itens controlados por metro, kit ou nº de série?
- Detalhes do Oracle (módulo, API, formato da etiqueta MNT).
- Manual de IDV completo (fonte oficial, área de proteção do logo, cores oficiais).
