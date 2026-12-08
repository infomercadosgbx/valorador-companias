"""Calendario semanal de resultados: lectura de Finnhub y Alpha Vantage, fechas del análisis y filtro."""
import io
import json
from datetime import date

from fetcher import calendario_resultados as CR


class Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def repo(tmp_path, analisis):
    (tmp_path / "data").mkdir()
    (tmp_path / "analysis").mkdir()
    cos = [{"ticker": t} for t in analisis] + [{"ticker": "CVX", "archivada": {"desde": "2026-11-13"}}]
    (tmp_path / "companies.json").write_text(json.dumps({"companies": cos}), encoding="utf-8")
    for t, txt in analisis.items():
        (tmp_path / "analysis" / f"{t}.json").write_text(json.dumps({"meta": {"nextEarnings": txt}}), encoding="utf-8")
    return tmp_path


def test_ventana_de_lunes_a_viernes():
    ini, fin = CR.ventana(date(2026, 12, 9))          # miércoles
    assert ini == date(2026, 11, 30) and ini.weekday() == 0   # semana anterior
    assert fin == date(2027, 1, 15) and fin.weekday() == 4   # cinco semanas por delante


def test_finnhub_por_semanas_y_horas():
    urls = []

    def opener(req, timeout=0):
        urls.append(req.full_url)
        return Resp(json.dumps({"earningsCalendar": [
            {"symbol": "orcl", "date": "2026-12-09", "hour": "amc", "quarter": 2, "year": 2027,
             "epsEstimate": 1.6, "revenueEstimate": 16.2e9, "epsActual": None, "revenueActual": None}]}).encode())
    ev = CR.finnhub("k", date(2026, 11, 30), date(2026, 12, 11), opener, lambda s: None)
    assert len(urls) == 2 and "from=2026-11-30" in urls[0] and "to=2026-12-06" in urls[0]
    assert ev[0]["t"] == "ORCL" and ev[0]["hora"] == "amc" and ev[0]["ing_est"] == 16.2e9


def test_alpha_csv():
    txt = ("symbol,name,reportDate,fiscalDateEnding,estimate,currency,timeOfTheDay\n"
           "AVGO,Broadcom Inc,2026-12-10,2026-10-31,1.87,USD,post-market\nXYZ,Foo,,2026-10-31,,USD,\n")
    ev = CR.parse_alpha(txt)
    assert ev == [{"t": "AVGO", "nombre": "Broadcom Inc", "fecha": "2026-12-10", "hora": "amc", "bpa_est": 1.87, "ing_est": None}]


def test_combinar_manda_el_analisis_y_filtra_pequenas(tmp_path):
    root = repo(tmp_path, {"AVGO": "11-dic-2026 (tras el cierre; confirmada)", "ORCL": "9-dic-2026", "APP": ""})
    mias = CR.mis_companias(root)
    assert "CVX" not in mias and mias["AVGO"]["confirmada"] and not mias["ORCL"]["confirmada"]
    ini, fin = date(2026, 11, 30), date(2027, 1, 8)
    ev = [{"t": "AVGO", "fecha": "2026-12-10", "hora": "amc", "ing_est": 18e9},     # Finnhub con otra fecha
          {"t": "ORCL", "fecha": "2026-12-09", "hora": "amc", "ing_est": 16e9},
          {"t": "TINY", "fecha": "2026-12-09", "hora": "bmo", "ing_est": 5e6},       # demasiado pequeña
          {"t": "COST", "fecha": "2026-12-11", "hora": "amc", "ing_est": 67e9},
          {"t": "APP", "fecha": "2026-12-02", "hora": None, "ing_est": 50e6}]        # tuya aunque sea pequeña
    out = CR.combinar(ev, mias, ini, fin)
    por = {e["t"]: e for e in out}
    assert "TINY" not in por
    assert por["AVGO"]["fecha"] == "2026-12-11" and por["AVGO"]["estado"] == "confirmada" and por["AVGO"]["origen"] == "análisis"
    assert por["ORCL"]["mia"] and por["ORCL"]["estado"] == "estimada"
    assert por["APP"]["mia"] and "COST" in por and not por["COST"].get("mia")
    assert [e["fecha"] for e in out] == sorted(e["fecha"] for e in out)


def test_construir_con_respaldo_y_escribir_sin_cambios(tmp_path):
    root = repo(tmp_path, {"AVGO": ""})

    def opener(req, timeout=0):
        if "finnhub" in req.full_url:
            raise RuntimeError("caído")
        return Resp(b"symbol,name,reportDate,fiscalDateEnding,estimate,currency\nAVGO,Broadcom,2026-12-10,2026-10-31,1.8,USD\n")
    doc, err = CR.construir(root, date(2026, 12, 9), opener, lambda s: None,
                            env={"FINNHUB_API_KEY": "a", "ALPHAVANTAGE_API_KEY": "b"})
    assert err and err[0].startswith("Finnhub") and doc["respaldo"]
    assert doc["eventos"][0]["t"] == "AVGO" and doc["eventos"][0]["mia"]
    assert CR.escribir(root, doc) is True and CR.escribir(root, doc) is False


def test_sin_claves_no_escribe(tmp_path):
    doc, err = CR.construir(repo(tmp_path, {}), date(2026, 12, 9), env={})
    assert doc is None
