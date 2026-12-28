# Doce Gestão: frontend

Interface web do Doce Gestão, feita com **Vue 3 + TypeScript + Vite + Pinia + Vue Router**. Todos os dados vêm da API do backend (`backend/`), que grava no PostgreSQL. O navegador guarda apenas o token de sessão.

## Requisitos

- Node.js LTS (Node 22.12 ou superior, exigido pelo Vitest)
- A API rodando: siga o [README do backend](../backend/README.md) ou suba tudo com Docker pelo [README da raiz](../README.md)

## Como executar

1. Com a API rodando em `http://localhost:3000/api`, abra um terminal na pasta `frontend`.
2. Instale as dependências:

   ```bash
   npm install
   ```

3. Inicie o projeto:

   ```bash
   npm run dev
   ```

4. Abra no navegador o endereço mostrado pelo Vite (normalmente `http://localhost:5173`).
5. Entre com o **código da empresa**, o **usuário** e a **senha** de um administrador ou colaborador.

Se a API estiver em outro endereço, crie `frontend/.env` a partir de `frontend/.env.example` e ajuste `VITE_API_URL`.

## Gerar versão de produção

```bash
npm run build
```

Os arquivos finais serão gerados na pasta `dist`. No Docker, o container `doce-gestao-frontend` serve esses arquivos pelo Nginx e repassa `/api` para o backend.

## Testes

Os testes usam o [Vitest](https://vitest.dev/) e ficam ao lado do código, com o sufixo `.spec.ts` (ex.: `src/utils/format.spec.ts`).

```bash
npm test            # roda todos os testes uma vez
npm run test:watch  # roda de novo a cada alteração
```

## Outros scripts

```bash
npm run lint          # ESLint
npm run format        # aplica o Prettier em src/
npm run format:check  # confere a formatação sem alterar
```

## Funcionalidades

- **Login** com código da empresa, usuário e senha, com aviso de espera quando a API bloqueia por muitas tentativas.
- **Visão geral** com filtros diário, semanal e mensal: faturamento, resumo financeiro, produtos mais vendidos, vendas recentes e alerta de estoque.
- **Produtos e estoque**: cadastro, edição, busca por nome, desativação (o produto sai das vendas e mantém o histórico), custo, preço, margem bruta, estoque mínimo e entrada de estoque.
- **Vendas**: carrinho, desconto e forma de pagamento. A API baixa o estoque ao registrar a venda e devolve as unidades quando a venda é excluída.
- **Despesas**: cadastro por categoria e histórico.
- **Relatórios** por período (hoje, últimos 7 dias, este mês ou personalizado): financeiro, vendas por produto, despesas, formas de pagamento e estoque atual, com exportação em CSV.
- **Usuários**: o administrador cadastra pessoas, troca nome, senha e perfil, escolhe as telas liberadas e desativa ou reativa usuários.

## Perfis de acesso

- **Administrador**: acessa todas as telas, exclui vendas e despesas e gerencia os usuários da empresa.
- **Colaborador**: acessa só as telas que o administrador liberou e não exclui vendas nem despesas.

As regras valem na API; o frontend só esconde o que o perfil não pode usar. Os detalhes estão na seção "Perfis de acesso" do [README do backend](../backend/README.md).

## Observações

- O lucro líquido do relatório financeiro desconta o custo de cada produto no momento da venda e as despesas lançadas no período. Impostos, taxas de cartão, pró-labore e outros custos devem ser cadastrados como despesas quando aplicáveis.
- Chamadas HTTP ficam em `src/services/` e o estado das telas nas stores Pinia (`src/stores/`). As regras de código estão no [CONTRIBUTING.md](../CONTRIBUTING.md).
