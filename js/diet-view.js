// "Dieta" tab: days, meals, items, substitutions, presets and templates.

// <option> list of all foods grouped by category (alphabetical inside each group, like the
// substitution search), plus category averages ("a scelta"). With a query, only foods whose name
// contains it are listed: empty groups and averages are skipped and the selected food is kept.
function foodOptions(selected, query) {
  const q = (query || "").trim().toLowerCase();
  const option = f => `<option value="${escapeHtml(f.name)}"${f.name === selected ? " selected" : ""}>${escapeHtml(f.name)}</option>`;
  let html = "";
  usedCategories().forEach(category => {
    const list = foods.filter(f => f.category === category && (!q || f.name === selected || f.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, "it"));
    if (list.length) html += `<optgroup label="${escapeHtml(capitalize(category))}">` + list.map(option).join("") + "</optgroup>";
  });
  const averages = usedCategories()
    .filter(c => !q || "★" + c === selected || (capitalize(c) + " (a scelta)").toLowerCase().includes(q))
    .map(c => `<option value="★${escapeHtml(c)}"${"★" + c === selected ? " selected" : ""}>${escapeHtml(capitalize(c))} (a scelta)</option>`);
  if (averages.length || !q) html += '<optgroup label="Medie per categoria">' + averages.join("") + "</optgroup>";
  return html;
}

const dayOptions = () => DAY_NAMES.map((d, k) => `<option value="${k}">${d}</option>`).join("");

function renderDayBar() {
  $("#day-bar").innerHTML = DAY_NAMES.map((name, k) => {
    const kcal = sumNutrients((state.days[k] || []).flatMap(m => m.items)).kcal;
    const off = kcal && state.goal && Math.abs(kcal - state.goal) > state.goal * 0.05;
    return `<button class="day-button${k === state.dayIndex ? " on" : ""}" data-action="select-day" data-day="${k}">${name.slice(0, 3)}<small>${kcal ? round0(kcal) + (off ? " ⚠" : "") : "–"}</small></button>`;
  }).join("") + `<select data-field="copy-day"><option value="">Copia giorno in…</option>${dayOptions()}</select>`;
}

// Up/down buttons moving a block (a single food or a whole recipe) one step up or down
function moveButtonsHtml(mealIndex, blockIndex, blockCount) {
  const at = `data-action="move-item" data-meal="${mealIndex}" data-block="${blockIndex}"`;
  return `<button class="icon-btn" ${at} data-dir="-1" title="Sposta in alto"${blockIndex === 0 ? " disabled" : ""}>↑</button>` +
    `<button class="icon-btn" ${at} data-dir="1" title="Sposta in basso"${blockIndex === blockCount - 1 ? " disabled" : ""}>↓</button>`;
}

// Drag handle: grab it (⠿) and drop the block above or below another row of the same meal
function dragHandleHtml(mealIndex, blockIndex) {
  return `<span class="drag-handle" draggable="true" data-meal="${mealIndex}" data-block="${blockIndex}" title="Trascina per spostare">⠿</span>`;
}

function recipeHeaderRow(meal, mealIndex, block, blockIndex, blockCount) {
  const recipe = activeRecipes(meal).find(r => r.id === block.recipeId);
  if (!recipe) return "";
  const attrs = `data-meal="${mealIndex}" data-recipe="${recipe.id}"`;
  return `<tr data-meal="${mealIndex}" data-block="${blockIndex}"><td class="left" colspan="9" style="white-space:normal;background:var(--soft)"><b>🍳 ${escapeHtml(recipe.title)}</b> ` +
    `${dragHandleHtml(mealIndex, blockIndex)}${moveButtonsHtml(mealIndex, blockIndex, blockCount)}` +
    `<button class="icon-btn" data-action="edit-recipe" ${attrs} title="Modifica ricetta">✎</button>` +
    `<button class="icon-btn" data-action="save-recipe" ${attrs} title="Salva nel ricettario">💾</button>` +
    `<button class="icon-btn" data-action="remove-recipe" ${attrs} title="Elimina ricetta dal pasto">✕</button></td></tr>`;
}

