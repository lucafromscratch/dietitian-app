// "Alimenti" and "Medie" tabs, and the add/edit food dialog.

const nutrientCells = n =>
  `<td class="kcal-cell">${round0(n.kcal)}</td><td>${round1(n.protein)}</td><td>${round1(n.carbs)}</td>` +
  `<td>${round1(n.sugars || 0)}</td><td>${round1(n.fat)}</td><td>${round1(n.fiber)}</td>`;

// Average row(s) shown on top of the foods table when a category with subcategories is selected:
// the main category row is clickable and expands to reveal the subcategory averages.
function averageRowsHtml(category, subcategory) {
  const subs = usedSubcategoriesOf(category);
  if (!subs.length || !foodIndex["★" + category]) return "";
  if (subcategory && !subs.includes(subcategory)) subcategory = "";    // stale filter value
  const rows = [];
  const addRow = (label, avg, expandable) => {
    const open = expandable && openSubcategories.has(category);
    rows.push(`<tr class="avg-row ${expandable ? "avg-category" : "avg-sub"}"` +
      (expandable ? ` data-category="${escapeHtml(category)}" tabindex="0" role="button" aria-expanded="${open}" title="Mostra o nascondi le sottocategorie"` : "") + ">" +
      `<td class="left" colspan="2">${expandable ? `<span class="chevron">${open ? "▾" : "▸"}</span> ` : ""}${escapeHtml(label)}</td>` +
      `${nutrientCells(avg)}<td></td></tr>`);
  };
  if (subcategory) addRow("› " + capitalize(subcategory), foodIndex["★" + category + "|" + subcategory], false);
  else {
    addRow(capitalize(category), foodIndex["★" + category], true);
    if (openSubcategories.has(category)) subs.forEach(sub => addRow("› " + capitalize(sub), foodIndex["★" + category + "|" + sub], false));
  }
  return rows.join("");
}

function renderFoods() {
  const query = $("#food-search").value.toLowerCase(), [category, subcategory] = $("#food-category-filter").value.split("|");
  const averages = averageRowsHtml(category, subcategory);
  $("#foods-body").innerHTML = averages + foods
    .filter(f => (!category || f.category === category) && (!subcategory || f.subcategory === subcategory) && f.name.toLowerCase().includes(query))
    .map(f => `<tr><td>${escapeHtml(f.name)}${foodOverrides[f.name] ? " *" : ""}</td>` +
      `<td class="left muted">${escapeHtml(capitalize(f.category))}${f.subcategory ? ` › ${escapeHtml(capitalize(f.subcategory))}` : ""}</td>${nutrientCells(f)}` +
      `<td style="white-space:nowrap"><button class="icon-btn" data-action="edit-food" data-food="${escapeHtml(f.name)}" title="Modifica">✎</button>` +
      `${customFoods.includes(f) ? `<button class="icon-btn" data-action="delete-food" data-food="${escapeHtml(f.name)}" title="Elimina">✕</button>` : ""}</td></tr>`)
    .join("");
}

// Expands / collapses a category with subcategories (click, Enter or Space) in both tabs
function toggleCategorySubs(category) {
  if (openSubcategories.has(category)) openSubcategories.delete(category); else openSubcategories.add(category);
  renderFoods(); renderAverages();
}
const categoryRowFromEvent = e => e.target.closest("tr[data-category]");

function renderAverages() {
  $("#averages-body").innerHTML = usedCategories().map(category => {
    const avg = foodIndex["★" + category], subs = usedSubcategoriesOf(category), open = openSubcategories.has(category);
    const mainRow = `<tr${subs.length ? ` class="avg-row avg-category" data-category="${escapeHtml(category)}" tabindex="0" role="button" aria-expanded="${open}" title="Mostra o nascondi le sottocategorie"` : ""}>` +
      `<td>${subs.length ? `<span class="chevron">${open ? "▾" : "▸"}</span> ` : ""}${escapeHtml(capitalize(category))}</td><td>${avg.count}</td>${nutrientCells(avg)}</tr>`;
    return mainRow + (open ? subs.map(sub => {
      const s = foodIndex["★" + category + "|" + sub];
      return `<tr class="avg-row avg-sub"><td>› ${escapeHtml(capitalize(sub))}</td><td>${s.count}</td>${nutrientCells(s)}</tr>`;
    }).join("") : "");
  }).join("");
}

function renderCategoryControls() {
  const current = $("#food-category-filter").value;
  $("#food-category-filter").innerHTML = '<option value="">Tutte le categorie</option>' +
    usedCategories().map(c => `<option value="${escapeHtml(c)}">${escapeHtml(capitalize(c))}</option>` +
      usedSubcategoriesOf(c).map(s => `<option value="${escapeHtml(c + "|" + s)}">&nbsp;&nbsp;› ${escapeHtml(capitalize(s))}</option>`).join("")).join("");
  $("#food-category-filter").value = current;
  // Suggestions for the dialog: every saved category, also the ones without foods yet
  $("#category-list").innerHTML = categories().map(c => `<option value="${escapeHtml(c)}">`).join("");
}

