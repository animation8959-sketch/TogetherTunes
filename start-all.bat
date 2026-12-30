@echo off
echo Starting TogetherTunes v2.2 via Docker Compose...
if not exist .env copy .env.example .env
docker compose up --build
pause
