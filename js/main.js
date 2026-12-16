// Start-up and the main render function.

// Re-renders everything from the current state. Called after every change.
function renderAll() {
  isDirty = dietSnapshot() !== savedSnapshot;
  rebuildFoodIndex();
  renderCategoryControls();
  renderFoods();
  renderAverages();
  renderDiet();
  renderSheets();
  renderCustomerStatus();
  renderPresetSelect();
  renderRecipeLibrary();
  renderGuidelineEditors();
  persistLocal();
  scheduleAutosave();
}

function showLoadError(fileName) {
  document.body.insertAdjacentHTML("afterbegin",
    '<p style="margin:16px;padding:12px;border:1px solid var(--bad);border-radius:8px;color:var(--bad)">Impossibile caricare il file di dati <b>' + escapeHtml(fileName) +
    '</b>. Controlla che la cartella scelta contenga la sottocartella <b>data</b> con tutti i file, poi <a href="" style="color:inherit">ricarica la pagina</a>. ' +
    'Per scegliere un’altra cartella apri la pagina con Chrome e usa «Cambia cartella dati».</p>');
}

// Non-blocking banner for foods.jsonl rows that were skipped because they were not valid
function showLoadWarning(skipped) {
  const preview = skipped.slice(0, 6).map(s => "riga " + s.line + " (" + s.reason + ")").join(", ");
  const more = skipped.length > 6 ? ", … altre " + (skipped.length - 6) : "";
  document.body.insertAdjacentHTML("afterbegin",
    '<p style="margin:16px;padding:12px;border:1px solid var(--ln);border-radius:8px;background:var(--sf)">⚠ <b>' +
    skipped.length + (skipped.length === 1 ? " riga di foods.jsonl è stata ignorata" : " righe di foods.jsonl sono state ignorate") +
    ":</b> " + preview + more + ". I dati validi sono stati caricati: correggi il file e ricarica la pagina per includerle.</p>");
}

async function loadData() {
  loadLocalState();
  await initStorage();
  document.body.classList.toggle("connected", isConnected());
  updateFolderButton();

  try {
    const read = async name => { const text = await readDataFile(name); if (text === null) throw new Error(name); return text; };
    const [foodsText, equivalencesText, presetsText, templatesText, recipesText, guidelinesText] = await Promise.all(
      [DATA_FILES.foods, DATA_FILES.equivalences, DATA_FILES.presetDiets, DATA_FILES.templates, DATA_FILES.recipes, DATA_FILES.guidelines].map(read));
    const parsedFoods = parseFoodsFile(foodsText);
    baseFoods = parsedFoods.foods;
    // A foods.jsonl where every row is invalid is a load error; a few bad rows only warn
    if (!baseFoods.length && parsedFoods.skipped.length) throw new Error("foods.jsonl (tutte le righe non valide)");
    if (parsedFoods.skipped.length) showLoadWarning(parsedFoods.skipped);
    const equivalences = JSON.parse(equivalencesText);
    equivalenceGroups = equivalences.groups;
    groupCriteria = equivalences.criteria;
    oneWaySubstitutes = equivalences.oneWay;
    const presets = JSON.parse(presetsText);
    presetDiets = presets.diets;
    saltyBreakfastTemplate = presets.saltyBreakfast;
    fileTemplates = JSON.parse(templatesText).templates || [];
    fileRecipes = JSON.parse(recipesText).recipes || [];
    guidelineDefaults = JSON.parse(guidelinesText);
  } catch (err) { showLoadError(err.message); return; }

  // categories.json is optional: without it (or if it is corrupted) the categories are the ones used by the foods
  try {
    const saved = JSON.parse(await readDataFile(DATA_FILES.categories) || "null");
    if (saved) { savedCategories = saved.categories || []; savedSubcategories = saved.subcategories || {}; }
  } catch (e) { /* a corrupted categories.json is ignored */ }

  // Local changes that are already present in the files are absorbed
  Object.keys(foodOverrides).forEach(name => {
    const base = baseFoods.find(f => f.name === name);
    if (!base || sameNutrition(foodOverrides[name], base)) delete foodOverrides[name];
  });
  customFoods = customFoods.filter(food => {
    const base = baseFoods.find(f => f.name === food.name);
    if (!base) return true;
    if (!sameNutrition(food, base)) { const values = { ...food }; delete values.name; delete values.extra; foodOverrides[food.name] = values; }
    return false;
  });

  if (isConnected()) {
    // From now on every list is saved back to the folder, so all of it is editable
    lastSaved = {
      foods: baseFoods.map(foodToRow).join("\n") + "\n",
      recipes: JSON.stringify({ recipes: fileRecipes }, null, 1) + "\n",
      templates: JSON.stringify({ templates: fileTemplates }, null, 1) + "\n",
      guidelines: JSON.stringify({ guidelines: guidelineDefaults.guidelines, frequencies: guidelineDefaults.frequencies, seasonal: guidelineDefaults.seasonal, notes: guidelineDefaults.notes || "" }, null, 1) + "\n",
      categories: JSON.stringify({ categories: savedCategories, subcategories: savedSubcategories }, null, 1) + "\n",
    };
    localRecipes = allRecipes(); fileRecipes = [];
    localTemplates = allTemplates(); fileTemplates = [];
  } else {
    localRecipes = localRecipes.filter(r => !fileRecipes.some(f => JSON.stringify(f) === JSON.stringify(r)));
    localTemplates = localTemplates.filter(t => !fileTemplates.some(f => JSON.stringify(f) === JSON.stringify(t)));
  }

  applyGuidelineDefaults();
  savedSnapshot = dietSnapshot();
  $("#storage-status").textContent = storageMessage();
  renderAll();
}

function initNavigation() {
  $("#nav").onclick = e => {
    const tab = e.target.dataset.tab;
    if (!tab) return;
    $$("#nav button").forEach(b => b.classList.toggle("on", b === e.target));
    $$("section").forEach(s => s.classList.toggle("on", s.id === "tab-" + tab));
    if (tab === "sheet") fitSheets();
  };
  addEventListener("keydown", e => {
    if (e.key === "Escape") $$(".modal").forEach(m => { if (m.id !== "folder-dialog") m.hidden = true; });
  });
  addEventListener("beforeunload", e => { if (isDirty) { e.preventDefault(); e.returnValue = ""; } });
}

initNavigation();
initFoodsView();
initRecipes();
initDietView();
initGuidelines();
initSheets();
initCustomers();
initFolderControls();
loadData();
