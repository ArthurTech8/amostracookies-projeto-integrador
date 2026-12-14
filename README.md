Link do Trello
- https://trello.com/b/2ztEJZZN

## Rodando com Docker

O projeto sobe em dois containers separados:

| Container | Pasta | Porta | O que roda |
| --- | --- | --- | --- |
| `doce-gestao-backend` | `backend/` | 3000 | API NestJS (`/api`) |
| `doce-gestao-frontend` | `doce-gestao/` | 8080 | Vue compilado servido pelo Nginx |

O banco continua no PostgreSQL do alwaysdata (não há container de banco).

1. Crie o `backend/.env` a partir do `backend/.env.example` (ou use o `.env` da raiz).
2. Suba tudo:

   ```bash
   docker compose up -d --build
   ```

   Antes do backend sobe o container `doce-gestao-migrate`, que aplica as migrations pendentes (`npm run migration:run:prod`) e encerra. O backend só inicia se as migrations terminarem sem erro.

3. Acesse o frontend em http://localhost:8080. O Nginx do frontend repassa `/api` para o backend, então não é preciso configurar CORS.

Comandos úteis:

```bash
docker compose logs -f backend      # logs da API
docker compose down                 # para os containers
docker compose logs migrate         # saída das migrations
docker compose run --rm migrate     # aplica migrations novas sem reiniciar o resto
```

Para ver o Swagger (`/api/docs`), suba com `NODE_ENV=development docker compose up -d`. As portas podem ser trocadas com `BACKEND_PORT` e `FRONTEND_PORT`.

## Banco de desenvolvimento e banco de teste

O time usa dois bancos PostgreSQL no alwaysdata. A API, as migrations e os seeds usam o banco que estiver no `DATABASE_URL` do `.env`, e só um fica ativo por vez.

| Banco | Para que serve | Quais migrations recebe |
| --- | --- | --- |
| Desenvolvimento (compartilhado) | Uso diário do time | Só as que já entraram em `Dev` |
| Teste | Experimentar migrations novas da sua branch | As da branch que está sendo testada |

Os testes automáticos (`npm test` e `npm run test:e2e`) não usam nenhum dos dois: os repositórios são substituídos por versões em memória.

### Trocando de banco

O `backend/.env` pode ter as duas linhas de `DATABASE_URL`, mas só uma pode ficar ativa; a outra fica comentada com `#`:

```env
DATABASE_URL=postgresql://...            # desenvolvimento (ativo)
# DATABASE_URL=postgresql://...          # teste
```

- **Nunca deixe as duas ativas.** Não dá erro: vale a que estiver mais embaixo no arquivo, e você pode estar no banco errado sem perceber.
- **Reinicie o que estiver rodando depois de trocar.** O `.env` só é lido quando o processo inicia:
  - `npm run start:dev`: o `--watch` não percebe mudança no `.env`. Pare com `Ctrl+C` e rode de novo.
  - `migration:run`, `migration:revert` e `seed:super-admin` leem o `.env` a cada execução e já usam o banco novo.
  - Docker: recrie os containers com `docker compose up -d --force-recreate`. O `migrate` roda de novo, já no banco novo.

### Como a migration chega a um banco

O `migration:run` não sabe em que branch você está. Ele aplica **todo arquivo de migration que existe na pasta do checkout atual** e que ainda não está registrado na tabela `migrations` **do banco do `DATABASE_URL`**. Cada banco tem a própria tabela `migrations`, então ter aplicado uma migration no banco de teste não muda nada no de desenvolvimento.

Ou seja: se você estiver na branch de uma migration nova com o banco de **desenvolvimento** ativo e rodar `migration:run` ou subir o Docker, **a migration é aplicada no banco do time**.

| Comando | Aplica migrations? |
| --- | --- |
| `npm run migration:run` | **Sim** |
| `docker compose up` (serviço `migrate`) | **Sim** |
| `npm run start:dev` / `npm run start:prod` | Não (`migrationsRun: false`) |
| `npm run typeorm -- migration:show` | Não, só lista |
| `npm run migration:generate` | Não, só cria o arquivo (lê o banco para comparar) |

Na dúvida, rode `npm run typeorm -- migration:show` antes: ele lista as migrations aplicadas (`[X]`) e pendentes (`[ ]`) no banco ativo. Se aparecer pendente uma migration que ainda não está em `Dev`, troque para o banco de teste ou volte para a branch `Dev` antes de rodar `migration:run` ou subir o Docker. Para trabalhar no banco de desenvolvimento, prefira uma branch sem migrations novas.

O banco de produção segue a mesma lógica: só recebe as migrations do código que o deploy roda. Nenhum dev aponta o `.env` para produção.

### Preparando o banco de teste pela primeira vez

O banco de teste é criado vazio no alwaysdata; as tabelas vêm das migrations, sem nada manual.

```bash
cd backend
# com a linha do banco de teste ativa no .env
npm run migration:run            # cria todas as tabelas
npm run seed:super-admin         # cria o seu usuário super admin
npm run typeorm -- migration:show
```

### Testando uma migration nova

1. No `backend/.env`, comente o `DATABASE_URL` do banco de desenvolvimento e ative o do banco de teste (veja o `backend/.env.example`). Reinicie o que estiver rodando.
2. Gere e aplique a migration:

   ```bash
   cd backend
   npm run migration:generate -- src/database/migrations/<Nome>
   npm run migration:run          # ou: docker compose up -d --build --force-recreate
   ```

3. Teste a API e o frontend normalmente.
4. Antes de trocar de branch, desfaça as migrations que só existem nela, uma por vez, com `npm run migration:revert`. Assim o banco de teste volta a ficar igual a `Dev` para o próximo teste.
5. Volte o `DATABASE_URL` para o banco de desenvolvimento e reinicie o que estiver rodando.

Quando o PR com a migration entra em `Dev`, quem fez o merge aplica a migration no banco de desenvolvimento com `npm run migration:run` (ou `docker compose up`), já na branch `Dev`.