// Alternatives line + substitution panel under an item row
function substitutionRows(mealIndex, itemIndex, item) {
  let html = "";
  const alternatives = item.alternatives || [], at = `data-meal="${mealIndex}" data-item="${itemIndex}"`;
  if (alternatives.length) {
    html += `<tr><td class="left muted" colspan="9" style="white-space:normal">Alternative: ${alternatives.map((a, k) =>
      `${escapeHtml(displayName(a))} ${equivalentGrams(item.food, item.grams, a, item.criterion)} g <button class="icon-btn" data-action="remove-alternative" ${at} data-alt="${k}">✕</button>`).join(" · ")}</td></tr>`;
  }
  const open = openSubstitution;
  if (open && open.mealIndex === mealIndex && open.itemIndex === itemIndex && foodIndex[item.food]) {
    const criterion = item.criterion || "auto";
    html += `<tr><td class="left" colspan="9" style="white-space:normal"><label>Equivalenza su <select data-field="criterion" ${at}>` +
      Object.keys(CRITERIA_LABELS).map(k => `<option value="${k}"${k === criterion ? " selected" : ""}>${CRITERIA_LABELS[k]}</option>`).join("") + "</select></label>" +
      `<input type="search" class="sub-search" data-meal="${mealIndex}" data-item="${itemIndex}" value="${escapeHtml(open.query || "")}" placeholder="Cerca un alimento in tutto il database…" style="display:block;width:100%;max-width:430px;margin:8px 0 4px">` +
      `<div class="sub-results">${substitutionResultsHtml(mealIndex, itemIndex, item)}</div></td></tr>`;
  }
  return html;
}

// Proposals by equivalence (empty search) or matches of the search across all foods
function substitutionResultsHtml(mealIndex, itemIndex, item) {
  const query = ((openSubstitution && openSubstitution.query) || "").trim();
  const matches = query ? searchCandidates(item, query) : substituteCandidates(item, state.meals[mealIndex].name);
  const at = `data-meal="${mealIndex}" data-item="${itemIndex}"`;
  if (!matches.length)
    return query ? `<div class="muted">Nessun alimento trovato per «${escapeHtml(query)}».</div>` : '<div class="muted">Nessun altro alimento in questa categoria.</div>';
  const shown = matches.slice(0, MAX_CANDIDATES);
  return shown.map(c => `<div class="row" style="margin:6px 0 0"><span style="min-width:250px">${escapeHtml(c.food.name)} <b>${c.grams} g</b> <span class="muted">(${c.kcalDiff > 0 ? "+" : ""}${round0(c.kcalDiff)} kcal)</span></span>` +
    `<button class="btn ghost" data-action="replace-item" ${at} data-food="${escapeHtml(c.food.name)}" data-grams="${c.grams}">Sostituisci</button>` +
    `<button class="btn ghost" data-action="add-alternative" ${at} data-food="${escapeHtml(c.food.name)}">+ Alternativa</button></div>`).join("") +
    (matches.length > shown.length ? `<div class="muted" style="margin:6px 0 0">Mostrati i primi ${MAX_CANDIDATES} di ${matches.length} risultati: raffina la ricerca.</div>` : "");
}

