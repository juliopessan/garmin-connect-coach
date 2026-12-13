"""
Login no Garmin Connect a partir do app (função Python da Vercel).

Chamada só de servidor para servidor pela rota Next.js /api/garmin/connect,
com "Authorization: Bearer <INGEST_SECRET>". Nunca guarda nem registra
e-mail, senha ou tokens: devolve a sessão para o app gravar no banco.

POST {"action": "start", "email": "...", "password": "..."}
POST {"action": "mfa", "client_state": {...}, "code": "123456"}

Respostas: {"status": "ok", "session": "<json>"}
           {"status": "needs_mfa", "client_state": {...}}
           {"status": "error", "code": "...", "message": "..."}
"""
import hmac
import json
import os
from http.server import BaseHTTPRequestHandler

from garminconnect import (
    Garmin,
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
)

MAX_BODY = 64 * 1024


def _authorized(header: str) -> bool:
    secret = os.environ.get("INGEST_SECRET", "")
    if len(secret) < 24 or not header.startswith("Bearer "):
        return False
    return hmac.compare_digest(header[7:].encode(), secret.encode())


def _login(payload: dict) -> dict:
    action = payload.get("action")
    try:
        if action == "start":
            email = str(payload.get("email") or "").strip()
            password = str(payload.get("password") or "")
            if not email or not password:
                return {"status": "error", "code": "missing", "message": "Informe e-mail e senha."}
            garmin = Garmin(email, password, return_on_mfa=True)
            status, state = garmin.login()
            if status == "needs_mfa":
                return {"status": "needs_mfa", "client_state": state}
            return {"status": "ok", "session": garmin.client.dumps()}

        if action == "mfa":
            state = payload.get("client_state")
            code = str(payload.get("code") or "").strip()
            if not isinstance(state, dict) or not code:
                return {"status": "error", "code": "missing", "message": "Informe o código de verificação."}
            garmin = Garmin(return_on_mfa=True)
            garmin.resume_login(state, code)
            return {"status": "ok", "session": garmin.client.dumps()}

        return {"status": "error", "code": "bad_request", "message": "Ação inválida."}

    except GarminConnectAuthenticationError:
        if action == "mfa":
            return {"status": "error", "code": "mfa_invalid", "message": "Código de verificação inválido ou expirado."}
        return {"status": "error", "code": "bad_credentials", "message": "E-mail ou senha do Garmin Connect incorretos."}
    except GarminConnectTooManyRequestsError:
        return {"status": "error", "code": "rate_limited", "message": "A Garmin limitou as tentativas. Espere alguns minutos."}
    except GarminConnectConnectionError:
        return {
            "status": "error",
            "code": "blocked",
            "message": "A Garmin recusou a conexão vinda do servidor. Tente de novo mais tarde ou use o script no computador (README).",
        }
    except Exception as e:  # nunca devolve detalhes que possam conter dados da conta
        print(f"[garmin_login] falha inesperada: {type(e).__name__}")
        return {"status": "error", "code": "unexpected", "message": "Falha inesperada ao falar com a Garmin."}


class handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: dict) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self) -> None:
        if not _authorized(self.headers.get("Authorization", "")):
            return self._send(401, {"status": "error", "code": "unauthorized", "message": "não autorizado"})
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return self._send(400, {"status": "error", "code": "bad_request", "message": "Corpo inválido."})
        try:
            payload = json.loads(self.rfile.read(length))
        except ValueError:
            return self._send(400, {"status": "error", "code": "bad_request", "message": "JSON inválido."})
        result = _login(payload if isinstance(payload, dict) else {})
        self._send(200, result)

    def do_GET(self) -> None:
        self._send(405, {"status": "error", "code": "method", "message": "Use POST."})

    def log_message(self, *args) -> None:  # silencia o log padrão (evita registrar dados)
        return