// ---- Add / edit dialog (values are per 100 g; a serving weight converts label values)
const FOOD_FORM_FIELDS = ["name", "brand", "category", "subcategory", "kcal", "protein", "carbs", "sugars", "fat", "fiber", "serving"];

// Suggestions in the dialog: categories and subcategories come from the data (data/categories.json
// and the foods), so typing a new value is enough to add it
function fillCategoryOptions() {
  const category = $("#food-category").value.trim();
  $("#subcategory-list").innerHTML = (category ? subcategoriesOf(category) : allSubcategories())
    .map(s => `<option value="${escapeHtml(s)}">`).join("");
}

// Remembers a category / subcategory used by a food so the dialog keeps suggesting it;
// savedCategories and savedSubcategories are written back to data/categories.json
function rememberCategory(category, subcategory) {
  if (!category) return;
  if (!savedCategories.includes(category)) savedCategories.push(category);
  if (subcategory && !(savedSubcategories[category] || []).includes(subcategory)) {
    (savedSubcategories[category] = savedSubcategories[category] || []).push(subcategory);
  }
}

function openFoodModal(foodName) {
  editingFoodName = foodName;
  FOOD_FORM_FIELDS.forEach(f => ($("#food-" + f).value = ""));
  $("#food-error").textContent = "";
  if (foodName) {
    const f = foodIndex[foodName], isCustom = customFoods.some(c => c.name === foodName);
    $("#food-modal-title").textContent = "Modifica alimento (valori per 100 g)";
    $("#food-name").value = foodName;
    $("#food-name").disabled = $("#food-brand").disabled = !isCustom;
    $("#food-category").value = f.category;
    $("#food-subcategory").value = f.subcategory || "";
    fillCategoryOptions();
    NUTRIENTS.forEach(k => ($("#food-" + k).value = f[k] || 0));
    $("#food-reset-btn").hidden = !foodOverrides[foodName];
    $("#food-save-btn").textContent = "Salva modifiche";
  } else {
    $("#food-modal-title").textContent = "Aggiungi alimento o prodotto";
    $("#food-name").disabled = $("#food-brand").disabled = false;
    $("#food-reset-btn").hidden = true;
    $("#food-save-btn").textContent = "Aggiungi al database";
    fillCategoryOptions();
  }
  $("#food-modal").hidden = false;
  $("#food-name").focus();
}

// A renamed custom food must be renamed wherever it is already used
function renameFoodReferences(oldName, newName) {
  const rename = item => {
    if (item.food === oldName) item.food = newName;
    if (item.alternatives) item.alternatives = item.alternatives.map(a => (a === oldName ? newName : a));
  };
  state.days.forEach(day => day.forEach(meal => {
    meal.items.forEach(rename);
    if (meal.saltyVariant) meal.saltyVariant.items.forEach(rename);
  }));
  [...fileRecipes, ...localRecipes].forEach(r => r.ingredients.forEach(i => {
    if (i.food === oldName) i.food = newName;
    if (i.alternatives) i.alternatives = i.alternatives.map(a => (a === oldName ? newName : a));
  }));
}

// ---- Deleting a custom food that is still referenced: warn with an informed confirm()
// A meal references a food by name in its items, in their alternatives, or in the salty variant
const mealUsesFood = (meal, name) => {
  const uses = t => t.food === name || (t.alternatives || []).includes(name);
  return meal.items.some(uses) || (meal.saltyVariant && meal.saltyVariant.items.some(uses));
};
// How many places still reference a food name: current diet, recipe book, saved templates
function foodUsage(name) {
  const diet = state.days.reduce((n, day) => n + day.filter(m => mealUsesFood(m, name)).length, 0);
  const recipes = allRecipes().filter(r => (r.ingredients || []).some(i => i.food === name || (i.alternatives || []).includes(name))).length;
  const templates = allTemplates().filter(t => (t.days || []).some(day => day.some(m => mealUsesFood(m, name)))).length;
  return { diet, recipes, templates };
}
// Italian confirm text for deleting a referenced food; "" when the food is not used anywhere
function foodUsageWarning(name) {
  const u = foodUsage(name);
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
  const parts = [
    u.diet && plural(u.diet, "pasto della dieta corrente", "pasti della dieta corrente"),
    u.recipes && plural(u.recipes, "ricetta del ricettario", "ricette del ricettario"),
    u.templates && plural(u.templates, "modello salvato", "modelli salvati"),
  ].filter(Boolean);
  return parts.length ? "«" + name + "» è usato in: " + parts.join(", ") +
    ". Eliminare comunque? I riferimenti non più validi conterranno 0 kcal." : "";
}

