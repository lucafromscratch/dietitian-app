// Where data lives: a folder chosen by the user (File System Access API, Chrome/Edge).
//   <folder>/data/       foods.jsonl, recipes.json, templates.json, guidelines.json, ...
//   <folder>/customers/  one JSON file per customer (plus .backup/ and .trash/)
// Without a folder the app runs in "manual mode": files are uploaded by hand and saved via downloads.

// ---- IndexedDB: remembers the folder handle between visits
const idb = () => new Promise((resolve, reject) => {
  const request = indexedDB.open(IDB_NAME, 1);
  request.onupgradeneeded = () => request.result.createObjectStore("kv");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function idbGet(key) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const q = db.transaction("kv").objectStore("kv").get(key);
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}
async function idbSet(key, value) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const t = db.transaction("kv", "readwrite"), s = t.objectStore("kv");
    if (value === null) s.delete(key); else s.put(value, key);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

// ---- File System Access helpers (paths are relative to the chosen folder)
async function fsDir(path, create) {
  let dir = rootDir;
  for (const part of path.split("/").filter(Boolean)) dir = await dir.getDirectoryHandle(part, { create });
  return dir;
}
async function fsRead(dirPath, name) {
  try {
    const dir = await fsDir(dirPath, false);
    const file = await (await dir.getFileHandle(name)).getFile();
    return await file.text();
  } catch (e) { return null; }
}
// Keeps a copy of the previous content in .backup/ (at most one every few minutes, last BACKUP_KEEP)
async function fsBackup(dirPath, name, throttleMs) {
  try {
    const old = await fsRead(dirPath, name);
    if (old === null) return;
    const backupDir = await fsDir(dirPath + "/" + BACKUP_DIR, true), names = [];
    for await (const [n] of backupDir.entries()) if (n.startsWith(name + ".")) names.push(n);
    names.sort();
    if (names.length) {
      const last = await (await backupDir.getFileHandle(names[names.length - 1])).getFile();
      if (Date.now() - last.lastModified < throttleMs) return;
    }
    const backupName = name + "." + timestamp();
    const writable = await (await backupDir.getFileHandle(backupName, { create: true })).createWritable();
    await writable.write(old);
    await writable.close();
    names.push(backupName);
    for (const n of names.slice(0, -BACKUP_KEEP)) await backupDir.removeEntry(n);
  } catch (e) { /* a failed backup must not block saving */ }
}
async function fsWrite(dirPath, name, text, throttleMs) {
  const dir = await fsDir(dirPath, true), old = await fsRead(dirPath, name);
  if (old === text) return;
  if (old !== null) await fsBackup(dirPath, name, throttleMs || 0);
  const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await writable.write(text);
  await writable.close();
}

// ---- Data files
async function readDataFile(name) {
  if (manualFiles) return manualFiles[name] !== undefined ? manualFiles[name] : null;
  if (storeMode === "folder") return fsRead(DATA_DIR, name);
  try { const r = await fetch(DATA_DIR + "/" + name); return r.ok ? await r.text() : null; } catch (e) { return null; }
}
const writeDataFile = (name, text) => fsWrite(DATA_DIR, name, text, BACKUP_THROTTLE_MS);

// ---- Customer files
const writeCustomerFile = (name, text) => fsWrite(CUSTOMERS_DIR, name, text, BACKUP_THROTTLE_MS);
const readCustomerFile = name => fsRead(CUSTOMERS_DIR, name);
async function listCustomerFiles() {
  const out = [];
  try {
    const dir = await fsDir(CUSTOMERS_DIR, false);
    for await (const [name, handle] of dir.entries()) {
      if (handle.kind !== "file" || !CUSTOMER_FILE_PATTERN.test(name)) continue;
      try {
        const file = await handle.getFile(), parsed = JSON.parse(await file.text()), versions = parsed.versions || [];
        out.push({
          file: name, name: (parsed.customer || {}).name || "", versions: versions.length,
          lastDate: versions.reduce((m, v) => ((v.date || "") > m ? v.date : m), ""),
          modified: Math.floor(file.lastModified / 1000),
        });
      } catch (e) { /* skip unreadable files */ }
    }
  } catch (e) { /* no customers folder yet */ }
  return out.sort((a, b) => b.modified - a.modified);
}
// Deleting a customer moves the file to customers/.trash/
async function trashCustomerFile(name) {
  const text = await readCustomerFile(name);
  if (text === null) return;
  await fsWrite(CUSTOMERS_DIR + "/" + TRASH_DIR, timestamp() + "." + name, text);
  await (await fsDir(CUSTOMERS_DIR, false)).removeEntry(name);
}

// ---- What gets written back to data/ when the user changes something
const guidelinesFileObject = () => {
  const g = guidelineValues();
  return { guidelines: g.guidelines, frequencies: g.frequencies, seasonal: g.seasonal, notes: g.notes };
};
const currentData = () => ({
  foods: foods.map(foodToRow).join("\n") + "\n",
  recipes: JSON.stringify({ recipes: allRecipes() }, null, 1) + "\n",
  templates: JSON.stringify({ templates: allTemplates() }, null, 1) + "\n",
  guidelines: JSON.stringify(guidelinesFileObject(), null, 1) + "\n",
  categories: JSON.stringify({ categories: savedCategories, subcategories: savedSubcategories }, null, 1) + "\n",
});

const storageMessage = () => (isConnected()
  ? "● Cartella dati collegata («" + rootDir.name + "»): salvataggio automatico"
  : "○ Modalità manuale: esporta i file per aggiornarli");
function showStorageStatus(ok, message) {
  const el = $("#storage-status");
  el.textContent = ok === false ? "⚠ Salvataggio dei dati non riuscito: " + message : storageMessage() + (ok ? " · salvato alle " + clockTime() : "");
  el.style.color = ok === false ? "var(--bad)" : "";
}

async function syncData() {
  if (syncing || !isConnected()) return;
  const data = currentData(), jobs = WRITABLE_DATA.filter(k => data[k] !== lastSaved[k]);
  if (!jobs.length) return;
  syncing = true;
  let ok = true, message = "";
  for (const k of jobs) {
    try { await writeDataFile(DATA_FILES[k], data[k]); lastSaved[k] = data[k]; }
    catch (e) { ok = false; message = e.message; break; }
  }
  syncing = false;
  showStorageStatus(ok, message);
  persistLocal();
}

// Pending (not yet written) changes survive a page reload in localStorage; customers never do
function persistLocal() {
  let pending = { customFoods, foodOverrides, templates: localTemplates, recipes: localRecipes, guidelines: guidelineOverrides };
  if (isConnected()) {
    const data = currentData(), changed = k => data[k] !== lastSaved[k];
    pending = {
      customFoods: changed("foods") ? customFoods : [], foodOverrides: changed("foods") ? foodOverrides : {},
      templates: changed("templates") ? localTemplates : [], recipes: changed("recipes") ? localRecipes : [],
      guidelines: changed("guidelines") ? guidelineOverrides : {},
    };
  }
  try { localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(pending)); } catch (e) { /* storage unavailable */ }
  if (isConnected()) syncData();
}