function mealHtml(meal, i) {
  const variant = meal.saltyVariant, blocks = itemBlocks(meal);
  // One group of rows per block: the recipe header followed by its ingredients, or a single food row
  const rows = blocks.map((block, k) => {
    let html = block.recipeId ? recipeHeaderRow(meal, i, block, k, blocks.length) : "";
    const move = block.recipeId ? "" : moveButtonsHtml(i, k, blocks.length);   // ingredients move together with the recipe
    block.items.forEach(j => {
      const item = meal.items[j], at = `data-meal="${i}" data-item="${j}"`;
      html += `<tr data-meal="${i}" data-block="${k}"><td class="left"><input type="search" class="food-filter" ${at} value="" placeholder="Cerca…" title="Filtra gli alimenti nel menu a tendina" aria-label="Filtra gli alimenti"><select data-field="food" ${at}>${foodOptions(item.food)}</select></td>` +
        `<td><input class="grams-input" type="number" min="0" data-field="grams" ${at} value="${item.grams}"> g</td>${nutrientCells(nutrientsFor(item.food, item.grams))}` +
        `<td>${block.recipeId ? "" : dragHandleHtml(i, k)}${move}<button class="icon-btn" data-action="toggle-substitution" ${at} title="Sostituzioni e alternative">⇄</button><button class="icon-btn" data-action="delete-item" ${at}>✕</button></td></tr>` +
        substitutionRows(i, j, item);
    });
    return html;
  }).join("");
  const variantControl = variant
    ? `<select data-field="variant" data-meal="${i}" title="Versione"><option value="0"${variant.on ? "" : " selected"}>Dolce</option><option value="1"${variant.on ? " selected" : ""}>Salata</option></select>` : "";
  const savedRecipes = allRecipes().length
    ? ` <select data-field="insert-recipe" data-meal="${i}" title="Inserisci una ricetta salvata"><option value="">+ Ricetta salvata…</option>${allRecipes().map((r, k) => `<option value="${k}">${escapeHtml(r.name)}</option>`).join("")}</select>` : "";
  const variantButton = variant
    ? ` <button class="btn ghost" data-action="remove-salty-variant" data-meal="${i}">Rimuovi variante</button>`
    : BREAKFAST_PATTERN.test(meal.name) ? ` <button class="btn ghost" data-action="add-salty-variant" data-meal="${i}">+ Variante salata</button>` : "";
  return `<div class="meal"><div class="meal-head"><input data-field="meal-name" data-meal="${i}" value="${escapeHtml(meal.name)}">${variantControl}` +
    `<select data-field="copy-meal" data-meal="${i}" title="Copia pasto in un altro giorno"><option value="">Copia in…</option>${dayOptions()}</select>` +
    `<button class="icon-btn" data-action="delete-meal" data-meal="${i}" title="Elimina pasto">✕</button></div>` +
    `<div class="table-wrap" style="border:0"><table><thead><tr><th class="left">Alimento</th><th>Quantità</th><th>kcal</th><th>Prot</th><th>Carb</th><th>Zuccheri</th><th>Grassi</th><th>Fibre</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` +
    `<div style="padding:6px 10px"><button class="btn ghost" data-action="add-item" data-meal="${i}">+ Alimento</button> <button class="btn ghost" data-action="new-recipe" data-meal="${i}">+ Ricetta</button>${savedRecipes}${variantButton} <span class="muted">${round0(sumNutrients(meal.items).kcal)} kcal</span></div></div>`;
}

function renderTotals() {
  const total = sumNutrients(state.meals.flatMap(m => m.items)), energy = macroKcal(total), diff = total.kcal - state.goal;
  const status = state.goal ? (Math.abs(diff) <= state.goal * 0.05 ? "✓ in linea" : diff > 0 ? "▲" : "▼") + " " + (diff > 0 ? "+" : "") + round0(diff) + " kcal vs obiettivo (" + round1(diff * 100 / state.goal) + "%)" : "";
  $("#totals-bar").innerHTML = `<div><b>${round0(total.kcal)}</b> kcal</div><span>${status}</span>` +
    `<span>Proteine ${round0(total.protein)} g (${round0(total.protein * 400 / energy)}%)</span><span>Carboidrati ${round0(total.carbs)} g (${round0(total.carbs * 400 / energy)}%)</span>` +
    `<span>di cui zuccheri ${round0(total.sugars)} g</span><span>Grassi ${round0(total.fat)} g (${round0(total.fat * 900 / energy)}%)</span><span>Fibre ${round0(total.fiber)} g</span><span>Media settimana: ${weeklyAverageKcal()} kcal</span>`;
}

function renderDiet() {
  $("#goal-input").value = state.goal;
  renderDayBar();
  $("#customer-name").value = state.customer;
  $("#diet-date").value = state.date;
  $("#customer-notes").value = state.notes;
  $("#meals").innerHTML = state.meals.map(mealHtml).join("");
  renderTotals();
}

// ---- Presets (from preset-diets.json) and templates (saved diets)
function selectedPlan() {
  const value = $("#preset-select").value;
  return value[0] === "t" ? { template: allTemplates()[+value.slice(1)] } : { preset: presetDiets[+value] };
}

