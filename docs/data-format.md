# Data Format Reference

This document describes the structure and format of the data files used by the app. The data is stored in a folder on the user's computer, not in the repository (see the main `README.md`).

## Data folder structure

```
<folder-name>/   ← any name: only the internal structure matters
  data/        foods.jsonl, equivalences.json, preset-diets.json, templates.json, recipes.json, guidelines.json, categories.json
  customers/   one .json file per client (empty initially)
```

The folder must be copied to a subfolder of Documents (Chrome does not allow selecting Documents or Desktop itself). If the selected folder has no data, the app offers to import files from `data/`.

- **Backup:** the app keeps copies in `.backup/` (up to one every 5 minutes, last 20 per file); deleted clients are moved to `customers/.trash/`.
- **Privacy:** client files contain health data. Keep them on an encrypted disk (FileVault, BitLocker), not in an unencrypted cloud-sync folder.
- **Folder name is free:** you can rename or move it at any time, even after the first access, and reconnect via the "cambia cartella dati" button in the header (next to the storage status; a link at the bottom of the page does the same). The button is always available once data is loaded: use it to switch to a folder with updated or different data. In manual mode, the same button is labeled "collega cartella dati." If the folder disappears, the app will notice on the next visit and ask for the new location; the data itself is never moved or copied by the app.

## File formats (JSON keys are English, values are Italian)

### `foods.jsonl`

One food per line, values per 100 g:

```json
{"name":"Kefir","category":"LATTE E LATTICINI","kcal":73,"protein":8.8,"carbs":0.4,"sugars":0.4,"fat":4,"fiber":0,"code":1002,"ediblePart":100,"water":0}
```

The first 8 keys are used by the app; the rest (all other columns from the source table) are preserved. `category` is the sheet name of the source Excel file; `subcategory` is optional and can be in any category (e.g., `"category":"CARNE","subcategory":"carne rossa"`). Categories and subcategories are not hardcoded: the add/edit food dialog suggests known ones and accepts new values, which are registered in `data/categories.json`. The "Alimenti" and "Medie" tabs show the average for each subcategory (category rows expand on click), and the category filter offers subcategories.

### `equivalences.json`

`groups` (interchangeable foods), `criteria` (`kcal`, `protein`, `carbs`, `fat`; default is the dominant macro), `oneWay` (substitutions valid in one direction only, e.g., potatoes → cereals). Foods without a group are replaced with foods from the same category. The group "Cereali da colazione" is not suggested at lunch or dinner (rule in `js/config.js`).

Calculated gram amounts are always multiples of 5 g (`GRAM_STEP` in `js/config.js`): an alternative of 11 g becomes 10 g, 53 g becomes 55 g, and the smallest suggested amount is 5 g. Grams entered manually in a meal or recipe are not changed.

In the "Dieta" tab and recipe dialog, the ⇄ button opens a panel: with an empty search box it lists up to 12 equivalent suggestions (closest in kcal, grams calculated on the selected criterion); typing in the box searches the **entire food database by name**, not just equivalence suggestions (matches in alphabetical order, first 12 shown, `MAX_CANDIDATES` in `js/config.js`). A result can replace an item or be added as an alternative.

### `preset-diets.json`

`diets[]` with `dayPlans` (day A, B, C… with meals and grams) and `week` (which plan for each weekday), plus `saltyBreakfast`. Quantities are scaled to the selected kcal. Food names must match `foods.jsonl`.

### `templates.json`, `recipes.json`, `guidelines.json`

Saved diets, recipe book, default notes/guidelines/frequencies/seasonality tables.

### `categories.json` (optional)

Categories and subcategories offered as suggestions in the add/edit food dialog:

```json
{"categories":["CARNE","LATTE E LATTICINI"],"subcategories":{"CARNE":["carne rossa","carne bianca"]}}
```

Without it, the app uses the categories and subcategories found in `foods.jsonl`. Categories or subcategories entered for a food are automatically added here (when the data folder is connected); categories saved here but not used by any food are still suggested in the dialog, and only appear in the table once a food uses them.

### `customers/<name>.json`

```json
{"format":"diet-planner-customer","schemaVersion":3,"customer":{"name":"..."},
 "versions":[{"date":"2026-11-19","goal":1600,"showNutrition":false,"notes":"...","guidelines":"...",
              "frequencies":[],"seasonal":[],"days":[[{"name":"Colazione","items":[{"food":"...","grams":200}]}]]}]}
```

A meal can also have `recipes` (`{id,title,steps}`, items reference them with `recipeId`) and `saltyVariant`. Items can have `alternatives` and `criterion`.

Customer files are normalized when opened: missing or malformed fields fall back to defaults, unusable version entries are dropped and versions are sorted by date; unknown fields are kept on the next save. A file that cannot be repaired shows an error and leaves the currently open customer untouched. `schemaVersion` is informational only: the app accepts files without it or with a different value.