function saveFoodFromModal() {
  const brand = $("#food-brand").value.trim();
  const name = ($("#food-name").value.trim() + (brand ? " (" + brand + ")" : "")).trim();
  const category = $("#food-category").value.trim();
  if (!name || !category || (foodIndex[name] && name !== editingFoodName)) {
    $("#food-error").textContent = "Inserisci nome e categoria; il nome deve essere nuovo.";
    return;
  }
  const serving = +$("#food-serving").value, factor = serving > 0 ? 100 / serving : 1;
  const value = k => (+$("#food-" + k).value || 0) * factor;
  const protein = value("protein"), carbs = value("carbs"), fat = value("fat");
  const kcal = $("#food-kcal").value === "" ? protein * 4 + carbs * 4 + fat * 9 : +$("#food-kcal").value * factor;
  const subcategory = $("#food-subcategory").value.trim();   // "" = no subcategory
  const values = { category, subcategory, kcal: round1(kcal), protein: round1(protein), carbs: round1(carbs), sugars: round1(value("sugars")), fat: round1(fat), fiber: round1(value("fiber")) };
  rememberCategory(category, subcategory);

  if (editingFoodName) {
    const custom = customFoods.find(f => f.name === editingFoodName);
    if (custom) {
      if (name !== editingFoodName) renameFoodReferences(editingFoodName, name);
      Object.assign(custom, values, { name });
    } else foodOverrides[editingFoodName] = values;
  } else customFoods.push({ name, ...values });
  $("#food-modal").hidden = true;
  renderAll();
}

// Imports a .jsonl text: valid rows are merged into the database, invalid ones are reported with
// their line number and reason instead of breaking the whole import
function importFoods(text) {
  const { foods, skipped } = parseFoodsFile(text);
  foods.forEach(food => {
    rememberCategory(food.category, food.subcategory);
    const base = baseFoods.find(b => b.name === food.name);
    if (base) {
      const values = { ...food }; delete values.name; delete values.extra;
      if (values.subcategory === undefined) values.subcategory = base.subcategory;   // an older file without subcategories keeps the base ones
      if (sameNutrition(base, values)) delete foodOverrides[food.name]; else foodOverrides[food.name] = values;
    } else {
      const i = customFoods.findIndex(c => c.name === food.name);
      if (i < 0) customFoods.push(food); else customFoods[i] = food;
    }
  });
  if (skipped.length) {
    const first = skipped[0];
    alert("Ignorate " + skipped.length + (skipped.length === 1 ? " riga non valida" : " righe non valide") +
      " (es. riga " + first.line + ": " + first.reason + "). Correggi il file e riprova per includerle.");
  }
}

function initFoodsView() {
  $("#food-search").oninput = renderFoods;
  $("#food-category-filter").onchange = renderFoods;
  $("#add-food-btn").onclick = () => openFoodModal(null);
  $("#food-save-btn").onclick = saveFoodFromModal;
  $("#food-cancel-btn").onclick = () => ($("#food-modal").hidden = true);
  $("#food-modal").onclick = e => { if (e.target.id === "food-modal") e.target.hidden = true; };
  $("#food-reset-btn").onclick = () => { delete foodOverrides[editingFoodName]; $("#food-modal").hidden = true; renderAll(); };
  $("#food-category").oninput = fillCategoryOptions;
  // A category row with subcategories expands / collapses on click, Enter or Space (both tabs)
  const categoryRowKey = e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const row = categoryRowFromEvent(e);
    if (row) { e.preventDefault(); toggleCategorySubs(row.dataset.category); }
  };
  $("#foods-body").onkeydown = categoryRowKey;
  $("#averages-body").onkeydown = categoryRowKey;
  $("#averages-body").onclick = e => { const row = categoryRowFromEvent(e); if (row) toggleCategorySubs(row.dataset.category); };
  $("#foods-body").onclick = e => {
    const averageRow = categoryRowFromEvent(e);
    if (averageRow) { toggleCategorySubs(averageRow.dataset.category); return; }
    const button = e.target.closest("button[data-action]");
    if (!button) return;
    const name = button.dataset.food;
    if (button.dataset.action === "edit-food") openFoodModal(name);
    else if (button.dataset.action === "delete-food") {
      const warning = foodUsageWarning(name);
      if (warning && !confirm(warning)) return;   // referenced somewhere: delete only if the user accepts the warning
      customFoods = customFoods.filter(f => f.name !== name);
      renderAll();
    }
  };
  $("#export-foods-btn").onclick = () => downloadFile(DATA_FILES.foods, foods.map(foodToRow).join("\n") + "\n", "application/x-ndjson");
  $("#import-foods-input").onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try { importFoods(await file.text()); renderAll(); }
    catch (err) { alert("File non valido: serve un .jsonl con una riga JSON per alimento."); }
    e.target.value = "";
  };
}
