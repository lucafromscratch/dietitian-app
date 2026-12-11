# Piano Dieta – dietitian's meal-planning tool

Static web app (plain HTML + CSS + JavaScript, no framework, no build step, no external resources) to create meal plans:
food database with per-100 g values (including sugars), category averages, recipe book, preset diets and templates,
weekly plan with alternatives and a salty-breakfast variant, guidelines / weekly frequencies / seasonal tables, and a
printable customer sheet (A4 landscape / PDF). The interface is in Italian; code, files and JSON keys are in English.

**This repository contains the program only.** Data (foods, recipes, templates, customers) lives in a folder on the
user's computer and is never uploaded.

## How it works

1. The site is published with GitHub Pages (see below).
2. On the first visit the user opens it with **Google Chrome or Microsoft Edge** and picks the data folder — any
   folder, the name does not matter: the app only looks for the `data/` and `customers/` subfolders inside it.
   The browser remembers it.
3. Everything is then saved automatically in that folder: each customer is a file in `customers/` with a version history;
   foods, recipes, templates and default texts are in `data/`. No server, no account.
4. On every new visit Chrome asks once for permission to access the folder ("Consenti l'accesso").

Safari and Firefox cannot connect a folder: the app says so and offers a **manual mode** (data files are uploaded each
session and saved with the "Esporta" / "Salva" buttons, which download files).

## Project structure

```
index.html            page structure
style.css             styles, light/dark theme, print layout
js/
  config.js           constants (days, criteria, folder and file names)
  utils.js            small helpers
  state.js            application state and defaults
  nutrition.js        food model, nutrient maths, substitutions, salty-breakfast adaptation
  storage.js          data folder access (File System Access API), backups, auto-sync
  foods-view.js       "Alimenti" / "Medie" tabs and the add/edit food dialog
  recipes.js          recipe book and recipes inside meals
  diet-view.js        "Dieta" tab: days, meals, substitutions, presets, templates
  guidelines.js       "Indicazioni", "Frequenze", "Stagionalità" tabs and default texts
  sheets.js           customer sheet (plan, alternatives, recipes, guidelines) and printing
  customers.js        customer files, versions, autosave
  main.js             start-up and the main render function
tools/
  xlsx_to_jsonl.py        builds data/foods.jsonl from the composition tables (.xlsx)
  migrate_to_english.py   converts an old Italian-named data folder to the English layout
  split_nuts_seeds.py     splits "FRUTTA SECCA E FARINOSA" into nuts / dried fruit / oily seeds (run once on foods.jsonl)
  split_milk_cheese.py    splits "LATTE" / "FORMAGGI E LATTICINI" into "LATTE E LATTICINI" / "FORMAGGI" (run once on foods.jsonl)
  assign_meat_subcategories.py  sets the "carne rossa" / "carne bianca" subcategories on the "CARNE" foods (run once on foods.jsonl)
examples/
  README.md               what the example data is, and how to use it
  data/                   a synthetic data folder (invented values, real structure)
  customers/              one synthetic customer file, for testing only
```

Scripts are plain classic scripts sharing one global scope, loaded in the order listed in `index.html`.

## Data folder (given to the user as a separate zip, never public)

```
<nome-cartella>/   ← any name: only the internal structure matters
  data/        foods.jsonl, equivalences.json, preset-diets.json, templates.json, recipes.json, guidelines.json, categories.json
  customers/   one .json file per customer (empty at the start)
```

It must be copied into a subfolder of Documents (Chrome does not allow picking Documents or Desktop themselves).
If the chosen folder has no data, the app offers to import the files of `data/`.

- Backups: the app keeps copies in `.backup/` (at most one every 5 minutes, last 20 per file); a deleted customer is moved to `customers/.trash/`.
- Privacy: customer files contain health data. Keep them on an encrypted disk (FileVault, BitLocker), not in an unencrypted cloud-synced folder.
- The folder name is free: rename or move it at any time, even after the first access, and reconnect with the
  «cambia cartella dati» button in the header (next to the storage status; a link at the bottom of the page does
  the same). The button is always available once data is loaded: use it to switch to a folder with updated or
  alternative data. In manual mode the same button reads «collega cartella dati». If the folder is gone, on the
  next visit the app notices and asks for the new location; the data itself is never moved or copied by the app.

### File formats (JSON keys are English, values are Italian)

`foods.jsonl`, one food per line, values per 100 g:

```json
{"name":"Kefir","category":"LATTE E LATTICINI","kcal":73,"protein":8.8,"carbs":0.4,"sugars":0.4,"fat":4,"fiber":0,"code":1002,"ediblePart":100,"water":0}
```

