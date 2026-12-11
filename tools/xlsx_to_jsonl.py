#!/usr/bin/env python3
"""Converts the food composition tables (.xlsx) into data/foods.jsonl.

    python3 tools/xlsx_to_jsonl.py Tables.xlsx data/foods.jsonl

Every sheet is a category (title in cell B1), row 2 holds the units, data starts at row 3.
Columns used by the app: name, category, kcal, protein, carbs, sugars (soluble carbohydrates),
fat, fiber. Every other column is kept with an English camelCase key. Values stay in Italian.
"""
import json, re, sys, unicodedata
import openpyxl
from split_nuts_seeds import apply as split_nuts_seeds       # same folder (tools/)
from split_milk_cheese import apply as split_milk_cheese     # same folder (tools/)
from assign_meat_subcategories import apply as assign_meat_subcategories   # same folder (tools/)

CORE = {  # Italian column header -> JSON key
    "energia": "kcal", "proteine": "protein", "lipidi": "fat", "glucidi disponibili": "carbs",
    "fibra alimentare": "fiber", "glucidi solubili": "sugars",
}
EXTRA = {  # slugified Italian header -> JSON key
    "parte_edibile": "ediblePart", "grammi": "grams", "acqua": "water", "saturi": "saturatedFat",
    "polinsaturi": "polyunsaturatedFat", "monoinsaturi": "monounsaturatedFat", "amido": "starch",
    "colesterolo": "cholesterolMg", "saccarosio": "sucrose", "fruttosio": "fructose", "glicosio": "glucose",
    "glicoso": "glucose", "lattosio": "lactose", "lattoso": "lactose", "alcol": "alcohol", "alcool": "alcohol",
}
CORE_ORDER = ["name", "category", "kcal", "protein", "carbs", "sugars", "fat", "fiber"]


def slug(header):
    text = unicodedata.normalize("NFKD", str(header)).encode("ascii", "ignore").decode().lower().strip()
    return re.sub(r"\W+", "_", text).strip("_")


def number(value):
    return round(float(value), 2) if isinstance(value, (int, float)) else None


def convert(path):
    workbook = openpyxl.load_workbook(path, data_only=True)
    foods = []
    for sheet in workbook.worksheets:
        headers = [c.value for c in sheet[1]]
        category = str(headers[1]).strip()
        for row in sheet.iter_rows(min_row=3, values_only=True):
            if not row[1]:
                continue
            food = {"name": str(row[1]).strip(), "category": category}
            extra = {}
            if row[0] is not None:
                extra["code"] = row[0]
            for i in range(2, len(headers)):
                header, value = headers[i], row[i]
                if header is None or value is None:
                    continue
                key = str(header).strip().lower()
                if key in CORE:
                    food[CORE[key]] = number(value)
                elif slug(header) == "solubili":        # "ALIMENTI VARI" sheet: soluble carbohydrates
                    food.setdefault("sugars", number(value))
                else:
                    extra[EXTRA.get(slug(header), slug(header))] = number(value)
            for key in ("kcal", "protein", "carbs", "sugars", "fat", "fiber"):
                food.setdefault(key, 0)
            food = {k: food[k] for k in CORE_ORDER}
            food.update(extra)
            foods.append(food)
    return foods


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    foods, _, _ = split_nuts_seeds(convert(sys.argv[1]))          # nuts / dried fruit / seeds as separate categories
    foods, _, _ = split_milk_cheese(foods)                        # "LATTE E LATTICINI" / "FORMAGGI" split
    foods, _ = assign_meat_subcategories(foods)                   # "carne rossa" / "carne bianca" subcategories in "CARNE"
    names = [f["name"] for f in foods]
    duplicates = {n for n in names if names.count(n) > 1}
    if duplicates:
        sys.exit("Duplicate names: " + ", ".join(sorted(duplicates)))
    with open(sys.argv[2], "w", encoding="utf-8") as out:
        for food in foods:
            out.write(json.dumps(food, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(len(foods), "foods written to", sys.argv[2])
