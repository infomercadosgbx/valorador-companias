import json
from datetime import date

from fetcher.dia_resultados import elegir, fecha_analisis


def test_fecha_analisis():
    assert fecha_analisis("3-dic-2026 (tras el cierre; confirmada)") == (date(2026, 12, 3), "amc")
    assert fecha_analisis("feb-2027 (4T26)") == (None, None)


def test_analisis_manda_si_finnhub_se_salta_un_trimestre(tmp_path):
    (tmp_path / "data").mkdir(); (tmp_path / "analysis").mkdir()
    (tmp_path / "data" / "PATH.json").write_text(json.dumps({"ticker": "PATH", "resultados_previstos": {
        "proximos": {"fecha": "2027-03-09", "hora_codigo": "amc"}}}))
    (tmp_path / "analysis" / "PATH.json").write_text(json.dumps({"meta": {"nextEarnings": "3-dic-2026 (tras el cierre; confirmada)"}}))
    assert elegir(tmp_path, "tarde", date(2026, 12, 3)) == ["PATH"]
    assert elegir(tmp_path, "manana", date(2026, 12, 4)) == ["PATH"]
    assert elegir(tmp_path, "tarde", date(2027, 3, 9)) == ["PATH"]
