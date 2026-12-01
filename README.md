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

3. Acesse o frontend em http://localhost:8080. O Nginx do frontend repassa `/api` para o backend, então não é preciso configurar CORS.

Comandos úteis:

```bash
docker compose logs -f backend      # logs da API
docker compose down                 # para os containers
docker compose exec backend npx typeorm -d dist/database/data-source.js migration:run   # aplica migrations
```

Para ver o Swagger (`/api/docs`), suba com `NODE_ENV=development docker compose up -d`. As portas podem ser trocadas com `BACKEND_PORT` e `FRONTEND_PORT`.
