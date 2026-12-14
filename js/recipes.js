// Recipe library tab, recipe dialog, and recipes inside meals.

function saveRecipeToLibrary(recipe, oldName) {
  localRecipes = localRecipes.filter(r => r.name !== recipe.name && r.name !== oldName);
  const inFile = fileRecipes.find(r => r.name === recipe.name);
  if (!inFile || JSON.stringify(inFile) !== JSON.stringify(recipe)) localRecipes.push(recipe);
}

// Inserts a library recipe into a meal: its ingredients become meal items sharing one recipeId
function insertLibraryRecipe(mealIndex, libraryIndex) {
  const meal = state.meals[mealIndex], recipe = allRecipes()[libraryIndex];
  if (!recipe) return;
  const id = makeId();
  meal.recipes = meal.recipes || [];
  meal.recipes.push({ id, title: recipe.name, steps: recipe.steps || "" });
  recipe.ingredients.forEach(i => meal.items.push({
    food: i.food, grams: i.grams, recipeId: id,
    ...(i.alternatives ? { alternatives: [...i.alternatives] } : {}),
    ...(i.criterion ? { criterion: i.criterion } : {}),
  }));
}

function removeMealRecipe(mealIndex, recipeId) {
  const meal = state.meals[mealIndex];
  meal.items = meal.items.filter(t => t.recipeId !== recipeId);
  meal.recipes = (meal.recipes || []).filter(r => r.id !== recipeId);
}

function saveMealRecipeToLibrary(mealIndex, recipeId) {
  const meal = state.meals[mealIndex], recipe = (meal.recipes || []).find(r => r.id === recipeId);
  if (!recipe) return;
  const entry = { name: recipe.title, steps: recipe.steps || "", ingredients: itemsToIngredients(meal.items.filter(t => t.recipeId === recipeId)) };
  const existing = allRecipes().find(r => r.name === recipe.title);
  if (!existing || confirm("Nel ricettario esiste già «" + recipe.title + "»: sostituirla?")) saveRecipeToLibrary(entry, recipe.title);
}

// ---- Recipe dialog: used both from a meal (mealIndex set) and from the library tab
function openRecipeModal(mealIndex, recipeId, libraryName) {
  let ingredients, name = "", steps = "", oldName = null;
  if (mealIndex === null) {
    const recipe = allRecipes().find(r => r.name === libraryName);
    if (recipe) { ingredients = clone(recipe.ingredients); name = recipe.name; steps = recipe.steps || ""; oldName = recipe.name; }
    else ingredients = [{ food: baseFoods[0].name, grams: 100 }];
  } else {
    const meal = state.meals[mealIndex], recipe = recipeId ? (meal.recipes || []).find(r => r.id === recipeId) : null;
    ingredients = recipe ? itemsToIngredients(meal.items.filter(t => t.recipeId === recipeId)) : [{ food: baseFoods[0].name, grams: 100 }];
    if (recipe) { name = recipe.title; steps = recipe.steps || ""; }
  }
  recipeDraft = { mealIndex, recipeId, oldName, openIndex: -1, searchQuery: "", ingredients, mealName: mealIndex === null ? "Pranzo" : state.meals[mealIndex].name };
  $("#recipe-modal-title").textContent = oldName || recipeId ? "Modifica ricetta" : "Nuova ricetta";
  $("#recipe-name").value = name;
  $("#recipe-name").readOnly = !!oldName && fileRecipes.some(r => r.name === oldName);
  $("#recipe-steps").value = steps;
  $("#recipe-error").textContent = "";
  $("#save-to-library").checked = mealIndex !== null && !recipeId;
  $("#save-to-library-wrap").style.display = mealIndex === null ? "none" : "";
  renderRecipeIngredients();
  $("#recipe-modal").hidden = false;
  $("#recipe-name").focus();
}

