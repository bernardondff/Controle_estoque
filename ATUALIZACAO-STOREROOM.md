# Atualização — funções no estilo Storeroom

Complemento do `CLAUDE.md`. Leia junto com ele. Onde houver conflito, **esta atualização prevalece**.
Origem: o protótipo foi estendido com as funções do módulo SoftExpert Storeroom (a SCGÁS não licencia esse módulo, então elas entram no sistema próprio).
Data: 10/12/2026.

---

## 1. Resumo do que muda

1. **Aprovação opcional por item**: saídas e transferências de itens marcados ficam pendentes até o Administrador aprovar ou rejeitar. Inventários feitos por quem não é Administrador também ficam pendentes.
2. **Vários almoxarifados (locais de estoque)**: saldo separado por almoxarifado, mais a operação de **transferência** entre eles.
3. **Três níveis de estoque por item**: mínimo (crítico), ponto de reposição e máximo.
4. **Aba Aprovações** com a fila de pedidos pendentes e um contador no menu e nos indicadores.
5. **Relatórios**: sugestão de compra, entradas e saídas por mês, itens mais consumidos e consumo por estação.

## 2. Novos requisitos funcionais

| ID | Requisito | Perfil | Prioridade |
| --- | --- | --- | --- |
| RF17 | Marcar no cadastro se o item exige aprovação para saída e transferência | Administrador | Alta |
| RF18 | Pedido pendente reserva a quantidade no almoxarifado de origem até a decisão | Sistema | Alta |
| RF19 | Aprovar ou rejeitar pedidos pendentes; rejeição exige motivo | Administrador | Alta |
| RF20 | Cadastrar almoxarifados (central, base regional, veículo de equipe etc.) | Administrador | Alta |
| RF21 | Registrar entrada, saída e inventário em um almoxarifado específico | Operador | Alta |
| RF22 | Transferir quantidade de um almoxarifado para outro, com motivo | Operador | Alta |
| RF23 | Definir mínimo, ponto de reposição e máximo por item | Administrador | Alta |
| RF24 | Sugestão de compra: itens no ponto de reposição, críticos ou zerados, com a quantidade para chegar ao máximo | Consulta | Média |
| RF25 | Relatórios: entradas × saídas por mês (6 meses), top itens consumidos (90 dias), consumo por estação (90 dias) | Consulta | Média |
| RF26 | Filtro por almoxarifado na lista de estoque e no histórico | Consulta | Média |

RF09 (alertas) passa a considerar também o ponto de reposição.

## 3. Novas regras de negócio

- **RN11 – Quando um pedido fica pendente:**
  - saída ou transferência de item com `exige_aprovacao = true`, feita por quem **não** é Administrador;
  - inventário feito por quem **não** é Administrador.
  - Movimentações do Administrador nunca ficam pendentes.
- **RN12 – Reserva:** saídas e transferências pendentes reservam a quantidade no almoxarifado de origem. **Disponível = saldo − reservado.** RN01 passa a valer sobre o disponível: uma nova saída ou transferência não pode passar do disponível.
- **RN13 – Efeito no saldo:** movimentação pendente não altera o saldo; aprovada altera; rejeitada é ignorada para sempre. A decisão não altera a movimentação original (RN05 continua): ela fica num registro de aprovação ligado a ela.
- **RN14 – Aprovação:** só o Administrador decide. Ao aprovar uma saída ou transferência, verificar de novo se o disponível (somando a reserva do próprio pedido) comporta a quantidade; se não, impedir a aprovação.
- **RN15 – Transferência:** origem ≠ destino. Subtrai da origem e soma no destino, numa única movimentação.
- **RN16 – Inventário por almoxarifado:** a contagem substitui o saldo **daquele almoxarifado**, não o total.
- **RN17 – Níveis:** mínimo ≤ ponto de reposição ≤ máximo (quando preenchidos; 0 = não definido). Validar no cadastro.
- **RN07 (substitui a anterior) – Situação do item**, pelo saldo total de todos os almoxarifados, nesta ordem:
  1. `zerado` → saldo ≤ 0
  2. `critico` → mínimo > 0 e saldo ≤ mínimo
  3. `repor` → ponto de reposição > 0 e saldo ≤ ponto de reposição
  4. `excesso` → máximo > 0 e saldo > máximo
  5. `ok` → demais casos
- **RN18 – Sugestão de compra:** quantidade = máximo − saldo total (mínimo 0). Sem máximo definido, mostrar "defina o máximo".

## 4. Mudanças no modelo de dados

**itens** — novos campos:

| campo | tipo | obs |
| --- | --- | --- |
| ponto_reposicao | int default 0 | 0 = não definido |
| estoque_maximo | int default 0 | 0 = não definido |
| exige_aprovacao | bool default false | RF17 |

**almoxarifados** — nova tabela:

| campo | tipo | obs |
| --- | --- | --- |
| id | text PK | slug gerado do nome (ex.: `central`, `veiculo-equipe-norte`) |
| nome | text | |
| ativo | bool default true | desativar, nunca apagar |

