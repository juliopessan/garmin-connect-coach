"""Funções compartilhadas pelos scripts de login e sincronização."""
import os
import sys

import requests


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        sys.exit(f"Defina a variável de ambiente {name}.")
    return value


def app_url() -> str:
    url = env("APP_URL").rstrip("/")
    if not url.startswith("https://") and "localhost" not in url:
        sys.exit("APP_URL precisa usar https:// (a sessão do Garmin trafega por ela).")
    return url


def api(method: str, path: str, **kwargs) -> requests.Response:
    headers = {"Authorization": f"Bearer {env('INGEST_SECRET')}"}
    res = requests.request(method, app_url() + path, headers=headers, timeout=60, **kwargs)
    if res.status_code == 401:
        sys.exit("O app recusou o INGEST_SECRET (401). Confira se é o mesmo nos dois lados.")
    return res
