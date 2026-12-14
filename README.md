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