The first eight keys are used by the app; the rest (all other columns of the source tables) are preserved. `category` is the sheet name of the source Excel file; `subcategory` is optional and any category can have one (e.g. `"category":"CARNE","subcategory":"carne rossa"`). Categories and subcategories are not hardcoded: the add/edit food dialog suggests the known ones and accepts new values, which are registered in `data/categories.json`. The "Alimenti" and "Medie" tabs show the average of each subcategory (the category row expands on click) and the category filter offers the subcategories.

`equivalences.json`: `groups` (interchangeable foods), `criteria` (`kcal`, `protein`, `carbs`, `fat`; default is the dominant macro), `oneWay` (substitutions valid in one direction only, e.g. potatoes → cereals). Foods without a group are replaced with foods of the same category. The group "Cereali da colazione" is not proposed at lunch or dinner (rule in `js/config.js`).

Computed gram amounts are always multiples of 5 g (`GRAM_STEP` in `js/config.js`): an alternative of 11 g becomes 10 g, 53 g becomes 55 g, and the smallest amount proposed is 5 g. Grams typed by hand in a meal or in a recipe are not changed.

In the "Dieta" tab and in the recipe dialog the ⇄ button opens a panel: with an empty search box it lists up to 12 equivalent proposals (the closest in kcal, with grams computed on the chosen criterion); typing in the box searches the **whole food database by name**, not only the equivalence proposals (matches in alphabetical order, first 12 shown, `MAX_CANDIDATES` in `js/config.js`). A result can replace the item or be added as an alternative.

`preset-diets.json`: `diets[]` with `dayPlans` (day A, B, C… with meals and grams) and `week` (which plan for each weekday), plus `saltyBreakfast`. Quantities are scaled to the chosen kcal. Food names must match `foods.jsonl`.

`templates.json`, `recipes.json`, `guidelines.json`: saved diets, recipe book, default notes/guidelines/frequencies/seasonal tables.

`categories.json` (optional): the categories and the subcategories offered as suggestions in the add/edit food dialog:

```json
{"categories":["CARNE","LATTE E LATTICINI"],"subcategories":{"CARNE":["carne rossa","carne bianca"]}}
```

Without it the app uses the categories and subcategories found in `foods.jsonl`. A category or subcategory typed for a food is added here automatically (when the data folder is connected); a category saved here but not used by any food is still suggested in the dialog, and appears in the tables only once a food uses it.

`customers/<name>.json`:

```json
{"format":"diet-planner-customer","schemaVersion":3,"customer":{"name":"..."},
 "versions":[{"date":"2026-11-19","goal":1600,"showNutrition":false,"notes":"...","guidelines":"...",
              "frequencies":[],"seasonal":[],"days":[[{"name":"Colazione","items":[{"food":"...","grams":200}]}]]}]}
```

A meal can also carry `recipes` (`{id,title,steps}`, items point to them with `recipeId`) and a `saltyVariant`. Items may have `alternatives` and `criterion`.

## Example data (synthetic)

`examples/` holds **made-up** data — invented nutritional values and a fictional "Mario Rossi" — laid
out exactly like the data folder above (`data/` + `customers/`), so it can be used as-is to open the
app and try it out. It is the only place where a `data/` or `customers/` folder is tracked: the
negation patterns at the end of `.gitignore` re-include those two copies and nothing else.

Real customer files and the real food database never go in the repository. See `examples/README.md`.

## Migrating from the old Italian layout

```
python3 tools/migrate_to_english.py "<old folder>" "<new folder>"
```

Converts `data/alimenti.jsonl`, `equivalenze.json`, `diete-preimpostate.json`, `modelli.json`, `ricette.json`,
`indicazioni.json` and `clienti/*.json` to the new names and keys. The old folder is not modified.

## Publishing on GitHub Pages

1. Create a repository and upload the files of this folder. **Do not upload `data/` or `customers/`**: `.gitignore` excludes them.
2. **Settings → Pages → Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site will be at `https://<user>.github.io/<repository>/` (private repositories need a paid plan for Pages, and the site is public anyway).

To update the program, change the files and commit; the data on the user's computer is not touched. After an update reload with Ctrl/Cmd+Shift+R.

## Food database

`data/foods.jsonl` is generated from the composition tables with:

```
python3 tools/xlsx_to_jsonl.py Tables.xlsx data/foods.jsonl
```

Check the terms of use of the source before publishing the data.

## Local development

Serve the folder (which also contains `data/`) with any static server, e.g. `python3 -m http.server`: the app reads the files
and falls back to manual mode for saving. Without a server, opening `index.html` by double click cannot read `data/`.
