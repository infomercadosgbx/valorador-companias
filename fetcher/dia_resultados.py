"""Qué compañías actualizar en las pasadas del día de resultados.

  python -m fetcher.dia_resultados manana   # presentan hoy antes de la apertura, o ayer tras el cierre
  python -m fetcher.dia_resultados tarde    # presentan hoy tras el cierre

Lee la próxima fecha de resultados de data/<T>.json (calendario de Finnhub) y escribe los
tickers separados por espacios (vacío si no toca ninguna). La hora es la de Nueva York.
Si analysis/<T>.json → meta.nextEarnings trae una fecha futura anterior a la de Finnhub (Finnhub a
veces se salta un trimestre: UiPath 3-dic-2026 frente a 9-mar-2027), manda la del análisis.
"""
from __future__ import annotations

import json
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent


def _prev_habil(d: date) -> date:
    d -= timedelta(days=1)
    while d.weekday() >= 5:
        d -= timedelta(days=1)
    return d


_MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]


def fecha_analisis(texto) -> tuple[date | None, str | None]:
    """«3-dic-2026 (tras el cierre; confirmada)» → (date(2026, 12, 3), "amc")."""
    t = str(texto or "")
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", t)
    try:
        if m:
            f = date(int(m[1]), int(m[2]), int(m[3]))
        else:
            m = re.search(r"(\d{1,2})[\s\-/]+([a-záéíóú]{3,})[a-z]*[\s\-/]+(\d{2,4})", t, re.I)
            if not m or m[2][:3].lower() not in _MESES:
                return None, None
            y = int(m[3]) + (2000 if len(m[3]) == 2 else 0)
            f = date(y, _MESES.index(m[2][:3].lower()) + 1, int(m[1]))
    except ValueError:
        return None, None
    hora = "amc" if re.search(r"tras el cierre|after", t, re.I) else "bmo" if re.search(r"antes de la apertura|before", t, re.I) else None
    return f, hora


def elegir(root: Path, franja: str, hoy: date | None = None):
    hoy = hoy or datetime.now(timezone.utc).astimezone(ZoneInfo("America/New_York")).date()
    ayer = _prev_habil(hoy)
    out = []
    for f in sorted((root / "data").glob("*.json")):
        if f.name.startswith("_") or f.name == "index.json":
            continue
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        p = (d.get("resultados_previstos") or {}).get("proximos") or {}
        k8 = (d.get("ultimo_8k_resultados") or {}).get("fecha_presentacion")
        try:
            fecha = date.fromisoformat(str(p.get("fecha"))[:10])
        except ValueError:
            fecha = None
        hora = p.get("hora_codigo")
        t = d.get("ticker") or f.stem
        try:
            meta = json.loads((root / "analysis" / f"{t}.json").read_text(encoding="utf-8")).get("meta") or {}
        except (OSError, json.JSONDecodeError):
            meta = {}
        fa, ha = fecha_analisis(meta.get("nextEarnings"))
        if fa and fa >= ayer and (fecha is None or fecha < ayer or fa < fecha):
            fecha, hora = fa, ha
        if franja == "manana":
            # hoy antes de la apertura (o sin hora conocida), o ayer tras el cierre (reacción en premercado)
            if (fecha == hoy and hora != "amc") or (fecha == ayer and hora in ("amc", None)) or k8 in (hoy.isoformat(), ayer.isoformat()):
                out.append(t)
        elif franja == "tarde":
            if (fecha == hoy and hora in ("amc", "dmh", None)) or k8 == hoy.isoformat():
                out.append(t)
    return sorted(set(out))


if __name__ == "__main__":
    print(" ".join(elegir(ROOT, (sys.argv[1:] or ["manana"])[0])))
