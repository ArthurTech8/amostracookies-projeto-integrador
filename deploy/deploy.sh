#!/usr/bin/env bash
# Publica na VPS a versão atual da branch main.
# Uso (na VPS, dentro da pasta do repositório, ex.: /opt/doce-gestao): bash deploy/deploy.sh
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.prod.yml"

if [ ! -f backend/.env.production ]; then
  echo "Falta o backend/.env.production. Copie o backend/.env.production.example e preencha." >&2
  exit 1
fi

echo "==> Baixando a versão mais recente da main"
git pull --ff-only origin main

echo "==> Gerando as imagens"
$COMPOSE build

echo "==> Subindo os containers (as migrations rodam antes do backend)"
$COMPOSE up -d

echo "==> Apagando imagens antigas que sobraram"
docker image prune -f

$COMPOSE ps