function renderRecipeIngredients() {
  $("#recipe-ingredients").innerHTML = recipeDraft.ingredients.map((ing, j) => {
    const alternatives = ing.alternatives || [];
    return `<div class="row" style="margin:0 0 6px;flex-wrap:nowrap"><input type="search" class="food-filter" data-index="${j}" value="" placeholder="Cerca…" title="Filtra gli alimenti nel menu a tendina" aria-label="Filtra gli alimenti"><select data-field="food" data-index="${j}" style="flex:1;min-width:0">${foodOptions(ing.food)}</select>` +
      `<input type="number" min="0" data-field="grams" data-index="${j}" value="${ing.grams}" style="width:80px"> g` +
      `<button class="icon-btn" data-action="toggle-alternatives" data-index="${j}" title="Alternative">⇄</button><button class="icon-btn" data-action="remove-ingredient" data-index="${j}">✕</button></div>` +
      (alternatives.length ? `<div class="muted" style="margin:-2px 0 6px 4px;font-size:13px">Alternative: ${alternatives.map((a, k) =>
        `${escapeHtml(displayName(a))} ${equivalentGrams(ing.food, ing.grams, a, ing.criterion)} g <button class="icon-btn" data-action="remove-alternative" data-index="${j}" data-alt="${k}">✕</button>`).join(" · ")}</div>` : "") +
      (recipeDraft.openIndex === j ? `<div style="margin:0 0 8px 4px">` +
        `<input type="search" class="sub-search" data-index="${j}" value="${escapeHtml(recipeDraft.searchQuery || "")}" placeholder="Cerca un alimento in tutto il database…" style="width:100%;max-width:380px;margin:0 0 4px">` +
        `<div data-search-results>${recipeSubstitutionHtml(j)}</div></div>` : "");
  }).join("");
}

// Proposals by equivalence (empty search) or matches of the search across all foods, in the recipe dialog
function recipeSubstitutionHtml(j) {
  const ing = recipeDraft.ingredients[j], item = { food: ing.food, grams: ing.grams, criterion: ing.criterion };
  const query = (recipeDraft.searchQuery || "").trim();
  const matches = query ? searchCandidates(item, query) : substituteCandidates(item, recipeDraft.mealName);
  if (!matches.length)
    return query ? `<div class="muted">Nessun alimento trovato per «${escapeHtml(query)}».</div>` : '<div class="muted">Nessuna alternativa nella stessa categoria.</div>';
  const shown = matches.slice(0, MAX_CANDIDATES);
  return shown.map(c => `<div class="row" style="margin:3px 0"><span style="min-width:230px">${escapeHtml(c.food.name)} <b>${c.grams} g</b> <span class="muted">(${c.kcalDiff > 0 ? "+" : ""}${round0(c.kcalDiff)} kcal)</span></span>` +
    `<button class="btn ghost" data-action="add-alternative" data-index="${j}" data-food="${escapeHtml(c.food.name)}">+ Alternativa</button></div>`).join("") +
    (matches.length > shown.length ? `<div class="muted" style="margin:3px 0 0">Mostrati i primi ${MAX_CANDIDATES} di ${matches.length} risultati: raffina la ricerca.</div>` : "");
}

function saveRecipeFromModal() {
  const name = $("#recipe-name").value.trim(), steps = $("#recipe-steps").value;
  if (!name || !recipeDraft.ingredients.length) { $("#recipe-error").textContent = "Inserisci il nome e almeno un ingrediente."; return; }
  const entry = { name, steps, ingredients: clone(recipeDraft.ingredients).map(i => { if (!(i.alternatives || []).length) delete i.alternatives; return i; }) };

  if (recipeDraft.mealIndex === null) {
    if (name !== recipeDraft.oldName && allRecipes().some(r => r.name === name)) { $("#recipe-error").textContent = "Esiste già una ricetta con questo nome."; return; }
    saveRecipeToLibrary(entry, recipeDraft.oldName);
    $("#recipe-modal").hidden = true;
    renderAll();
    return;
  }
  const meal = state.meals[recipeDraft.mealIndex], id = recipeDraft.recipeId || makeId();
  meal.recipes = meal.recipes || [];
  let insertAt = meal.items.length;   // a new recipe goes at the end; editing keeps it in its position
  if (recipeDraft.recipeId) {
    const at = meal.items.findIndex(t => t.recipeId === id);
    if (at >= 0) insertAt = at;
    meal.items = meal.items.filter(t => t.recipeId !== id);
    const existing = meal.recipes.find(r => r.id === id);
    existing.title = name; existing.steps = steps;
  } else meal.recipes.push({ id, title: name, steps });
  meal.items.splice(insertAt, 0, ...entry.ingredients.map(i => ({ ...i, recipeId: id })));
  if ($("#save-to-library").checked) {
    const existing = allRecipes().find(r => r.name === name);
    if (!existing || JSON.stringify(existing) === JSON.stringify(entry) || confirm("Nel ricettario esiste già «" + name + "»: sostituirla con questa?")) saveRecipeToLibrary(entry, name);
  }
  $("#recipe-modal").hidden = true;
  renderAll();
}

