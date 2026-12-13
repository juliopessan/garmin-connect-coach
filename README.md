# Garmin Coach 🏃

Treinador pessoal com IA (Claude via Vercel AI Gateway) que lê sono, HRV, Body Battery,
FC de repouso e treinos, calcula prontidão e carga (ACWR) e conversa com você sobre o plano.

## Como rodar
```bash
cp .env.example .env.local   # preencha as chaves
npm install && npm run dev
```
Sem `GARMIN_CLIENT_ID`/`GARMIN_CLIENT_SECRET`, o app roda em **modo demo** com dados simulados.
O chat precisa de `AI_GATEWAY_API_KEY`.

## Peças
| Arquivo | O que faz |
|---|---|
| `src/lib/garmin/oauth.ts` | OAuth 2.0 PKCE + renovação de token |
| `src/lib/garmin/client.ts` | Health API (backfill), Training API (enviar treino ao relógio), deregistration |
| `src/app/api/garmin/webhook/[kind]` | Recebe os PUSH da Garmin (dailies, sleeps, hrv, activities) |
| `src/app/gravar` | **GPS do celular** para pulseiras sem GPS (ex.: Cirqa Band) |
| `src/lib/coach/metrics.ts` | TRIMP, ACWR, prontidão |
| `src/app/api/chat` | Coach (Claude) com ferramentas sobre seus dados |

## Configurar no portal Garmin
- Redirect URI: `{APP_URL}/api/auth/garmin/callback`
- Endpoints de push: `{APP_URL}/api/garmin/webhook/{dailies|sleeps|hrv|activities}`
- Confira os caminhos em `src/lib/garmin/config.ts` com a documentação recebida na aprovação.

## Limitações conhecidas
- `store.ts` grava em arquivo JSON (bom para local; em produção, troque por um banco).
- App single-user.
- GPS no navegador para com a tela bloqueada (o app mantém a tela acesa via Wake Lock).
  Para gravar em segundo plano será preciso um app nativo/PWA instalado.
