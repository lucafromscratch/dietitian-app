#!/usr/bin/env python3
"""Splits the category "FRUTTA SECCA E FARINOSA" into three categories and adds the missing seeds.

    python3 tools/split_nuts_seeds.py data/foods.jsonl

  FRUTTA A GUSCIO     anacardi, arachidi, mandorle, nocciole, noci, pinoli, pistacchi
  FRUTTA ESSICCATA    prugne secche, uva secca, datteri, albicocche disidratate, bacche di goji
  SEMI OLEOSI         semi di girasole, sesamo, papavero, zucca, chia, lino

Castagne and cocco stay in "FRUTTA SECCA E FARINOSA" (decide where they belong).
The script is idempotent and keeps a copy of the original file as <file>.bak.
Foods that are not in the source tables (seeds, dried apricots) are added with approximate
values per 100 g (USDA, carbohydrates = available, i.e. total minus fibre) and a "note" key:
check them against your reference tables and correct them in the app if needed.
"""
import json, shutil, sys

GUSCIO, ESSICCATA, SEMI, OLD = "FRUTTA A GUSCIO", "FRUTTA ESSICCATA", "SEMI OLEOSI", "FRUTTA SECCA E FARINOSA"

MOVES = {
    "Anacardi": GUSCIO, "Arachidi tostate": GUSCIO, "Mandorle secche": GUSCIO, "Nocciole secche": GUSCIO,
    "Noci secche": GUSCIO, "Pinoli": GUSCIO, "Pistacchi": GUSCIO,
    "Prugne secche": ESSICCATA, "Uva secca": ESSICCATA, "Datteri disidratati": ESSICCATA, "Bacche di Goji": ESSICCATA,
}
NOTE = "Valori indicativi aggiunti a mano (USDA), da verificare"
# name, category, kcal, protein, carbs (available), sugars, fat, fiber
NEW_FOODS = [
    ("Albicocche disidratate", ESSICCATA, 241, 3.4, 55.3, 53.4, 0.5, 7.3),
    ("Semi di girasole", SEMI, 584, 20.8, 11.4, 2.6, 51.5, 8.6),
    ("Semi di sesamo", SEMI, 573, 17.7, 11.7, 0.3, 49.7, 11.8),
    ("Semi di papavero", SEMI, 525, 18.0, 8.6, 3.0, 41.6, 19.5),
    ("Semi di zucca", SEMI, 559, 30.2, 4.7, 1.4, 49.1, 6.0),
    ("Semi di chia", SEMI, 486, 16.5, 7.7, 0.0, 30.7, 34.4),
    ("Semi di lino", SEMI, 534, 18.3, 1.6, 1.6, 42.2, 27.3),
]
RANK = {GUSCIO: 0, ESSICCATA: 1, SEMI: 2, OLD: 3}


def apply(foods):
    """Returns (foods, moved, added) with the new categories applied and the block kept contiguous."""
    moved = 0
    for f in foods:
        if f["name"] in MOVES and f["category"] != MOVES[f["name"]]:
            f["category"] = MOVES[f["name"]]
            moved += 1
    present = {f["name"] for f in foods}
    added = 0
    for name, category, kcal, protein, carbs, sugars, fat, fiber in NEW_FOODS:
        if name not in present:
            foods.append({"name": name, "category": category, "kcal": kcal, "protein": protein, "carbs": carbs,
                          "sugars": sugars, "fat": fat, "fiber": fiber, "note": NOTE})
            added += 1
    block = [i for i, f in enumerate(foods) if f["category"] in RANK]
    if block:
        ordered = sorted((foods[i] for i in block), key=lambda f: RANK[f["category"]])  # stable sort
        rest = [f for i, f in enumerate(foods) if i not in set(block)]
        at = block[0] - sum(1 for i in range(block[0]) if i in set(block))
        foods = rest[:at] + ordered + rest[at:]
    return foods, moved, added


def main(path):
    with open(path, encoding="utf-8") as f:
        foods = [json.loads(l) for l in f if l.strip()]
    foods, moved, added = apply(foods)
    shutil.copyfile(path, path + ".bak")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        for food in foods:
            f.write(json.dumps(food, ensure_ascii=False, separators=(",", ":")) + "\n")
    print("Moved %d food(s), added %d food(s). Backup: %s.bak" % (moved, added, path))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
