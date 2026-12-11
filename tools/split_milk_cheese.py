#!/usr/bin/env python3
"""Splits the dairy categories: renames "LATTE" to "LATTE E LATTICINI" and
"FORMAGGI E LATTICINI" to "FORMAGGI", moving the fresh dairy products
(yogurt and kefir are already under LATTE) into "LATTE E LATTICINI".

    python3 tools/split_milk_cheese.py data/foods.jsonl

  LATTE E LATTICINI   milk (cow, soy), yogurt, kefir + Fiocchi di latte magro,
                      Ricotta di bufala, Ricotta di pecora, Ricotta fresca di vacca
  FORMAGGI            all the cheeses: fresh (mozzarella, stracchino, crescenza,
                      robiola, mascarpone, spalmabili), aged (parmigiano, grana,
                      provolone, ...) and processed (sottilette, formaggino)

The two category blocks stay contiguous, in the position of the first one.
The script is idempotent and keeps a copy of the original file as <file>.bak.
"""
import json, shutil, sys

MILK, CHEESE = "LATTE E LATTICINI", "FORMAGGI"
OLD_MILK, OLD_CHEESE = "LATTE", "FORMAGGI E LATTICINI"

# Dairy products that are not cheeses: they move to "LATTE E LATTICINI"
LATTICINI = {
    "Fiocchi di latte magro",
    "Ricotta di bufala",
    "Ricotta di pecora",
    "Ricotta fresca di vacca",
}
RANK = {MILK: 0, CHEESE: 1}


def apply(foods):
    """Returns (foods, moved, renamed) with the new categories applied and the blocks contiguous."""
    moved = renamed = 0
    for f in foods:
        category = f.get("category")
        if category == OLD_MILK:
            f["category"] = MILK
            renamed += 1
        elif category == OLD_CHEESE:
            f["category"] = CHEESE
            renamed += 1
        if f["category"] == CHEESE and f["name"] in LATTICINI:
            f["category"] = MILK
            moved += 1
    block = [i for i, f in enumerate(foods) if f["category"] in RANK]
    if block:
        ordered = sorted((foods[i] for i in block), key=lambda f: RANK[f["category"]])  # stable sort
        rest = [f for i, f in enumerate(foods) if i not in set(block)]
        at = block[0] - sum(1 for i in range(block[0]) if i in set(block))
        foods = rest[:at] + ordered + rest[at:]
    return foods, moved, renamed


def main(path):
    with open(path, encoding="utf-8") as f:
        foods = [json.loads(l) for l in f if l.strip()]
    foods, moved, renamed = apply(foods)
    shutil.copyfile(path, path + ".bak")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        for food in foods:
            f.write(json.dumps(food, ensure_ascii=False, separators=(",", ":")) + "\n")
    print("Renamed %d row(s), moved %d food(s) to %s. Backup: %s.bak" % (renamed, moved, MILK, path))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])