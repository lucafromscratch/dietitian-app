# Piano Dieta – Meal Planning Tool for Dietitians

A static web app for creating weekly meal plans, built with plain HTML, CSS and JavaScript — no framework, no build step, no external resources. The interface is in Italian; code, files and JSON keys are in English.

**This repository contains only the program.** All data (foods, recipes, templates, clients) lives in a folder on the user's computer and is never uploaded. No server, no account.

## What it does

- Food database with per-100 g values and category averages
- Recipe book and in-meal recipes
- Preset diets and saved templates
- Weekly plan with food alternatives and a "salty breakfast" variation
- Guidelines, weekly frequencies and seasonality tables
- Printable client sheet (A4 landscape / PDF)

## How it works

- The app is published as a static site (GitHub Pages).
- On first visit, opened in **Chrome or Edge**, the user selects a data folder (any name). The app looks for `data/` and `customers/` subfolders inside it and saves everything there automatically; the browser remembers the folder.
- Safari and Firefox cannot connect to a folder, so the app offers a **manual mode**: data files are uploaded per session and saved via the "Esporta" / "Salva" buttons, which download files.

## Project structure

```
index.html            page layout
style.css             styles, light/dark theme, print layout
js/
  config.js           constants (days, criteria, folder and file names)
  utils.js            small helpers
  state.js            app state and defaults
  nutrition.js        food model, nutrient calculation, substitutions
  storage.js          data-folder access (File System Access API), backup, auto-sync
  foods-view.js       "Alimenti" / "Medie" tabs, add/edit food dialogs
  recipes.js          recipe book and in-meal recipes
  diet-view.js        "Dieta" tab: days, meals, substitutions, presets, templates
  guidelines.js       "Indicazioni", "Frequenze", "Stagionalità" tabs and default texts
  sheets.js           client sheet (plan, alternatives, recipes, guidelines) and printing
  customers.js        client file, versions, auto-save
  main.js             startup and main rendering function
examples/
  README.md           description of the example data and how to use it
  data/               synthetic data folder (fabricated values, real structure)
  customers/          one synthetic client file, for testing only
```

Scripts are plain classic scripts sharing a single global scope, loaded in the order listed in `index.html`.

## Data

The data folder is not part of this repository and is distributed to users separately. Real client files and the real food database must **never** be committed — there is no `.gitignore` to prevent this automatically.

`examples/` contains synthetic data (fabricated nutritional values, a fictional "Mario Rossi") laid out like a real data folder, so the app can be opened and tried without real data. See `examples/README.md`.

The data-file formats (JSON schemas for `foods.jsonl`, `equivalences.json`, `preset-diets.json`, etc.) are documented in [`docs/data-format.md`](docs/data-format.md).

## Local development

Serve the folder with any static server, e.g. `python3 -m http.server`, then copy `examples/data/` next to `index.html` as `data/`. Without a server, opening `index.html` by double-click cannot read `data/`.

## Publishing on GitHub Pages

1. Create a repository and push the files. **Do not add real `data/` or `customers/` folders** (check what you commit — there is no `.gitignore`).
2. **Settings → Pages → Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site will be at `https://<user>.github.io/<repository>/`.