#!/usr/bin/env python3
"""Adds the optional "subcategory" key to the foods of the "CARNE" category:
"carne rossa" (beef, veal, horse, lamb, pork) and "carne bianca"
(chicken, turkey, hen, rabbit). The app shows the average of each subcategory in
the "Alimenti" and "Medie" tabs. The subcategory names are registered in data/categories.json.

    python3 tools/assign_meat_subcategories.py data/foods.jsonl

The food that is not meat ("Gelatina alimentare") keeps no subcategory, and the
other categories are untouched. The script is idempotent and keeps a copy of the
original file as <file>.bak.
"""
import json, shutil, sys

CATEGORY = "CARNE"
RED = {  # beef, veal, horse, lamb, pork
    "Carne di agnello",
    "Carne di bovino adulto (semigrassa)",
    "Carne di bovino adulto magra (filetto)",
    "Carne di cavallo",
    "Carne di cotechino (coscio)",
    "Carne di maiale leggero, bistecca",
    "Carne di maiale leggero, prosciutto",
    "Carne di vitello (filetto)",
    "Carne di vitellone, grassa",
    "Orecchie di maiale",
    "Piede di maiale",
}
WHITE = {  # chicken, turkey, hen, rabbit
    "Carne di coniglio (intero)",
    "Carne di gallina",
    "Carne di pollo (fuso senza pelle)",
    "Carne di pollo (intero senza pelle)",
    "Carne di pollo (petto)",
    "Carne di tacchino (coscio)",
    "Carne di tacchino (fesa)",
}
ALL = RED | WHITE


def apply(foods):
    """Returns (foods, assigned) with the subcategory set on the CARNE foods. The key is placed
    right after "category" so the file keeps a stable key order."""
    assigned = 0
    result = []
    for f in foods:
        if f.get("category") != CATEGORY or f.get("name") not in ALL:
            result.append(f)
            continue
        sub = "carne rossa" if f["name"] in RED else "carne bianca"
        if f.get("subcategory") == sub:
            result.append(f)
            continue
        ordered = {}
        for k, v in f.items():
            if k != "subcategory":
                ordered[k] = v
            if k == "category":
                ordered["subcategory"] = sub
        result.append(ordered)
        assigned += 1
    return result, assigned


def main(path):
    with open(path, encoding="utf-8") as f:
        foods = [json.loads(l) for l in f if l.strip()]
    foods, assigned = apply(foods)
    without = [f["name"] for f in foods if f.get("category") == CATEGORY and f.get("name") not in ALL]
    shutil.copyfile(path, path + ".bak")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        for food in foods:
            f.write(json.dumps(food, ensure_ascii=False, separators=(",", ":")) + "\n")
    print("Subcategory set on %d CARNE food(s). Without subcategory: %s. Backup: %s.bak"
          % (assigned, ", ".join(without) or "none", path))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])