// ---- Library tab
function renderRecipeLibrary() {
  const query = ($("#recipe-search").value || "").toLowerCase(), all = allRecipes();
  const list = all.filter(r => r.name.toLowerCase().includes(query));
  document.querySelector('nav button[data-tab="recipes"]').textContent = "Ricette" + (all.length ? " (" + all.length + ")" : "");
  if (!list.length) {
    $("#recipe-list").innerHTML = `<p class="muted">${all.length ? "Nessuna ricetta trovata." : "Nessuna ricetta salvata. Creane una con «+ Nuova ricetta» oppure dalla scheda Dieta («+ Ricetta», poi 💾 per salvarla nel ricettario)."}</p>`;
    return;
  }
  $("#recipe-list").innerHTML = `<div class="library-grid">${list.map(r => {
    const isLocal = localRecipes.some(l => l.name === r.name), total = sumNutrients(r.ingredients), steps = parseSteps(r.steps);
    const withAlternatives = r.ingredients.filter(i => (i.alternatives || []).length);
    return `<div class="library-card"><div class="library-card-head"><b>${escapeHtml(r.name)}${isLocal && !isConnected() ? " *" : ""}</b>` +
      `<span class="muted">${round0(total.kcal)} kcal · P ${round0(total.protein)} · C ${round0(total.carbs)} · G ${round0(total.fat)} g</span></div>` +
      `<div class="muted" style="font-size:13px">Ingredienti (quantità per una porzione)</div><ul>${r.ingredients.map(i => `<li>${escapeHtml(displayName(i.food))} <b>${i.grams} g</b></li>`).join("")}</ul>` +
      (withAlternatives.length ? `<div class="muted" style="font-size:13px">Alternative</div><ul>${withAlternatives.map(i =>
        `<li>${escapeHtml(displayName(i.food))}: ${i.alternatives.map(a => `${escapeHtml(displayName(a))} <b>${equivalentGrams(i.food, i.grams, a, i.criterion)} g</b>`).join(" · ")}</li>`).join("")}</ul>` : "") +
      (steps.length ? `<div class="muted" style="font-size:13px">Preparazione</div><ol>${steps.map(s => `<li>${escapeHtml(s)}</li>`).join("")}</ol>` : "") +
      `<div class="row" style="margin:8px 0 0"><button class="btn ghost" data-action="edit-library-recipe" data-recipe="${escapeHtml(r.name)}">Modifica</button>` +
      `<button class="btn ghost" data-action="duplicate-library-recipe" data-recipe="${escapeHtml(r.name)}">Duplica</button>` +
      `<button class="btn ghost" data-action="delete-library-recipe" data-recipe="${escapeHtml(r.name)}"${isLocal ? "" : ' disabled title="Ricetta presente in data/recipes.json: rimuovila dal file"'}>Elimina</button></div></div>`;
  }).join("")}</div>`;
}

function duplicateLibraryRecipe(name) {
  const recipe = allRecipes().find(r => r.name === name);
  if (!recipe) return;
  let copyName = recipe.name + " (copia)", n = 2;
  while (allRecipes().some(r => r.name === copyName)) copyName = recipe.name + " (copia " + n++ + ")";
  localRecipes.push({ ...clone(recipe), name: copyName });
}

