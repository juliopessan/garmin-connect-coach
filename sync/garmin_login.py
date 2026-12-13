"""
Login único no Garmin Connect (uso pessoal, acesso não oficial).

Rode no SEU computador:
    pip install -r sync/requirements.txt
    APP_URL=https://garmin-connect-coach.vercel.app INGEST_SECRET=... python sync/garmin_login.py

Pede e-mail, senha e, se ativado, o código de verificação em duas etapas.
A senha não é salva em lugar nenhum: só a sessão (tokens) vai para o banco do app.
"""
from getpass import getpass

from garminconnect import Garmin

from common import api

email = input("E-mail do Garmin Connect: ").strip()
password = getpass("Senha (não aparece ao digitar): ")

garmin = Garmin(email, password, prompt_mfa=lambda: input("Código de verificação (MFA): ").strip())
garmin.login()
print(f"Login ok: {garmin.full_name or garmin.display_name}")

res = api("PUT", "/api/ingest/session", json={"session": garmin.client.dumps()})
res.raise_for_status()
print("Sessão enviada ao app. Agora rode o workflow 'Garmin sync' no GitHub (Actions → Run workflow).")