// ---- Choosing / reconnecting the data folder
// The folder name is free: the app only looks for the data/ and customers/ subfolders inside it.
// moved = true when the saved folder could not be read (moved, renamed or deleted on disk).
function showFolderDialog(savedHandle, moved) {
  return new Promise(resolve => {
    const box = $("#folder-dialog"), buttons = $("#folder-dialog-buttons");
    const showError = text => ($("#folder-dialog-error").textContent = text || "");
    const finish = handle => { box.hidden = true; resolve(handle); };

    const checkFolder = async handle => {
      rootDir = handle;
      if ((await fsRead(DATA_DIR, DATA_FILES.foods)) !== null) return finish(handle);
      $("#folder-dialog-title").textContent = "Cartella senza dati";
      $("#folder-dialog-text").textContent = "In «" + handle.name + "» non ci sono i file di dati: forse è stata spostata o rinominata, oppure non è quella giusta. Scegli la cartella dei dati corretta (quella con la sottocartella data), oppure importa qui i file di dati.";
      buttons.innerHTML = '<label class="btn" style="cursor:pointer">Importa i file di dati…<input id="import-data-input" type="file" multiple accept=".json,.jsonl" hidden></label><button class="btn ghost" id="pick-other-btn">Scegli un’altra cartella</button>';
      $("#import-data-input").onchange = async e => {
        showError();
        try {
          for (const file of e.target.files) if (ALL_DATA_FILES.includes(file.name)) await fsWrite(DATA_DIR, file.name, await file.text());
          await checkFolder(handle);
        } catch (err) { showError("Impossibile scrivere nella cartella: " + err.message); }
      };
      $("#pick-other-btn").onclick = pickFolder;
    };
    const pickFolder = async () => {
      showError();
      try { await checkFolder(await showDirectoryPicker({ id: "diet-planner", mode: "readwrite" })); }
      catch (err) {
        if (err.name !== "AbortError") showError(err.name === "SecurityError"
          ? "Chrome non permette di scegliere questa cartella: scegli una sottocartella (per esempio «Piano Dieta» dentro Documenti)."
          : "Errore: " + err.message);
      }
    };

    if (!window.showDirectoryPicker) {
      $("#folder-dialog-title").textContent = "Browser non adatto";
      $("#folder-dialog-text").textContent = "Questo browser non può collegare una cartella del computer. Per salvare i dati automaticamente apri Piano Dieta con Google Chrome o Microsoft Edge. In alternativa puoi usare la modalità manuale (link qui sotto).";
      buttons.innerHTML = "";
    } else if (moved) {
      $("#folder-dialog-title").textContent = "Cartella dei dati non trovata";
      $("#folder-dialog-text").textContent = "La cartella «" + savedHandle.name + "» non contiene più i file di dati: forse l’hai spostata, rinominata o cancellata. Scegli di nuovo la cartella dei dati: il nome e il percorso non hanno importanza, purché contenga le sottocartelle data e customers.";
      buttons.innerHTML = '<button class="btn" id="pick-other-btn">Scegli la cartella…</button>';
      $("#pick-other-btn").onclick = pickFolder;
    } else if (savedHandle) {
      $("#folder-dialog-title").textContent = "Riconnetti la cartella dei dati";
      $("#folder-dialog-text").textContent = "Per leggere e salvare i dati serve il permesso di accedere alla cartella «" + savedHandle.name + "». Resta tutto sul tuo computer.";
      buttons.innerHTML = '<button class="btn" id="grant-access-btn">Consenti l’accesso</button><button class="btn ghost" id="pick-other-btn">Scegli un’altra cartella</button>';
      $("#grant-access-btn").onclick = async () => {
        showError();
        try { (await savedHandle.requestPermission({ mode: "readwrite" })) === "granted" ? await checkFolder(savedHandle) : showError("Permesso non concesso."); }
        catch (err) { showError("Errore: " + err.message); }
      };
      $("#pick-other-btn").onclick = pickFolder;
    } else {
      $("#folder-dialog-title").textContent = "Scegli la cartella dei dati";
      $("#folder-dialog-text").textContent = "Seleziona la cartella con le sottocartelle data e customers: lì verranno salvati alimenti, ricette e clienti, sul tuo computer, senza passare da internet. Il nome della cartella non conta: puoi rinominarla o spostarla anche dopo il primo accesso, e ricollegarla con «Cambia cartella dati».";
      buttons.innerHTML = '<button class="btn" id="pick-other-btn">Scegli la cartella…</button>';
      $("#pick-other-btn").onclick = pickFolder;
    }

    $("#manual-files-input").onchange = async e => {
      showError();
      const files = {};
      for (const file of e.target.files) if (ALL_DATA_FILES.includes(file.name)) files[file.name] = await file.text();
      if (!files[DATA_FILES.foods]) { showError("Seleziona tutti i file di dati (almeno " + DATA_FILES.foods + ")."); return; }
      manualFiles = files;
      finish(null);
    };
    box.hidden = false;
  });
}

