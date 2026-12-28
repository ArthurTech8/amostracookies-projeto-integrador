# Matriz de perfis × permissões

> Status: **proposta para validação do grupo** (card "[DOC] Matriz de perfis × permissões", quadro GRUPO_4).
> Parte dos perfis e telas que **já existem no código** (branch `Dev`) e divide o "Colaborador" em perfis com as funções de uma confeitaria. O que ainda não existe no sistema está marcado como *futuro*.

## 1. Ponto de partida: o que existe hoje

Perfis em `backend/src/modules/users/entities/user-role.enum.ts`:

| Perfil | Valor no código | O que faz hoje |
| --- | --- | --- |
| Super admin | `super_admin` | Sem empresa. Cadastra empresas e edita usuários de qualquer empresa. Não opera o negócio. |
| Administrador | `admin` | Tudo na própria empresa, inclusive usuários. |
| Colaborador | `staff` | Só as telas que o Administrador libera (`allowed_screens`). Não edita nem exclui despesas, não exclui vendas, não gerencia usuários. |

Telas que existem: Visão geral, Produtos e estoque (com etiquetas), Vendas, Despesas, Relatórios, Usuários e Empresas (só Super admin).

O "Colaborador" é um perfil único para pessoas com trabalhos bem diferentes numa confeitaria. Quem atende no balcão e quem produz os doces recebem o mesmo poder dentro de cada tela.

## 2. Perfis propostos para uma confeitaria

| Perfil | Valor no código | Função na confeitaria | Telas que usa |
| --- | --- | --- | --- |
| **DEV** | `super_admin` (mantido, só muda o rótulo) | Equipe técnica do Doce Gestão. Suporte e manutenção da plataforma. | Empresas, Usuários de qualquer empresa |
| **Administrador** | `admin` (mantido) | Dono ou dona da confeitaria. Decide preços, equipe e acompanha o resultado. | Todas |
| **Gerente** | `manager` (novo) | Responsável pela loja no dia a dia: abre e fecha o caixa, confere estoque, autoriza o que passa da alçada do Fiscal e cadastra promoções. | Visão geral, Produtos e estoque, Vendas, Despesas (lançar), Relatórios |
| **Fiscal de caixa** | `cashier_supervisor` (novo) | Supervisiona o balcão e os caixas no turno: libera descontos, remoção de item, cancelamentos e estornos dentro da sua alçada. Também vende quando precisa. | Vendas, Produtos (só consulta) |
| **Atendente** | `attendant` (novo) | Atende no balcão e opera o caixa: vende, consulta preço e disponibilidade, imprime etiqueta de preço. | Vendas, Produtos (só consulta) |
| **Confeiteiro** | `baker` (novo) | Produção: cadastra os doces e receitas como produto, lança a produção do dia como entrada de estoque, imprime etiquetas com validade. Também cobre a compra de insumos. | Produtos e estoque, Despesas (lançar compra de insumos) |
| **Financeiro** | `finance` (novo) | Contas a pagar, conferência do caixa, fechamento do mês. | Visão geral, Despesas, Relatórios, Vendas (só consulta) |

Na migration, todo `staff` vira **Gerente** e mantém as telas que já tinha. É o perfil com o mesmo poder que o Colaborador tem hoje, então ninguém perde nem ganha acesso no dia da troca. Depois o Administrador reclassifica quem for Fiscal, Atendente, Confeiteiro ou Financeiro.

## 3. Em que se baseia a limitação

1. **Login (JWT).** Toda rota exige token, menos `POST /api/auth/login` e `GET /api/health`.
2. **Perfil = teto.** O perfil define o máximo que a pessoa pode fazer (tabela da seção 4). Fica fixo no código, num mapa único perfil → permissões, usado pelo backend e espelhado no front. Substitui as listas de `@Roles(...)` espalhadas pelos controllers.
3. **Telas liberadas = ajuste fino.** O `allowed_screens` que já existe continua para Gerente, Fiscal, Atendente, Confeiteiro e Financeiro, mas só **restringe** dentro do teto do perfil. Não dá para liberar Despesas para um Atendente. Administrador e DEV sempre têm todas.
4. **Empresa = fronteira.** Todo dado de negócio é filtrado pelo `companyId` do token. Nenhum perfil de empresa vê outra empresa.
5. **Ações sensíveis = alçada + senha + motivo** (seção 5), além da permissão do perfil.