function renderPresetSelect() {
  const current = $("#preset-select").value, templates = allTemplates();
  $("#preset-select").innerHTML = '<optgroup label="Diete preimpostate">' + presetDiets.map((p, i) => `<option value="${i}">${escapeHtml(p.name)}</option>`).join("") + "</optgroup>" +
    (templates.length ? '<optgroup label="I miei modelli">' + templates.map((t, i) => `<option value="t${i}">${escapeHtml(t.name)}${localTemplates.includes(t) && !isConnected() ? " *" : ""}</option>`).join("") + "</optgroup>" : "");
  if ([...$("#preset-select").options].some(o => o.value === current)) $("#preset-select").value = current;
  describeSelectedPlan();
}

function describeSelectedPlan() {
  const { template, preset } = selectedPlan();
  $("#preset-description").textContent = template
    ? (template.description || "Modello salvato: kcal e quantità fisse") + (localTemplates.includes(template) && !isConnected() ? " · * non ancora nel file: usa «Esporta modelli»" : "")
    : preset ? preset.description : "";
  $("#preset-kcal").disabled = !!template;
  $("#delete-template-btn").disabled = !(template && localTemplates.includes(template));
}

function applyTemplate(template, fullReplace) {
  state.days = clone(template.days);
  while (state.days.length < 7) state.days.push([]);
  state.goal = template.goal || state.goal;
  if (fullReplace) state.showNutrition = !!template.showNutrition;
  if (template.notes && (fullReplace || !state.notes)) state.notes = template.notes;
  if (fullReplace) {
    if (template.guidelines !== undefined) state.guidelines = template.guidelines;
    if (template.frequencies) state.frequencies = clone(template.frequencies);
    if (template.seasonal) state.seasonal = clone(template.seasonal);
  }
}

function loadPlanIntoWeek(fullReplace) {
  const { template, preset } = selectedPlan();
  if (template) applyTemplate(template, fullReplace);
  else {
    const kcal = +$("#preset-kcal").value;
    state.days = DAY_NAMES.map((_, k) => scaleDayPlan(dayPlanFor(preset, k), kcal));
    state.goal = kcal;
  }
}

async function startNewCustomerFromPlan() {
  if (isDirty && isConnected() && state.customer.trim()) await saveCustomerNow();
  if (isDirty && !confirm("Ci sono modifiche non salvate nel file del cliente. Iniziare un nuovo cliente?")) return;
  resetDiet();
  loadPlanIntoWeek(true);
  renderAll();
  $("#customer-name").focus();
}

function openTemplateModal() {
  $("#template-name").value = "";
  $("#template-description").value = "";
  $("#template-error").textContent = "";
  $("#template-modal").hidden = false;
  $("#template-name").focus();
}

function saveTemplateFromModal() {
  const name = $("#template-name").value.trim();
  if (!name) { $("#template-error").textContent = "Inserisci un nome."; return; }
  if (allTemplates().some(t => t.name === name)) { $("#template-error").textContent = "Esiste già un modello con questo nome."; return; }
  localTemplates.push({
    name, description: $("#template-description").value.trim(), goal: state.goal, showNutrition: state.showNutrition,
    ...($("#template-include-notes").checked && state.notes ? { notes: state.notes } : {}),
    guidelines: state.guidelines, frequencies: clone(state.frequencies), seasonal: clone(state.seasonal), days: clone(state.days),
  });
  $("#template-modal").hidden = true;
  renderAll();
  $("#preset-select").value = "t" + (allTemplates().length - 1);
  describeSelectedPlan();
}

// ---- Event handling
function copyDayTo(target) { if (target !== state.dayIndex) state.days[target] = clone(state.meals); }

function handleMealChange(e) {
  const d = e.target.dataset, field = d.field;
  if (!field) return;
  const i = +d.meal, j = +d.item, value = e.target.value, meal = state.meals[i];
  if (field === "meal-name") meal.name = value;
  else if (field === "food") meal.items[j].food = value;
  else if (field === "grams") meal.items[j].grams = Math.max(0, +value || 0);
  else if (field === "criterion") meal.items[j].criterion = value;
  else if (field === "copy-meal" && value !== "" && +value !== state.dayIndex) state.days[+value].push(clone(meal));
  else if (field === "copy-day" && value !== "") copyDayTo(+value);
  else if (field === "insert-recipe" && value !== "") insertLibraryRecipe(i, +value);
  else if (field === "variant" && meal.saltyVariant && meal.saltyVariant.on !== (value === "1")) toggleSaltyVariant(state.meals, i, value === "1");
  else return;
  renderAll();
}