async function initStorage() {
  let handle = null;
  try { handle = await idbGet("dir"); } catch (e) { /* no IndexedDB */ }
  let moved = false;
  if (handle) {
    let permission = "prompt";
    try { permission = await handle.queryPermission({ mode: "readwrite" }); } catch (e) { /* ignore */ }
    if (permission === "granted") {
      rootDir = handle;
      if ((await fsRead(DATA_DIR, DATA_FILES.foods)) !== null) { storeMode = "folder"; return; }
      moved = true;   // permission OK but no data: the folder was moved, renamed or emptied on disk
      rootDir = null;
    }
  } else if (!repickRequested()) {
    // Development: data/ served next to index.html, read-only
    try { const r = await fetch(DATA_DIR + "/" + DATA_FILES.foods); if (r.ok) return; } catch (e) { /* not available */ }
  }
  const chosen = await showFolderDialog(handle, moved);
  if (chosen) {
    rootDir = chosen;
    storeMode = "folder";
    try { await idbSet("dir", chosen); } catch (e) { /* ignore */ }
  }
}

// ---- Changing the folder after the first access (e.g. the data was moved on disk)

// Set while reloading after «Cambia cartella dati», so the app asks for the new folder
// instead of using the data/ served next to index.html (development shortcut).
const REPICK_KEY = "diet-planner-repick";
function repickRequested() {
  try { const v = sessionStorage.getItem(REPICK_KEY) === "1"; sessionStorage.removeItem(REPICK_KEY); return v; }
  catch (e) { return false; }
}

