# Local Development

How to run the app from the repository while changing its code. There is nothing to install, no build step and no dependencies: the files in the repository are the program itself.

## Run the app

1. Serve the repository folder with any static server, e.g. `python3 -m http.server 8000`, then open `http://localhost:8000/`.
2. Give the app something to load: `cp -r examples/data data` next to `index.html`. When the folder you select has no data, the app offers to import from this `data/` folder (see [`data-format.md`](data-format.md)).
3. Open the app in Chrome or Edge and select a data folder — for experiments, a scratch folder is best; if it is empty, accept the import from `data/`. For the synthetic client, copy `examples/customers/` into that folder. In Safari or Firefox the folder cannot be connected, so use the manual mode.

A server is needed because the app reads files with `fetch()`, which browsers block on `file://`: double-clicking `index.html` opens the page but cannot read `data/`.

## Notes for changing the code

- Scripts are plain classic scripts sharing a single global scope, loaded in the order listed in `index.html`; a new file must be added there.
- Quick syntax check of a changed script: `node --check js/<file>.js`.
- Real client files and the real food database must never be committed, and there is no `.gitignore`: check `git status` before every commit.