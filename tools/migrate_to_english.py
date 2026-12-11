#!/usr/bin/env python3
"""Converts a data folder from the old Italian layout to the English one.

    python3 tools/migrate_to_english.py "<old folder>" "<new folder>"

Old layout                          New layout
  data/alimenti.jsonl                 data/foods.jsonl
  data/equivalenze.json               data/equivalences.json
  data/diete-preimpostate.json        data/preset-diets.json
  data/modelli.json                   data/templates.json
  data/ricette.json                   data/recipes.json
  data/indicazioni.json               data/guidelines.json
  clienti/*.json                      customers/*.json   (.cestino -> .trash)

All JSON keys become English (camelCase); the values (food names, categories, texts) stay Italian.
The old folder is never modified. If the new folder is the same as the old one, the old files
are kept and the new ones are added next to them.
"""
import json, os, sys

FOOD_KEYS = {
    "nome": "name", "categoria": "category", "kcal": "kcal", "proteine": "protein", "carboidrati": "carbs",
    "glucidi_solubili": "sugars", "grassi": "fat", "fibre": "fiber", "codice": "code", "parte_edibile": "ediblePart",
    "grammi": "grams", "acqua": "water", "saturi": "saturatedFat", "polinsaturi": "polyunsaturatedFat",
    "monoinsaturi": "monounsaturatedFat", "amido": "starch", "colesterolo_mg": "cholesterolMg", "saccarosio": "sucrose",
    "fruttosio": "fructose", "glicosio": "glucose", "alcol": "alcohol", "lattosio": "lactose",
}
CORE_ORDER = ["name", "category", "kcal", "protein", "carbs", "sugars", "fat", "fiber"]
CRITERIA = {"a": "auto", "k": "kcal", "p": "protein", "h": "carbs", "f": "fat"}
NUTRIENT_KEYS = {"k": "kcal", "p": "protein", "h": "carbs", "hs": "sugars", "f": "fat", "fi": "fiber"}


def food_row(old):
    new = {}
    for k, v in old.items():
        if k == "solubili":                     # soluble carbohydrates of the "ALIMENTI VARI" sheet
            new.setdefault("sugars", v)
        else:
            new[FOOD_KEYS.get(k, k)] = v
    new.setdefault("sugars", 0)
    new.setdefault("fiber", 0)
    ordered = {k: new[k] for k in CORE_ORDER if k in new}
    ordered.update({k: v for k, v in new.items() if k not in ordered})
    return ordered


def item(old):
    new = {"food": old["id"], "grams": old["g"]}
    if old.get("alt"): new["alternatives"] = old["alt"]
    if old.get("cr"): new["criterion"] = CRITERIA.get(old["cr"], old["cr"])
    if old.get("r"): new["recipeId"] = old["r"]
    return new


def meal(old):
    new = {"name": old["n"], "items": [item(i) for i in old["items"]]}
    if old.get("ric"):
        new["recipes"] = [{"id": r["id"], "title": r["t"], "steps": r.get("s", "")} for r in old["ric"]]
    if old.get("sv"):
        sv = old["sv"]
        variant = {"on": sv["on"], "items": [item(i) for i in sv["items"]]}
        if sv.get("tgt"): variant["target"] = {NUTRIENT_KEYS.get(k, k): v for k, v in sv["tgt"].items()}
        if sv.get("snap"): variant["snapshot"] = sv["snap"]
        new["saltyVariant"] = variant
    return new


def days(old_days):
    return [[meal(m) for m in day] for day in old_days]


def plan_fields(old):
    out = {}
    if "data" in old: out["date"] = old["data"]
    if "goal" in old: out["goal"] = old["goal"]
    if "sn" in old: out["showNutrition"] = old["sn"]
    if "nt" in old: out["notes"] = old["nt"]
    if "ind" in old: out["guidelines"] = old["ind"]
    if "freq" in old: out["frequencies"] = old["freq"]
    if "sea" in old: out["seasonal"] = old["sea"]
    out["days"] = days(old["giorni"])
    return out


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=1) + "\n"


def main(src, dst):
    s = lambda *p: os.path.join(src, *p)
    d = lambda *p: os.path.join(dst, *p)
    done = []
    if os.path.exists(s("data", "alimenti.jsonl")):
        rows = [food_row(json.loads(l)) for l in read(s("data", "alimenti.jsonl")).split("\n") if l.strip()]
        write(d("data", "foods.jsonl"), "".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n" for r in rows))
        done.append("foods.jsonl (%d foods)" % len(rows))
    if os.path.exists(s("data", "equivalenze.json")):
        o = json.loads(read(s("data", "equivalenze.json")))
        write(d("data", "equivalences.json"), dump({
            "groups": o["gruppi"],
            "criteria": {k: CRITERIA.get(v, v) for k, v in o["criteri"].items()},
            "oneWay": o["extra"]}))
        done.append("equivalences.json")
    if os.path.exists(s("data", "diete-preimpostate.json")):
        o = json.loads(read(s("data", "diete-preimpostate.json")))
        diets = []
        for p in o["diete"]:
            plans = {k: [{"name": m["nome"], "items": m["alimenti"]} for m in v] for k, v in p["modelli"].items()}
            diets.append({"name": p["nome"], "description": p.get("descrizione", ""), "dayPlans": plans, "week": p["settimana"]})
        write(d("data", "preset-diets.json"), dump({"saltyBreakfast": o["colazione_salata"], "diets": diets}))
        done.append("preset-diets.json")
    if os.path.exists(s("data", "modelli.json")):
        o = json.loads(read(s("data", "modelli.json")))
        templates = []
        for m in o.get("modelli", []):
            t = {"name": m["nome"], "description": m.get("descrizione", "")}
            t.update(plan_fields(m))
            templates.append(t)
        write(d("data", "templates.json"), dump({"templates": templates}))
        done.append("templates.json (%d)" % len(templates))
    if os.path.exists(s("data", "ricette.json")):
        o = json.loads(read(s("data", "ricette.json")))
        recipes = [{"name": r["nome"], "steps": r.get("passi", ""), "ingredients": [
            {k: v for k, v in item(i).items()} for i in r["ing"]]} for r in o.get("ricette", [])]
        write(d("data", "recipes.json"), dump({"recipes": recipes}))
        done.append("recipes.json (%d)" % len(recipes))
    if os.path.exists(s("data", "indicazioni.json")):
        o = json.loads(read(s("data", "indicazioni.json")))
        write(d("data", "guidelines.json"), dump({
            "guidelines": o["indicazioni"], "frequencies": o["frequenze"], "seasonal": o["stagioni"], "notes": o.get("note", "")}))
        done.append("guidelines.json")
    n = 0
    if os.path.isdir(s("clienti")):
        os.makedirs(d("customers"), exist_ok=True)
        for name in sorted(os.listdir(s("clienti"))):
            if not name.endswith(".json"):
                continue
            o = json.loads(read(s("clienti", name)))
            versions = o.get("versioni") or ([plan_fields({"data": o.get("dt", ""), "goal": o.get("goal"), "sn": o.get("sn"), "nt": o.get("nt"), "giorni": o["days"]})] if "days" in o else [])
            versions = [v if "days" in v else plan_fields(v) for v in versions]
            name_out = (o.get("cliente") or {}).get("nome", o.get("cl", ""))
            write(d("customers", name), dump({"format": "diet-planner-customer", "schemaVersion": 3, "customer": {"name": name_out}, "versions": versions}))
            n += 1
    if n: done.append("%d customer file(s)" % n)
    print("Converted:", ", ".join(done) or "nothing found")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
