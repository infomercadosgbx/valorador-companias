"""Calendario semanal de presentación de resultados (menú principal, encima del mapa del mercado).

Escribe data/_calendario_resultados.json (automático, nunca a mano). La SEC no publica fechas
futuras, así que el calendario sale de una API con plan gratuito:
- Finnhub /calendar/earnings (FINNHUB_API_KEY), por semanas: fecha, hora (antes de la apertura /
  tras el cierre), BPA e ingresos estimados y, una vez publicados, los reales.
- Respaldo si Finnhub falla: Alpha Vantage EARNINGS_CALENDAR (ALPHAVANTAGE_API_KEY), solo fecha y,
  si viene, hora; sin ingresos estimados.

Para las compañías que sigues, la fecha de analysis/<T>.json → meta.nextEarnings (la apunta la
revisión tras leer el anuncio de la propia compañía) manda sobre la del proveedor y, si dice
«confirmada», la fecha se marca como confirmada.

Para no cargar la web, del resto solo se guardan las que esperan al menos UMBRAL_MIN de ingresos
en el trimestre (o tienen ingresos estimados desconocidos si la fuente es el respaldo).
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from fetcher.dia_resultados import fecha_analisis

ROOT = Path(__file__).resolve().parent.parent
OUT = "data/_calendario_resultados.json"
FH_BASE = "https://finnhub.io/api/v1"
FH_DOC = "https://finnhub.io/docs/api/earnings-calendar"
AV_URL = "https://www.alphavantage.co/query?function=EARNINGS_CALENDAR&horizon=3month&apikey={k}"
AV_DOC = "https://www.alphavantage.co/documentation/#earnings-calendar"
UMBRAL_MIN = 100e6        # ingresos estimados del trimestre para guardar una compañía que no sigues
SEMANAS_ATRAS = 1
SEMANAS_ADELANTE = 5
HORAS = {"bmo": "bmo", "amc": "amc", "dmh": "dmh",
         "pre-market": "bmo", "post-market": "amc", "before market open": "bmo", "after market close": "amc"}


def lunes(d: date) -> date:
    return d - timedelta(days=d.weekday())


def ventana(hoy: date) -> tuple[date, date]:
    ini = lunes(hoy) - timedelta(weeks=SEMANAS_ATRAS)
    return ini, lunes(hoy) + timedelta(weeks=SEMANAS_ADELANTE, days=4)


def _num(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f else None


def _get(url, opener, sleep, tries=4):
    for i in range(tries):
        try:
            with opener(urllib.request.Request(url, headers={"User-Agent": "valorador"}), timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise RuntimeError("la API rechaza la clave") from e
            if e.code not in (429, 500, 502, 503, 504):
                raise
        except (urllib.error.URLError, TimeoutError):
            pass
        sleep(2 * (2 ** i))
    raise RuntimeError("la API no responde")


def finnhub(key, ini, fin, opener=urllib.request.urlopen, sleep=time.sleep):
    """Una consulta por semana: en temporada de resultados una sola para todo el periodo se queda corta."""
    out, d = [], ini
    while d <= fin:
        h = min(d + timedelta(days=6), fin)
        q = urllib.parse.urlencode({"from": d.isoformat(), "to": h.isoformat(), "token": key})
        js = json.loads(_get(f"{FH_BASE}/calendar/earnings?{q}", opener, sleep) or b"{}")
        for c in js.get("earningsCalendar") or []:
            t = str(c.get("symbol") or "").strip().upper()
            if not t or not c.get("date"):
                continue
            out.append({"t": t, "fecha": str(c["date"])[:10], "hora": HORAS.get(str(c.get("hour") or "").lower()),
                        "trimestre": c.get("quarter"), "anio": c.get("year"),
                        "bpa_est": _num(c.get("epsEstimate")), "bpa_real": _num(c.get("epsActual")),
                        "ing_est": _num(c.get("revenueEstimate")), "ing_real": _num(c.get("revenueActual"))})
        d = h + timedelta(days=1)
        sleep(1.1)
    return out


def parse_alpha(txt: str) -> list[dict]:
    out = []
    for r in csv.DictReader(io.StringIO(txt)):
        t = str(r.get("symbol") or "").strip().upper()
        f = str(r.get("reportDate") or "")[:10]
        if not t or len(f) != 10:
            continue
        out.append({"t": t, "nombre": (r.get("name") or "").strip() or None, "fecha": f,
                    "hora": HORAS.get(str(r.get("timeOfTheDay") or "").strip().lower()),
                    "bpa_est": _num(r.get("estimate")), "ing_est": None})
    return out


def alpha(key, ini, fin, opener=urllib.request.urlopen, sleep=time.sleep):
    txt = _get(AV_URL.format(k=urllib.parse.quote(key)), opener, sleep).decode("utf-8", "replace")
    if not txt.lstrip().startswith("symbol"):
        raise RuntimeError("Alpha Vantage no ha devuelto el calendario: " + txt.strip()[:120])
    return [e for e in parse_alpha(txt) if ini.isoformat() <= e["fecha"] <= fin.isoformat()]


def mis_companias(root: Path) -> dict[str, dict]:
    """Compañías que sigues (no archivadas) con la fecha de su análisis, si la hay."""
    try:
        cos = json.loads((root / "companies.json").read_text(encoding="utf-8")).get("companies") or []
    except (OSError, json.JSONDecodeError):
        return {}
    out = {}
    for co in cos:
        if co.get("archivada"):
            continue
        t = str(co.get("ticker") or "").upper()
        try:
            meta = json.loads((root / "analysis" / f"{t}.json").read_text(encoding="utf-8")).get("meta") or {}
        except (OSError, json.JSONDecodeError):
            meta = {}
        txt = str(meta.get("nextEarnings") or "")
        f, h = fecha_analisis(txt)
        out[t] = {"fecha": f.isoformat() if f else None, "hora": h,
                  "confirmada": "confirmad" in txt.lower() and "sin confirmar" not in txt.lower()}
    return out


def combinar(eventos, mias, ini, fin, umbral=UMBRAL_MIN, respaldo=False):
    """Quita duplicados (mismo ticker: queda la fecha más cercana con más datos), aplica la fecha del
    análisis a tus compañías y filtra las pequeñas."""
    por = {}
    for e in eventos:
        k = (e["t"], e["fecha"])
        if k not in por or sum(v is not None for v in e.values()) > sum(v is not None for v in por[k].values()):
            por[k] = e
    out = []
    for e in por.values():
        m = mias.get(e["t"])
        if m and m["fecha"] and m["fecha"] != e["fecha"] and abs((date.fromisoformat(m["fecha"]) - date.fromisoformat(e["fecha"])).days) <= 45:
            continue  # el análisis trae otra fecha para ese trimestre: manda la del análisis (se añade abajo)
        if m:
            e = {**e, "mia": True, "estado": "confirmada" if (m["fecha"] == e["fecha"] and m["confirmada"]) else "estimada",
                 "hora": e.get("hora") or (m["hora"] if m["fecha"] == e["fecha"] else None)}
        elif not respaldo and (e.get("ing_est") or 0) < umbral:
            continue
        else:
            e = {**e, "estado": "estimada"}
        out.append(e)
    ya = {(e["t"], e["fecha"]) for e in out}
    for t, m in mias.items():
        if m["fecha"] and ini.isoformat() <= m["fecha"] <= fin.isoformat() and (t, m["fecha"]) not in ya:
            out.append({"t": t, "fecha": m["fecha"], "hora": m["hora"], "mia": True,
                        "estado": "confirmada" if m["confirmada"] else "estimada", "origen": "análisis"})
    clean = [{k: v for k, v in e.items() if v is not None} for e in out]
    return sorted(clean, key=lambda e: (e["fecha"], not e.get("mia"), -(e.get("ing_est") or 0), e["t"]))


def construir(root: Path, hoy: date | None = None, opener=urllib.request.urlopen, sleep=time.sleep, env=None):
    env = os.environ if env is None else env
    hoy = hoy or datetime.now(timezone.utc).astimezone(ZoneInfo("America/New_York")).date()
    ini, fin = ventana(hoy)
    mias = mis_companias(root)
    errores, eventos, fuente, url, respaldo = [], None, None, None, False
    if env.get("FINNHUB_API_KEY", "").strip():
        try:
            eventos = finnhub(env["FINNHUB_API_KEY"].strip(), ini, fin, opener, sleep)
            fuente, url = "Finnhub · calendario de resultados (API, plan gratuito)", FH_DOC
        except Exception as e:  # noqa: BLE001
            errores.append(f"Finnhub: {e}")
    if eventos is None and env.get("ALPHAVANTAGE_API_KEY", "").strip():
        try:
            eventos = alpha(env["ALPHAVANTAGE_API_KEY"].strip(), ini, fin, opener, sleep)
            fuente, url, respaldo = "Alpha Vantage · Earnings Calendar (API, plan gratuito)", AV_DOC, True
        except Exception as e:  # noqa: BLE001
            errores.append(f"Alpha Vantage: {e}")
    if eventos is None:
        return None, errores
    return {"fuente": fuente, "url": url, "respaldo": respaldo, "desde": ini.isoformat(), "hasta": fin.isoformat(),
            "umbral_ingresos": UMBRAL_MIN, "zona": "America/New_York",
            "nota": "No son datos oficiales. En tus compañías manda la fecha del análisis (anuncio de la compañía).",
            "eventos": combinar(eventos, mias, ini, fin, respaldo=respaldo)}, errores


def escribir(root: Path, doc: dict) -> bool:
    """Solo reescribe si cambian los eventos o la ventana: así no hay commits vacíos cada hora."""
    p = root / OUT
    try:
        old = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        old = {}
    if {k: v for k, v in old.items() if k != "generado"} == doc:
        return False
    p.write_text(json.dumps({"generado": datetime.now(timezone.utc).isoformat(timespec="seconds"), **doc},
                            ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return True


def main(argv=None):
    argparse.ArgumentParser(description="Calendario semanal de resultados.").parse_args(argv)
    doc, errores = construir(ROOT)
    for e in errores:
        print("Aviso:", e, file=sys.stderr)
    if doc is None:
        print("Sin calendario: ninguna fuente ha respondido; se mantiene el anterior.", file=sys.stderr)
        return 1
    print(("Calendario actualizado" if escribir(ROOT, doc) else "Calendario sin cambios") + f": {len(doc['eventos'])} presentaciones.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
