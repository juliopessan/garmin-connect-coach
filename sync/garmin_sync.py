"""
Sincroniza Garmin Connect -> Garmin Coach. Roda no GitHub Actions.

Variáveis: APP_URL, INGEST_SECRET e SYNC_DAYS (padrão 3; use 28 na primeira vez).
Busca a sessão salva no app, baixa sono, HRV, Body Battery e atividades,
envia para /api/ingest e grava de volta a sessão renovada.
"""
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone

from garminconnect import Garmin, GarminConnectAuthenticationError

from common import api


def activity_type(type_key: str) -> str:
    k = (type_key or "").lower()
    if "run" in k:
        return "RUNNING"
    if "cycl" in k or "bik" in k:
        return "CYCLING"
    if "walk" in k or "hik" in k:
        return "WALKING"
    if "swim" in k:
        return "SWIMMING"
    return k.upper() or "OTHER"


def gmt_to_epoch(s: str | None) -> int | None:
    if not s:
        return None
    return int(datetime.strptime(s[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp())


def clean(d: dict) -> dict:
    return {k: v for k, v in d.items() if v is not None}


def main() -> None:
    days = max(1, min(int(os.environ.get("SYNC_DAYS") or 3), 90))

    res = api("GET", "/api/ingest/session")
    if res.status_code == 404:
        sys.exit("O app ainda não tem sessão do Garmin. Rode sync/garmin_login.py no seu computador.")
    res.raise_for_status()
    session = res.json()["session"]

    garmin = Garmin()
    try:
        garmin.login(tokenstore=session)
    except GarminConnectAuthenticationError:
        sys.exit("Sessão do Garmin expirada ou recusada. Rode sync/garmin_login.py de novo.")

    today = date.today()
    dates = [(today - timedelta(days=i)).isoformat() for i in range(days - 1, -1, -1)]
    dailies, sleeps, hrv = [], [], []

    for d in dates:
        try:
            s = garmin.get_stats(d) or {}
            if s.get("calendarDate"):
                dailies.append(clean({
                    "calendarDate": d,
                    "steps": s.get("totalSteps") or 0,
                    "restingHeartRateInBeatsPerMinute": s.get("restingHeartRate"),
                    "averageStressLevel": s.get("averageStressLevel") if (s.get("averageStressLevel") or -1) >= 0 else None,
                    "bodyBatteryChargedValue": s.get("bodyBatteryChargedValue"),
                    "bodyBatteryDrainedValue": s.get("bodyBatteryDrainedValue"),
                    "bodyBatteryHighestValue": s.get("bodyBatteryHighestValue"),
                    "bodyBatteryLowestValue": s.get("bodyBatteryLowestValue"),
                    "activeKilocalories": s.get("activeKilocalories"),
                }))

            dto = (garmin.get_sleep_data(d) or {}).get("dailySleepDTO") or {}
            if dto.get("sleepTimeSeconds"):
                score = ((dto.get("sleepScores") or {}).get("overall") or {}).get("value")
                sleeps.append(clean({
                    "calendarDate": d,
                    "durationInSeconds": dto["sleepTimeSeconds"],
                    "deepSleepDurationInSeconds": dto.get("deepSleepSeconds"),
                    "remSleepInSeconds": dto.get("remSleepSeconds"),
                    "overallSleepScore": {"value": score} if score is not None else None,
                }))

            h = ((garmin.get_hrv_data(d) or {}).get("hrvSummary")) or {}
            if h.get("lastNightAvg") is not None:
                hrv.append(clean({"calendarDate": d, "lastNightAvg": h.get("lastNightAvg"), "lastNight5MinHigh": h.get("lastNight5MinHigh")}))
        except Exception as e:  # um dia com problema não derruba a sincronização
            print(f"aviso: falha ao ler {d}: {type(e).__name__}")
        time.sleep(0.3)  # gentil com a API

    activities = []
    for a in garmin.get_activities_by_date(dates[0], dates[-1]) or []:
        start = gmt_to_epoch(a.get("startTimeGMT"))
        if not start or not a.get("duration"):
            continue
        activities.append(clean({
            "summaryId": f"garmin-{a['activityId']}",
            "activityType": activity_type((a.get("activityType") or {}).get("typeKey", "")),
            "activityName": a.get("activityName"),
            "startTimeInSeconds": start,
            "durationInSeconds": int(a["duration"]),
            "distanceInMeters": a.get("distance"),
            "averageHeartRateInBeatsPerMinute": a.get("averageHR"),
            "maxHeartRateInBeatsPerMinute": a.get("maxHR"),
            "averageSpeedInMetersPerSecond": a.get("averageSpeed"),
            "activeKilocalories": a.get("calories"),
            "source": "garmin-connect",
        }))

    res = api("POST", "/api/ingest", json={"dailies": dailies, "sleeps": sleeps, "hrv": hrv, "activities": activities, "days": days})
    res.raise_for_status()
    print(f"Enviado ({days} dias):", res.json().get("counts"))

    # A biblioteca pode ter renovado os tokens: grava a versão atual de volta.
    new_session = garmin.client.dumps()
    if new_session != session:
        api("PUT", "/api/ingest/session", json={"session": new_session}).raise_for_status()
        print("Sessão renovada e salva.")


if __name__ == "__main__":
    main()