Perfis e permissões ficam no código, e não em tabelas editáveis pela tela. Para o tamanho do projeto é mais simples de testar e auditar.

## 4. Matriz tela/ação × perfil

Legenda: **✔** pode · **✔ᴬ** pode dentro da alçada do perfil (seção 5) · **🔑F** precisa da senha de um Fiscal, Gerente ou Administrador · **🔑G** precisa da senha de um Gerente ou Administrador · **—** sem acesso.

| Tela / recurso | Ação | Endpoint atual | DEV | Admin | Gerente | Fiscal | Atendente | Confeiteiro | Financeiro |
| --- | --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Visão geral** | Visualizar | `GET /sales`, `/expenses`, `/products` | ✔ ¹ | ✔ | ✔ | — | — | — | ✔ |
| **Produtos e estoque** | Visualizar (lista, busca, código de barras) | `GET /products`, `/products/:id`, `/products/by-barcode` | ✔ ¹ | ✔ | ✔ | ✔ ² | ✔ ² | ✔ | ✔ |
| | Cadastrar | `POST /products` | ✔ ¹ | ✔ | ✔ | — | — | ✔ ⁶ | — |
| | Editar dados (nome, código, estoque mínimo) | `PATCH /products/:id` | ✔ ¹ | ✔ | ✔ | — | — | ✔ | — |
| | Alterar **preço de venda** | `PATCH /products/:id` | ✔ ¹ | ✔ | ✔ | — | — | — | — |
| | Aprovar preço e ativar produto cadastrado pelo Confeiteiro *(novo)* | `PATCH /products/:id` | ✔ ¹ | ✔ | ✔ | — | — | — | — |
| | Inativar | `DELETE /products/:id` | ✔ ¹ | ✔ | ✔ | — | — | — | — |
| | Entrada de estoque (produção do dia) | `POST /products/:id/stock-entries` | ✔ ¹ | ✔ | ✔ | — | — | ✔ | — |
| | Ajuste manual de estoque, perda ou quebra *(futuro)* | — | ✔ ¹ | ✔ | ✔ | — | — | 🔑G | — |
| | Imprimir etiquetas | `POST /labels` | ✔ ¹ | ✔ | ✔ | ✔ | ✔ | ✔ | — |
| | Histórico de movimentações *(futuro)* | — | ✔ ¹ | ✔ | ✔ | — | — | ✔ | ✔ |
| **Promoções** *(futuro)* | Cadastrar, editar, encerrar | — | ✔ ¹ | ✔ | ✔ | — | — | — | — |
| | Aplicar no caixa | automático na venda | ✔ | ✔ | ✔ | ✔ | ✔ | — | — |
| **Vendas / caixa** | Visualizar | `GET /sales`, `/sales/:id` | ✔ ¹ | ✔ | ✔ | ✔ ³ | ✔ ³ | — | ✔ |
| | Registrar venda | `POST /sales` | ✔ ¹ | ✔ | ✔ | ✔ | ✔ | — | — |
| | Dar desconto manual | `POST /sales` | ✔ ¹ | ✔ | ✔ | ✔ᴬ | 🔑F | — | — |
| | Remover item já bipado *(futuro, PDV)* | — | ✔ ¹ | ✔ | ✔ | ✔ | 🔑F | — | — |
| | Cancelar venda (hoje: excluir) | `DELETE /sales/:id` | ✔ ¹ | ✔ | ✔ | ✔ᴬ | 🔑F | — | — |
| | Estorno *(futuro, Pix/cartão)* | — | ✔ ¹ | ✔ | ✔ | ✔ᴬ | 🔑F | — | 🔑G |
| **Despesas** | Visualizar | `GET /expenses`, `/expenses/:id` | ✔ ¹ | ✔ | ✔ | — | — | ✔ ⁴ | ✔ |
| | Lançar | `POST /expenses` | ✔ ¹ | ✔ | ✔ | — | — | ✔ ⁴ | ✔ |
| | Editar | `PATCH /expenses/:id` | ✔ ¹ | ✔ | — | — | — | — | ✔ |
| | Excluir | `DELETE /expenses/:id` | ✔ ¹ | ✔ | — | — | — | — | ✔ |
| **Relatórios** | Visualizar e exportar CSV | `GET /reports/*` | ✔ ¹ | ✔ | ✔ | — | — | — | ✔ |
| | Descontos e cancelamentos por operador e por autorizador *(futuro)* | — | ✔ ¹ | ✔ | ✔ | — | — | — | ✔ |
| **Dashboards** *(futuro)* | Vendas | — | ✔ ¹ | ✔ | ✔ | — | — | — | ✔ |
| | Financeiro | — | ✔ ¹ | ✔ | — | — | — | — | ✔ |
| **Usuários da empresa** | Visualizar, criar, editar, desativar e atribuir perfil | `GET/POST/PATCH /users` | ✔ | ✔ ⁵ | — | — | — | — | — |
| **Empresas** | Visualizar, criar, editar | `/companies` | ✔ | — | — | — | — | — | — |
| **Auditoria** *(futuro)* | Visualizar e exportar | — | ✔ | ✔ | — | — | — | — | — |
| **Aparência da loja** *(futuro)* | Visualizar e editar | — | ✔ | ✔ | — | — | — | — | — |
| **Solicitar acesso** *(futuro)* | Pedir ao Administrador | — | — | — | ✔ | ✔ | ✔ | ✔ | ✔ |