function handleMealClick(e) {
  const button = e.target.closest("button[data-action]");
  if (!button) return;
  const d = button.dataset, i = +d.meal, j = +d.item, meal = state.meals[i];
  switch (d.action) {
    case "select-day": state.dayIndex = +d.day; openSubstitution = null; break;
    case "delete-meal": state.meals.splice(i, 1); break;
    case "delete-item": meal.items.splice(j, 1); break;
    case "move-item": moveBlockTo(meal, +d.block, +d.block + +d.dir, +d.dir > 0); openSubstitution = null; break;
    case "add-item": meal.items.push({ food: baseFoods[0].name, grams: 100 }); break;
    case "toggle-substitution": openSubstitution = openSubstitution && openSubstitution.mealIndex === i && openSubstitution.itemIndex === j ? null : { mealIndex: i, itemIndex: j, query: "" }; break;
    case "replace-item": meal.items[j].food = d.food; meal.items[j].grams = +d.grams; openSubstitution = null; break;
    case "add-alternative": { const item = meal.items[j]; item.alternatives = item.alternatives || []; if (!item.alternatives.includes(d.food)) item.alternatives.push(d.food); break; }
    case "remove-alternative": meal.items[j].alternatives.splice(+d.alt, 1); break;
    case "new-recipe": openRecipeModal(i, null); return;
    case "edit-recipe": openRecipeModal(i, d.recipe); return;
    case "save-recipe": saveMealRecipeToLibrary(i, d.recipe); break;
    case "remove-recipe": removeMealRecipe(i, d.recipe); break;
    case "add-salty-variant": createSaltyVariant(meal); break;
    case "remove-salty-variant": if (meal.saltyVariant.on) toggleSaltyVariant(state.meals, i, false); delete meal.saltyVariant; break;
    default: return;
  }
  renderAll();
  // Keep the search box focused while working through the results (toggle, add/remove alternative)
  if (["toggle-substitution", "add-alternative", "remove-alternative"].includes(d.action) && openSubstitution) {
    const input = $("#meals").querySelector("input.sub-search");
    if (input) input.focus();
  }
}

// Live search: the substitution panel results and the food pickers' filters redraw only their own
// part of the row, so the input keeps focus and the rest of the view is untouched
function handleSubSearchInput(e) {
  if (e.target.matches("input.food-filter")) {
    const d = e.target.dataset, select = e.target.nextElementSibling;
    if (select) select.innerHTML = foodOptions(state.meals[+d.meal].items[+d.item].food, e.target.value);
    return;
  }
  if (!e.target.matches("input.sub-search")) return;
  const d = e.target.dataset, i = +d.meal, j = +d.item;
  if (!openSubstitution || openSubstitution.mealIndex !== i || openSubstitution.itemIndex !== j) return;
  openSubstitution.query = e.target.value;
  const results = e.target.nextElementSibling;
  if (results) results.innerHTML = substitutionResultsHtml(i, j, state.meals[i].items[j]);
}

// ---- Drag & drop: grab a block's handle (⠿) and drop it above or below another row of the same meal
let dragState = null;   // {meal, block} of the block being dragged, set on dragstart

function clearDropIndicators() {
  $$("#meals tr.drop-before,#meals tr.drop-after").forEach(tr => tr.classList.remove("drop-before", "drop-after"));
}

function handleBlockDragStart(e) {
  const handle = e.target.closest(".drag-handle");
  if (!handle) return;
  dragState = { meal: +handle.dataset.meal, block: +handle.dataset.block };
  e.dataTransfer.setData("text/plain", "block");
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setDragImage(handle.closest("tr"), 20, 20);
  $$("#meals tr[data-meal='" + dragState.meal + "'][data-block='" + dragState.block + "']").forEach(tr => tr.classList.add("dragging"));
}

// The row being hovered, but only within the meal the dragged block belongs to (cross-meal drops are refused)
function dropTargetRow(e) {
  const row = e.target.closest("#meals tr[data-block]");
  return row && dragState && +row.dataset.meal === dragState.meal ? row : null;
}

