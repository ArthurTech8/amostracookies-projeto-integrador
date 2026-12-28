# Backend Doce Gestão: primeiros passos

Guia para quem acabou de clonar o repositório e vai trabalhar no backend (API NestJS).
Siga os passos na ordem. As regras gerais do projeto estão no [CONTRIBUTING.md](../CONTRIBUTING.md).

> **Banco compartilhado:** todo o time usa **o mesmo banco PostgreSQL no alwaysdata**.
> O que você grava nele aparece para todo mundo. Leia as regras dos passos 4 e 6 antes de começar.

## 1. Pré-requisitos

- **Node.js 20.12 ou mais novo.** Confira com `node -v`.
- npm (vem com o Node) e git.

## 2. Instalar as dependências

```bash
cd backend
npm install
```

## 3. Configurar o `.env`

```bash
cp .env.example .env
```

Abra o `backend/.env` e preencha:

| Variável | O que colocar |
| --- | --- |
| `DATABASE_URL` | Peça ao Arthur **por mensagem privada**. Não coloque em commit, issue, PR nem no chat do time. |
| `DB_SSL` | Deixe `true`. |
| `JWT_SECRET` | Gere um valor só seu (mínimo de 32 caracteres) com o comando abaixo. |
| `JWT_EXPIRES_IN` | Duração do login. Pode deixar `8h`. |
| `PORT` / `CORS_ORIGIN` | Pode deixar os valores do exemplo. |
| `SUPER_ADMIN_USERNAME` | **Seu** usuário de super admin, em minúsculas (ex.: `maria`). |
| `SUPER_ADMIN_PASSWORD` | Uma senha só sua, com 8 a 72 caracteres. |
| `SUPER_ADMIN_NAME` | Seu nome. |

Para gerar o `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

O `.env` nunca é versionado (já está no `.gitignore`). Se ele aparecer no `git status`, não faça commit e avise o time.

## 4. Aplicar as migrations

```bash
npm run migration:run
```

Esse comando cria ou atualiza as tabelas no banco. Pode rodar quantas vezes quiser: quando não há migration pendente, ele não muda nada.

**Regras do banco compartilhado:**

- Rode só migrations que já estão na branch principal do time.
- **Nunca** rode no banco compartilhado uma migration que você acabou de criar na sua branch. Ela mudaria o banco de todo mundo antes da revisão.
- Antes de rodar uma migration nova, avise o time.

## 5. Criar o seu super admin (uma vez só)

```bash
npm run seed:super-admin
```

O script lê `SUPER_ADMIN_USERNAME`, `SUPER_ADMIN_PASSWORD` e `SUPER_ADMIN_NAME` do seu `.env`. Ele mostra uma destas mensagens:

- `Super admin "maria" criado.`: pronto, seu acesso foi criado.
- `Super admin "maria" já existe. Nada foi alterado.`: esse usuário já existia. O script **nunca** troca a senha de quem já existe. Se o usuário não for seu, escolha outro nome no `.env` e rode de novo.

Cada pessoa tem o próprio super admin. **Ninguém compartilha senha de super admin.**

## 6. Subir a API

```bash
npm run start:dev
```

- API: `http://localhost:3000/api`
- Documentação interativa (Swagger): `http://localhost:3000/api/docs`

Para entrar como super admin, chame `POST /api/auth/login` **sem** o campo `companySlug`:

```json
{ "username": "maria", "password": "sua-senha" }
```

Copie o `accessToken` da resposta, clique em **Authorize** no Swagger e cole o token. A partir daí você pode criar empresas em `POST /api/companies`.

**Dados de teste:** use o seu nome no começo do código das empresas que criar (ex.: `maria-teste`, `maria-padaria`). Assim os testes de cada pessoa não se misturam no banco compartilhado.

## 7. Antes de commitar

Rode tudo e corrija o que falhar:

```bash
npm run lint
npm run build
npm test
npm run test:e2e
```

Os testes não usam o banco: dá para rodar sem `.env` preenchido.

## 8. Problemas comuns