function initRecipes() {
  $("#recipe-ingredients").onchange = e => {
    if (e.target.matches("input.food-filter")) return;   // filtering must not re-render the rows
    const { field, index } = e.target.dataset, j = +index;
    if (field === "food") { recipeDraft.ingredients[j].food = e.target.value; recipeDraft.ingredients[j].alternatives = []; }
    if (field === "grams") recipeDraft.ingredients[j].grams = Math.max(0, +e.target.value || 0);
    renderRecipeIngredients();
  };
  $("#recipe-ingredients").oninput = e => {
    if (e.target.matches("input.food-filter")) {
      const select = e.target.nextElementSibling;
      if (select) select.innerHTML = foodOptions(recipeDraft.ingredients[+e.target.dataset.index].food, e.target.value);
      return;
    }
    if (!e.target.matches("input.sub-search")) return;
    recipeDraft.searchQuery = e.target.value;
    const results = e.target.nextElementSibling;
    if (results) results.innerHTML = recipeSubstitutionHtml(+e.target.dataset.index);
  };
  $("#recipe-ingredients").onclick = e => {
    const button = e.target.closest("button[data-action]");
    if (!button) return;
    const { action, index, alt, food } = button.dataset, j = +index, ing = recipeDraft.ingredients[j];
    if (action === "remove-ingredient") { recipeDraft.ingredients.splice(j, 1); recipeDraft.openIndex = -1; }
    else if (action === "toggle-alternatives") { recipeDraft.openIndex = recipeDraft.openIndex === j ? -1 : j; recipeDraft.searchQuery = ""; }
    else if (action === "add-alternative") { ing.alternatives = ing.alternatives || []; if (!ing.alternatives.includes(food)) ing.alternatives.push(food); }
    else if (action === "remove-alternative") ing.alternatives.splice(+alt, 1);
    renderRecipeIngredients();
    // Keep the search box focused while working through the results (toggle, add/remove alternative)
    if (["toggle-alternatives", "add-alternative", "remove-alternative"].includes(action) && recipeDraft.openIndex !== -1) {
      const input = $("#recipe-ingredients").querySelector("input.sub-search");
      if (input) input.focus();
    }
  };
  $("#add-ingredient-btn").onclick = () => { recipeDraft.ingredients.push({ food: baseFoods[0].name, grams: 100 }); renderRecipeIngredients(); };
  $("#recipe-cancel-btn").onclick = () => ($("#recipe-modal").hidden = true);
  $("#recipe-modal").onclick = e => { if (e.target.id === "recipe-modal") e.target.hidden = true; };
  $("#recipe-save-btn").onclick = saveRecipeFromModal;

  $("#recipe-search").oninput = renderRecipeLibrary;
  $("#new-recipe-btn").onclick = () => openRecipeModal(null, null, "");
  $("#recipe-list").onclick = e => {
    const button = e.target.closest("button[data-action]");
    if (!button) return;
    const name = button.dataset.recipe;
    if (button.dataset.action === "edit-library-recipe") openRecipeModal(null, null, name);
    else if (button.dataset.action === "duplicate-library-recipe") { duplicateLibraryRecipe(name); renderAll(); }
    else if (button.dataset.action === "delete-library-recipe" && confirm("Eliminare la ricetta «" + name + "» dal ricettario?")) { localRecipes = localRecipes.filter(r => r.name !== name); renderAll(); }
  };
  $("#export-recipes-btn").onclick = () => downloadFile(DATA_FILES.recipes, JSON.stringify({ recipes: allRecipes() }, null, 1) + "\n", "application/json");
  $("#import-recipes-input").onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()), list = Array.isArray(parsed) ? parsed : parsed.recipes || [parsed];
      list.forEach(r => { if (!r.name || !Array.isArray(r.ingredients)) throw new Error("invalid"); saveRecipeToLibrary(r, r.name); });
      renderAll();
    } catch (err) { alert("File non valido: serve un file di ricette esportato con «Esporta ricette»."); }
    e.target.value = "";
  };
}