Semente: `central` — "Almoxarifado central". Movimentações antigas sem almoxarifado = `central`.

**movimentacoes** — mudanças:

| campo | mudança |
| --- | --- |
| tipo | passa a aceitar `TRANSFERENCIA` além de `ENTRADA`, `SAIDA`, `INVENTARIO`, `ESTORNO` |
| almoxarifado_id | **novo**, FK obrigatória (na transferência = origem) |
| almoxarifado_destino_id | **novo**, FK, só na transferência |
| pendente | **novo**, bool: se nasceu exigindo aprovação (RN11) |
| saldo_anterior / saldo_posterior | passam a ser **do almoxarifado** da movimentação |

Motivos de transferência: Abastecer veículo / equipe · Reorganização · Devolução ao central · Outro.

**aprovacoes** — nova tabela (uma por movimentação pendente):

| campo | tipo | obs |
| --- | --- | --- |
| movimentacao_id | uuid PK, FK | |
| aprovada | bool | true = aprovada, false = rejeitada |
| motivo_rejeicao | text | obrigatório se rejeitada |
| usuario_id | FK | quem decidiu |
| data_hora | timestamptz | servidor |

Situação de uma movimentação: `pendente` = `pendente = true` sem registro em aprovacoes · `aprovada` · `rejeitada` · movimentações com `pendente = false` valem direto.

**Saldo** (substitui o cálculo da seção 5 do CLAUDE.md): por (item, almoxarifado), percorrendo as movimentações que valem, em ordem de data. ENTRADA soma; SAIDA subtrai; INVENTARIO substitui o saldo do almoxarifado; TRANSFERENCIA subtrai da origem e soma no destino; ESTORNO aplica o inverso. **Reservado** = soma das SAIDA/TRANSFERENCIA pendentes por (item, almoxarifado).

Concorrência: a gravação de uma saída ou transferência e a de uma aprovação devem ler saldo e reservado na mesma transação, com lock por (item, almoxarifado).

## 5. Mudanças na API

| Método | Rota | Perfil | Função |
| --- | --- | --- | --- |
| GET | /api/almoxarifados | Consulta | lista com total de unidades em cada um |
| POST | /api/almoxarifados | Admin | cria (nome → id slug) |
| PATCH | /api/almoxarifados/:id | Admin | renomeia ou desativa |
| GET | /api/aprovacoes/pendentes | Consulta | fila de pedidos pendentes, do mais antigo para o mais novo |
| POST | /api/movimentacoes/:id/aprovar | Admin | aprova (RN14) |
| POST | /api/movimentacoes/:id/rejeitar | Admin | rejeita; body `{ "motivo": "..." }` obrigatório |
| GET | /api/relatorios/sugestao-compra | Consulta | RN18 |
| GET | /api/relatorios/movimento-mensal?meses=6 | Consulta | entradas e saídas por mês (sem transferência e inventário) |
| GET | /api/relatorios/consumo?dias=90&por=item\|estacao | Consulta | ranking de consumo |

Rotas existentes alteradas:
- `GET /api/itens` e `GET /api/itens/:codigo`: devolvem `saldo_total`, `saldos_por_almoxarifado[]` (`almoxarifado_id`, `saldo`, `reservado`, `disponivel`), `situacao` (com `repor` e `excesso`) e os novos campos do item. Aceitam `?almoxarifado=`.
- `POST /api/movimentacoes`: exige `almoxarifado`; `destino` na transferência. Resposta 201 traz `pendente: true|false`. Novos erros: 400 origem = destino; 409 passa a citar o disponível e o reservado.
- `GET /api/movimentacoes`: filtros `almoxarifado=` e `situacao=pendente|aprovada|rejeitada`.
- `GET /api/exportar/saldo.csv`: uma coluna por almoxarifado, mais mínimo, ponto de reposição, máximo, situação e "exige aprovação".
- `GET /api/exportar/movimentacoes.csv`: colunas de situação, almoxarifado e destino.

## 6. Mudanças nas telas

**Indicadores do topo** (5): itens em controle · unidades em estoque · no ponto de reposição (amarelo) · críticos ou zerados (laranja/vermelho) · aguardando aprovação (azul).

**Navegação** — abas: Estoque · **Aprovações** (com contador) · Movimentações · **Relatórios** · MNT · Oracle.

**Lista de estoque:**
- Filtro de almoxarifado ("Todos" por padrão); com um almoxarifado escolhido, o número grande do cartão mostra o saldo daquele local.
- Filtro rápido passa a ser "Só reposição, críticos e zerados".
- Pílulas de situação: Zerado e Crítico (laranja/vermelho), Repor (amarelo), Acima do máximo (azul-claro), Em estoque (verde). Pílula extra "Saída com aprovação" quando o item exige.