1. **DEV na operação:** hoje o Super admin não acessa produtos, vendas, despesas nem relatórios. Proposta: o DEV escolhe a empresa (como já faz na tela de usuários) e passa a ver as telas dela com poderes de Administrador, com tudo registrado na auditoria como suporte.
2. **Fiscal e Atendente** consultam produtos para vender (preço, estoque, código de barras), mas **não veem o custo**. O backend omite o campo para esses perfis.
3. **Atendente** vê só as vendas **do dia** registradas por ele. **Fiscal** vê as vendas do dia de todos os caixas.
4. **Confeiteiro** só vê e lança despesas das categorias de produção: Ingredientes e Embalagens. As demais (contas fixas, transporte etc.) ficam com Gerente, Financeiro e Administrador.
5. **Administrador** atribui Administrador, Gerente, Fiscal, Atendente, Confeiteiro e Financeiro na própria empresa. Não cria DEV.
6. **Confeiteiro** cadastra o produto com um **preço sugerido**, mas o produto nasce **inativo** (não aparece no caixa). O Gerente ou o Administrador confere o preço e ativa o produto. Depois disso, só Gerente e Administrador alteram o preço.

## 5. Ações sensíveis: alçadas, senha e motivo

Segue o modelo das grandes redes de varejo: o caixa não decide desconto nem cancelamento sozinho, quem libera é o fiscal ou o gerente, cada um até um limite, e tudo fica registrado.

### Desconto vem primeiro do sistema

Promoções *(futuro)* são cadastradas antes pelo Gerente ou Administrador (produto, preço promocional, período). O caixa aplica sozinho ao registrar o produto, **sem senha**. O desconto manual fica para exceções.

### Alçadas por perfil

| Ação | Fiscal | Gerente | Administrador / DEV |
| --- | --- | --- | --- |
| Desconto manual | até **10%** do subtotal da venda | sem limite | sem limite |
| Remover item já bipado | sem limite | sem limite | sem limite |
| Cancelar venda | vendas de até **R$ 100,00**, do mesmo dia | qualquer valor, até **7 dias** | sem limite |
| Estorno | até **R$ 100,00** | qualquer valor | sem limite |
| Ajuste de estoque para baixo | — | sem limite | sem limite |

Os valores são uma proposta inicial (seção 8) e podem virar configuração da empresa depois.

### Como funciona no caixa

