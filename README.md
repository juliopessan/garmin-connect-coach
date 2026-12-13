# Garmin Coach 🏃

Treinador pessoal com IA (Claude via Vercel AI Gateway) que lê sono, HRV, Body Battery,
FC de repouso e treinos do Garmin Connect, calcula prontidão e carga (ACWR) e conversa sobre o plano.

## Arquitetura (uso pessoal)

```
Garmin Connect ──(garminconnect, GitHub Actions de hora em hora)──▶ /api/ingest ──▶ SQLite (Turso)
                                                                                     │
Celular (GPS) ──▶ /api/activities ───────────────────────────────────────────────────┤
                                                                                     ▼
                                                              Painel + Coach (Claude)
```

- **Banco:** SQLite. Local: `.data/coach.db`. Produção: Turso (SQLite hospedado).
- **Garmin:** acesso **não oficial** via [`garminconnect`](https://github.com/cyberjunky/python-garminconnect),
  para uso pessoal. Não é autorizado pela Garmin e pode quebrar quando ela mudar o login.
- A senha do Garmin **nunca** sai do seu computador; o app guarda só a sessão (tokens),
  que o sincronizador renova e grava de volta a cada execução.

## Configuração (uma vez)

1. **Banco:** na Vercel, *Storage / Marketplace* → **Turso** → conecte ao projeto
   (cria `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`).
2. **Senha do sincronizador:** gere com `openssl rand -hex 32` e salve como `INGEST_SECRET`
   nas variáveis da Vercel **e** como secret do repositório no GitHub.
3. **Secrets do GitHub** (*Settings → Secrets and variables → Actions*):
   `APP_URL` = `https://garmin-connect-coach.vercel.app` e `INGEST_SECRET`.
4. **Redeploy** na Vercel (variáveis novas só valem no próximo deploy).
5. **Login no Garmin**, no seu computador:
   ```bash
   pip install -r sync/requirements.txt
   cd sync && APP_URL=https://garmin-connect-coach.vercel.app INGEST_SECRET=... python garmin_login.py
   ```
6. **Primeira sincronização:** GitHub → *Actions* → *Garmin sync* → *Run workflow* com `28` dias.
   Depois roda sozinho a cada hora.

Se a sessão expirar, o workflow falha com a mensagem "rode garmin_login.py de novo".

## Rodar local
```bash
cp .env.example .env.local
npm install && npm run dev
```
Sem dados sincronizados, o app fica em **modo demo**. O chat precisa de `AI_GATEWAY_API_KEY`.

## Peças
| Caminho | O que faz |
|---|---|
| `sync/garmin_login.py` | Login único (com MFA) e envio da sessão ao app |
| `sync/garmin_sync.py` | Baixa os dados do Garmin Connect e envia para `/api/ingest` |
| `.github/workflows/garmin-sync.yml` | Agenda a sincronização (de hora em hora) |
| `src/app/api/ingest` | Recebe dados e guarda a sessão (protegido por `INGEST_SECRET`) |
| `src/lib/store.ts` | SQLite (libSQL/Turso) |
| `src/app/gravar` | GPS do celular para pulseiras sem GPS |
| `src/lib/coach/metrics.ts` | TRIMP, ACWR (só com ≥21 dias de histórico), prontidão |
| `src/app/api/chat` | Coach (Claude) com ferramentas sobre seus dados |
| `src/lib/garmin/oauth.ts` | API oficial (opcional, exige o programa de desenvolvedor) |