function handleBlockDragOver(e) {
  if (!dragState) return;
  clearDropIndicators();
  const row = dropTargetRow(e);
  if (!row) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  const box = row.getBoundingClientRect();
  row.classList.add(e.clientY < box.top + box.height / 2 ? "drop-before" : "drop-after");
}

function handleBlockDrop(e) {
  if (!dragState) return;
  e.preventDefault();
  const row = dropTargetRow(e);
  if (row) {
    const box = row.getBoundingClientRect();
    moveBlockTo(state.meals[dragState.meal], dragState.block, +row.dataset.block, e.clientY >= box.top + box.height / 2);
  }
  dragState = null; openSubstitution = null;
  renderAll();
}

function handleBlockDragEnd() {
  dragState = null;
  clearDropIndicators();
  $$("#meals tr.dragging").forEach(tr => tr.classList.remove("dragging"));
}

function initDietView() {
  $("#meals").onchange = handleMealChange;
  $("#meals").onclick = handleMealClick;
  $("#meals").oninput = handleSubSearchInput;
  $("#meals").ondragstart = handleBlockDragStart;
  $("#meals").ondragover = handleBlockDragOver;
  $("#meals").ondrop = handleBlockDrop;
  $("#meals").ondragend = handleBlockDragEnd;
  $("#meals").ondragleave = e => { if (!$("#meals").contains(e.relatedTarget)) clearDropIndicators(); };
  $("#day-bar").onchange = handleMealChange;
  $("#day-bar").onclick = handleMealClick;
  $("#goal-input").onchange = e => { state.goal = +e.target.value || 0; renderAll(); };
  $("#add-meal-btn").onclick = () => { state.meals.push({ name: "Nuovo pasto", items: [] }); renderAll(); };
  $("#clear-day-btn").onclick = () => { state.meals = []; renderAll(); };
  $("#customer-name").onchange = e => { state.customer = e.target.value; renderAll(); };
  $("#diet-date").onchange = e => { state.date = e.target.value; renderAll(); };
  $("#customer-notes").onchange = e => { state.notes = e.target.value; renderAll(); };

  $("#preset-kcal").innerHTML = KCAL_OPTIONS.map(k => `<option>${k}</option>`).join("");
  $("#preset-select").onchange = describeSelectedPlan;
  $("#load-day-btn").onclick = () => {
    const { template, preset } = selectedPlan();
    if (template) { state.meals = clone(template.days[state.dayIndex] || []); state.goal = template.goal || state.goal; }
    else { const kcal = +$("#preset-kcal").value; state.meals = scaleDayPlan(dayPlanFor(preset, state.dayIndex), kcal); state.goal = kcal; }
    renderAll();
  };
  $("#load-week-btn").onclick = () => { loadPlanIntoWeek(false); renderAll(); };
  $("#new-customer-from-diet-btn").onclick = startNewCustomerFromPlan;

  $("#save-template-btn").onclick = openTemplateModal;
  $("#template-cancel-btn").onclick = () => ($("#template-modal").hidden = true);
  $("#template-modal").onclick = e => { if (e.target.id === "template-modal") e.target.hidden = true; };
  $("#template-save-btn").onclick = saveTemplateFromModal;
  $("#delete-template-btn").onclick = () => {
    const { template } = selectedPlan();
    if (template && localTemplates.includes(template)) { localTemplates = localTemplates.filter(t => t !== template); renderAll(); }
  };
  $("#export-templates-btn").onclick = () => downloadFile(DATA_FILES.templates, JSON.stringify({ templates: allTemplates() }, null, 1) + "\n", "application/json");
  $("#import-templates-input").onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()), list = Array.isArray(parsed) ? parsed : parsed.templates || [parsed];
      list.forEach(t => {
        if (!t.name || !Array.isArray(t.days)) throw new Error("invalid");
        localTemplates = localTemplates.filter(x => x.name !== t.name);
        if (!fileTemplates.some(x => x.name === t.name)) localTemplates.push(t);
      });
      renderAll();
    } catch (err) { alert("File non valido: serve un file di modelli esportato con «Esporta modelli»."); }
    e.target.value = "";
  };
}