| Sintoma | O que fazer |
| --- | --- |
| `Configuração de ambiente inválida` ao subir a API | A mensagem lista as variáveis com problema. Confira o `backend/.env`. |
| Erro de SSL ou de conexão com o banco | Confira `DATABASE_URL` (sem espaços nem aspas) e se `DB_SSL=true`. |
| `EADDRINUSE` na porta 3000 | Outra API já está rodando. Feche-a ou mude `PORT` no `.env`. |
| `process.loadEnvFile is not a function` | Seu Node é antigo. Atualize para 20.12 ou mais novo. |
| O seed diz que o usuário já existe | Veja o passo 5. |

## 9. Frontend (situação atual)

O frontend fica em `frontend/`. Com a API rodando (passo 6), abra **outro terminal**:

```bash
cd frontend
npm install
npm run dev
```

Acesse `http://localhost:5173` e entre com o **código da empresa**, o usuário e a senha de um admin ou colaborador. O super admin não entra pelo frontend: ele usa o Swagger para criar empresas.

O que já usa a API: login, **Produtos e estoque** (cadastro, edição, desativação e entrada de estoque) e **Despesas** (`GET/POST /api/expenses`, `GET/PATCH/DELETE /api/expenses/:id`; só admin altera e exclui). **Vendas** ainda fica no navegador. Até Vendas migrar, uma venda baixa o estoque só na tela, e ao recarregar a página volta o valor do banco.

A API de vendas já existe (`GET/POST /api/sales`, `GET/DELETE /api/sales/:id`, veja no Swagger), mas a tela de Vendas ainda não a usa.

### Perfis de acesso

Cada usuário de uma empresa tem um perfil. As regras valem na API (`@Roles` + `RolesGuard`); o frontend só esconde o que o perfil não pode usar.

| Ação | Administrador (`admin`) | Colaborador (`staff`) |
| --- | --- | --- |
| Ver e cadastrar produtos, estoque, vendas e despesas | Sim | Sim |
| Ver relatórios | Sim | Sim |
| Excluir vendas e despesas | Sim | Não |
| Editar despesas e usar **Lançar agora** | Sim | Não |
| Gerenciar usuários (tela **Usuários**, `GET/POST /api/users`, `PATCH /api/users/:id`) | Sim | Não |

Na tela **Usuários**, o admin cadastra pessoas, troca nome, senha e perfil e desativa ou reativa usuários. Ninguém pode rebaixar nem desativar o próprio usuário, e a empresa precisa ter sempre pelo menos um admin ativo. Um usuário desativado perde o acesso já na próxima requisição.

**Despesas: itens, pacotes e agendamento:**

- `GET` e `POST /api/expense-items` listam e cadastram ingredientes e embalagens (`name` e `baseUnit`: `g`, `ml` ou `un`). Nome que só muda em acento, maiúsculas ou espaços devolve 409.
- Em `ingredients` e `packaging`, `POST /api/expenses` recebe `itemId`, `packageCount` (inteiro), `packageSize` (até 3 casas), `packageUnit` (`kg`, `g`, `l`, `ml` ou `un`, compatível com o item), `packagePrice` e `supplier` (opcional). A API calcula `amount` e grava o nome do item em `description`; se esses dois forem enviados, são ignorados.
- Nas outras categorias, `description` e `amount` são obrigatórios, e enviar item ou pacote devolve 400.
- A resposta traz também `item`, `totalQuantity`, `quantityUnit` e `unitCost` (custo por kg, L ou un, com até 4 casas). Eles são `null` sem item.
- `status` é `scheduled` (data futura) ou `posted` (hoje ou passada), sempre pelo dia de São Paulo. Não é gravado: a despesa entra nos totais sozinha quando o dia chega. `GET /api/expenses` aceita `?status=`, junto ou não com `from` e `to`.
- `POST /api/expenses/:id/post-now` ("Lançar agora") muda a data da agendada para hoje. Se já foi lançada, devolve 409.
- `recurring` é só uma marcação; não gera repetições.
- As agendadas ficam fora da Visão geral e de todos os totais de `/api/reports`.
- A migration `AddItemsAndPackagesToExpenses` não muda as despesas existentes. Ingredientes e embalagens antigos continuam sem item e podem ser editados e salvos assim. Siga as regras do passo 4.