**Ficha do item:**
- Saldo total e, se houver mais de um local, o saldo de cada almoxarifado com o reservado entre parênteses.
- Bloco "Mínimo · repor · máximo" e a situação.
- Segmento com 4 opções: **Saída · Entrada · Transferir · Inventário**.
- Campo almoxarifado (mostrando o disponível de cada um); na transferência, origem e destino.
- No inventário, a quantidade vem preenchida com o saldo do almoxarifado escolhido e muda quando ele muda.
- Quando o pedido vai para aprovação: aviso azul explicando e o botão muda para "Enviar para aprovação".

**Aba Aprovações:**
- Tabela: pedido em · item (e almoxarifado) · pedido (tipo, quantidade, disponível) · destino ou OS · quem pediu · decisão.
- Administrador: botões Aprovar e Rejeitar, com campo de motivo. Os demais veem "Aguardando".

**Aba Relatórios:**
- Sugestão de compra (tabela): item · saldo · mín./repor/máx. · saídas em 90 dias · comprar.
- Entradas × saídas por mês: barras horizontais pareadas (verde entrada, laranja saída), 6 meses.
- Itens mais consumidos e consumo por estação: barras horizontais, top 8, 90 dias.
- Barras em HTML/CSS com largura em %; sem biblioteca de gráficos.

**Cadastro do item (Admin):** campos ponto de reposição, máximo e a caixa "Saída e transferência exigem aprovação", com a validação da RN17.

**Almoxarifados (Admin):** tela ou diálogo listando os almoxarifados com o total de unidades e um campo para adicionar.

**Histórico:** colunas almoxarifado (origem → destino na transferência) e situação (Aguardando, Aprovada, Rejeitada com o motivo).

## 7. Critérios de aceite adicionais

- Um Operador faz uma saída de um item com aprovação: o saldo não muda, o disponível cai, o pedido aparece em Aprovações e o contador sobe.
- Com um pedido pendente reservando todo o disponível, uma segunda saída do mesmo item no mesmo almoxarifado é recusada.
- O Administrador aprova: o saldo cai e o pedido sai da fila. Ao rejeitar sem motivo, o sistema bloqueia; com motivo, o pedido aparece como Rejeitada no histórico e a reserva some.
- Uma transferência de 3 un. do central para outro almoxarifado deixa o saldo total igual e muda os saldos por local.
- Um inventário de um Operador fica pendente; aprovado, substitui só o saldo daquele almoxarifado.
- Um item com mínimo 2, ponto de reposição 5 e máximo 10 e saldo 4 aparece como "Repor" e na sugestão de compra com 6 un.
- O cadastro recusa mínimo 5 com ponto de reposição 3.
- A exportação do saldo tem uma coluna por almoxarifado.

## 8. Ordem sugerida de implementação

1. Migração: tabelas `almoxarifados` e `aprovacoes`, novos campos em `itens` e `movimentacoes`, semente `central`.
2. Novo cálculo de saldo e reservado por almoxarifado, com testes das RN11 a RN18.
3. API: almoxarifados, aprovar/rejeitar, alterações em itens e movimentações.
4. Telas: ficha do item (4 operações e almoxarifado), cadastro com os níveis, aba Aprovações.
5. Filtros por almoxarifado, pílulas novas, indicadores do topo.
6. Relatórios e exportações.

---

## Notas de implementação (decisões tomadas ao implementar)

- **Pedido aprovado vale a partir da aprovação** (não da hora do pedido): é quando a peça de fato sai. O registro de aprovação guarda o saldo do almoxarifado antes/depois no momento da aprovação; o estorno de um pedido aprovado usa esses valores.
- A API mantém **camelCase**, como o resto dela: `saldoTotal`, `saldosPorAlmoxarifado[]` (`almoxarifadoId`, `nome`, `saldo`, `reservado`, `disponivel`), `reservadoTotal`. `saldo` = saldo do almoxarifado filtrado (`?almoxarifado=`) ou o total.
- Resposta de movimentação/aprovação: `{ movimentacao, pendente, saldo (total), saldoAlmoxarifado, disponivel, situacao, alerta? }`; `alerta` inclui `repor`.
- Filtros de situação: `alerta` = crítico ou zerado (selo); `atencao` = repor, crítico ou zerado (filtro rápido e sugestão de compra).
- `GET /api/indicadores`: os 5 indicadores do topo.
- Pedido pendente ou rejeitado não pode ser estornado (rejeitar é a forma de desfazer).
- Almoxarifado só é desativado vazio e sem pedidos pendentes envolvendo ele; desativado não recebe movimentações.
- Trava de concorrência por item (cobre todos os almoxarifados do item e a transferência).
- Relatórios contam só movimentações que valem e não foram estornadas.
- Telas (front): o filtro de almoxarifado da lista só aparece com mais de um almoxarifado ativo; com um escolhido, o número grande é o saldo dele e a pílula de situação continua pelo total (níveis são do item). O formulário lembra o último almoxarifado usado no aparelho.
- **Aba "MNT · Oracle"** (decidido em 10/12/2026): por enquanto é o antigo Catálogo MNT (só os itens MNT, para identificação). Integração com o Oracle prevista para depois, quando a TI passar os detalhes (§14 do CLAUDE.md).