- O Atendente não dá desconto nem cancela sozinho, de nenhum valor. A tela abre um modal pedindo **usuário e senha** de quem pode liberar (🔑F ou 🔑G na matriz).
- Se a ação passa da alçada do Fiscal, o modal só aceita senha de **Gerente** ou **Administrador**.
- O Fiscal ou Gerente fazendo a ação no próprio login, dentro da sua alçada, não precisa de senha extra.
- A API confere a senha e devolve uma **autorização de curta duração** (sugestão: 2 minutos), válida para **uma** ação e um alvo. Quem autoriza não fica logado no caixa.
- Quem autoriza precisa estar ativo e ser da mesma empresa (DEV em suporte).
- Senha errada conta para o bloqueio por tentativas que já existe no login (`LoginAttemptsService`).

### Motivo obrigatório

Desconto manual, remoção de item, cancelamento, estorno e ajuste de estoque pedem um **motivo** escolhido numa lista:

- Produto avariado
- Perto do vencimento
- Cortesia
- Erro de registro
- Cliente desistiu
- Outro (com texto obrigatório)

### Registro e acompanhamento

- A auditoria grava: ação, venda/produto, valor, motivo, **quem pediu** (operador), **quem autorizou**, perfil de cada um, data e hora.
- O relatório de descontos e cancelamentos por operador e por autorizador *(futuro)* ajuda o Gerente e o Financeiro a encontrar abusos.

## 6. Quem atribui perfis e telas

| Quem | Pode atribuir | Onde |
| --- | --- | --- |
| DEV | Qualquer perfil, menos DEV, em qualquer empresa | `PATCH /companies/:companyId/users/:id` |
| Administrador | Administrador, Gerente, Fiscal, Atendente, Confeiteiro, Financeiro na própria empresa | `POST /users`, `PATCH /users/:id` |
| Demais perfis | Ninguém | — |

Regras que já existem em `UsersService` e continuam valendo:

- O Administrador não pode se rebaixar nem se desativar.
- A empresa precisa ter pelo menos um Administrador ativo.
- Administrador sempre tem todas as telas.
- DEV nasce só pelo seed `backend/src/database/seeds/ensure-super-admin.ts`. Não é criado, rebaixado nem excluído pela interface.

Novo: usuário novo de um perfil começa com **todas as telas do teto do perfil**, e não com todas as telas do sistema. Toda mudança de perfil ou de telas vai para a auditoria.

## 7. O que muda no código (para os próximos cards)

Só como orientação. Nada disso faz parte deste card.

- **Backend (card RBAC / perfis):** migration acrescentando `manager`, `cashier_supervisor`, `attendant`, `baker` e `finance` ao enum `user_role` e convertendo `staff` em `manager`; mapa perfil → permissões em `common/`; decorator por permissão (ex.: `sales.cancel`) no lugar de `@Roles`; `ScreensGuard` passa a valer para os cinco perfis novos; omitir custo para Fiscal e Atendente; filtro de categoria de despesa para o Confeiteiro; separar alteração de preço da edição do produto; produto cadastrado pelo Confeiteiro nasce inativo até o Gerente aprovar o preço.
- **Senha, alçadas e motivo:** card "Status da venda, cancelamento e senha de Gerente" (passa a aceitar a senha do Fiscal dentro da alçada).
- **Promoções:** card novo, a criar.
- **Registro:** card "Log de auditoria das ações do sistema" (gravar operador, autorizador e motivo).
- **Frontend:** `UserRole`, `CompanyRole` e `ROLE_LABELS` com os perfis novos; seleção de perfil na tela de Usuários mostrando só as telas do teto; guards de rota e menu lendo o mesmo mapa; modal de acesso negado.
- **Testes:** um teste por perfil nos endpoints principais (pode / não pode).

## 8. Pontos para o grupo decidir

1. Os cinco perfis novos (Gerente, Fiscal de caixa, Atendente, Confeiteiro, Financeiro) cobrem a confeitaria?
2. As alçadas da seção 5 (Fiscal: desconto até 10%, cancelamento e estorno até R$ 100,00; Gerente: cancelamento até 7 dias) servem como ponto de partida?
3. `staff` vira **Gerente** na migração, ou o grupo prefere começar todos como Atendente (mais seguro, mas tira acesso de quem usa Produtos e Despesas hoje)?
4. O DEV passa a acessar a operação das empresas (nota 1)?
