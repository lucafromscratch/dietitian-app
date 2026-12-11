# Example data (synthetic)

Everything in this folder is **made up**: the nutritional values are invented, the food names are
generic, and "Mario Rossi" is not a real person. The files exist only so that the app can be opened
and exercised without any real data.

**No real customer file and no real food database ever belongs in this repository.** Customer files
contain health data and stay on the user's computer (see the privacy note in the main `README.md`).

## Layout

The folder mirrors the data folder the app expects, so it can be used as-is:

```
examples/
  data/
    foods.jsonl          6 foods, per 100 g, values invented
    equivalences.json    3 groups + one one-way substitution (patate -> pane)
    preset-diets.json    one preset diet ("Demo"), a single day plan A used for the whole week
    templates.json       one saved template ("Modello demo")
    recipes.json         one recipe with an alternative
    guidelines.json      default notes / guidelines / frequencies / seasonal table
    categories.json      the categories and the one subcategory used by foods.jsonl
  customers/
    mario-rossi.json     one customer file, one version, one full day of meals (about 1640 kcal)
```

## Using them

**With a connected folder (Chrome / Edge):** copy `examples/` to a folder of your computer and pick
that folder with «Scegli la cartella…». The app looks for the `data/` and `customers/` subfolders
inside it, so `examples/` works unchanged.

**For development:** serve the repository root with any static server, then copy `examples/data/`
next to `index.html` as `data/`:

```
cp -r examples/data data
python3 -m http.server
```

Without a server, opening `index.html` by double click cannot read `data/`.

## Why `examples/data/` is tracked although `.gitignore` lists `data/`

`.gitignore` excludes `data/` and `customers/` at every level, so real data can never be committed by
accident. The two negation patterns at the end of `.gitignore` re-include **only** the copies under
`examples/`. Nothing else is re-included: a `data/` folder anywhere else stays ignored.