// Saves what is pending, forgets the saved folder and reloads: the data itself is not touched,
// the app only asks again where it is now. The new location can be any folder, with any name.
async function changeDataFolder() {
  if (isConnected()) {
    if (isDirty && state.customer.trim()) await saveCustomerNow();
    if (isDirty && !confirm("Ci sono modifiche non salvate nella dieta in corso e verranno perse. Cambiare cartella dati e ricaricare la pagina?")) return;
  } else if ((isDirty || manualFiles) && !confirm("La pagina verrà ricaricata per scegliere la cartella dei dati: le modifiche non salvate e i file caricati a mano verranno perso. Continuare?")) return;
  isDirty = false;   // confirmed: the browser must not ask again while reloading
  try { sessionStorage.setItem(REPICK_KEY, "1"); } catch (e) { /* ignore */ }
  try { await idbSet("dir", null); } catch (e) { /* ignore */ }
  location.reload();
}

// The header button is always visible, also with data already loaded: it switches to another
// folder ("cambia cartella dati") or offers to connect one in manual mode ("collega cartella dati").
function updateFolderButton() {
  const btn = $("#change-folder-top");
  if (!btn) return;   // the button may be missing on a cached page
  btn.textContent = isConnected() ? "cambia cartella dati" : "collega cartella dati";
  btn.title = isConnected()
    ? "Scegli un’altra cartella dei dati: per usare dati aggiornati o alternativi, o se hai spostato quella attuale"
    : "Collega una cartella dei dati per il salvataggio automatico";
}

function initFolderControls() {
  updateFolderButton();
  const change = async e => { e.preventDefault(); await changeDataFolder(); };
  const link = $("#change-folder-link");
  if (link) link.onclick = change;   // the footer link may be missing on a cached page
  const top = $("#change-folder-top");
  if (top) top.onclick = change;     // the header button may be missing on a cached page
}