**Produto por unidade ou por peso:**

- `measureUnit` do produto é `unit` (padrão) ou `kg`. Com `kg`, `cost` e `price` são por kg, e `stock`, `minStock` e as quantidades de venda aceitam até 3 casas (gramas). Com `unit`, só números inteiros.
- O valor de cada item da venda (preço × peso) é arredondado em centavos.
- Depois da primeira venda, `measureUnit` não pode mais ser trocado (409).
- A migration `AddMeasureUnitToProducts` deixa os produtos e as vendas existentes como `unit`. Siga as regras do passo 4.

**Código de barras dos produtos** (só na API por enquanto; as telas de etiqueta, cadastro por bipagem e caixa vêm depois):

- Todo produto tem código de barras (`barcode`) e simbologia (`barcodeType`: `ean13`, `ean8` ou `code128`). O código é único dentro da empresa; duas empresas podem usar o mesmo.
- `POST /api/products` aceita `barcode` opcional: EAN-13, EAN-8, UPC-A (gravado como EAN-13, com um 0 na frente) ou Code 128 (até 48 caracteres, sem acento nem espaço). O dígito verificador é conferido. Sem `barcode`, a API gera um EAN-13 interno com prefixo 20 (`2000000000015`, `2000000000022`...), numerado por empresa.
- `PATCH /api/products/:id` troca o código por outro válido. `null` é recusado com 400: o código não pode ser removido.
- `GET /api/products/by-barcode?code=...` busca o produto pelo código lido no leitor. Devolve 400 se o código for inválido, 404 se não estiver cadastrado na empresa e o produto (inclusive inativo; confira `active`) se encontrar.
- Código repetido na mesma empresa devolve 409, com o nome do produto que já usa o código.
- A migration `AddBarcodeToProducts` dá um EAN-13 interno a cada produto que já existe, antes de tornar a coluna obrigatória. Siga as regras do passo 4: não rode essa migration no banco compartilhado antes do merge.

**Etiquetas** (só na API por enquanto; a tela da impressora virtual vem depois):

- `POST /api/labels` recebe `{ "items": [{ "productId": "...", "quantity": 4 }] }` (até 100 produtos e 500 etiquetas por produto) e responde 200. Não grava nada.
- A resposta traz `zpl`, os comandos para a impressora térmica de 300 dpi (etiqueta de 50 × 30 mm = 591 × 354 pontos, com nome, preço e código de barras), e `labels[].layout`, a posição de cada texto e das barras (`modules`: `1` = barra, `0` = espaço) para a impressora virtual desenhar a etiqueta como ela sai na impressora.
- Admins sempre geram etiquetas. Colaboradores precisam da tela **Produtos** liberada; sem ela, a API devolve 403.
- Nome, preço e código vêm do cadastro do produto. Produto de outra empresa devolve 404; produto inativo, 400.
- Nomes longos são quebrados em até 2 linhas e cortados com reticências. Um Code 128 com mais de 21 caracteres não cabe na etiqueta e devolve 400.

Se a API não estiver em `http://localhost:3000/api`, crie `frontend/.env` a partir de `frontend/.env.example` e ajuste `VITE_API_URL`.

## Scripts disponíveis

| Script | Para que serve |
| --- | --- |
| `npm run start:dev` | Sobe a API em modo desenvolvimento (recarrega ao salvar). |
| `npm run build` | Compila para `dist/`. |
| `npm run lint` / `npm run format` | Verifica e formata o código. |
| `npm test` / `npm run test:e2e` | Testes unitários / testes e2e. |
| `npm run migration:run` | Aplica as migrations pendentes. |
| `npm run migration:revert` | Desfaz a última migration. **Não use no banco compartilhado sem combinar com o time.** |
| `npm run migration:generate -- src/database/migrations/<Nome>` | Gera uma migration a partir das entidades. |
| `npm run seed:super-admin` | Cria o seu super admin, se ele ainda não existir. |
