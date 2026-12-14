// "Scheda cliente": printable A4-landscape sheets (plan, alternatives, recipes, guidelines).

const mealIcon = name => {
  const rule = MEAL_ICON_RULES.find(([pattern]) => pattern.test(name));
  return rule ? `<span class="meal-icon"><svg viewBox="0 0 24 24">${MEAL_ICON_PATHS[rule[1]]}</svg></span>` : "";
};

function sheetHeader(title, rightText) {
  return `<div class="sheet-header"><div><h2>${title}</h2><div>${escapeHtml(state.customer || "Cliente")}</div></div>` +
    `<div style="text-align:right">${formatDate(state.date)}${rightText ? "<br>" + rightText : ""}</div></div>`;
}

function renderPlanSheet() {
  const normalize = n => n.trim().toLowerCase(), columns = [];
  state.days.forEach(day => day.forEach(m => { if (m.items.length && !columns.some(c => normalize(c) === normalize(m.name))) columns.push(m.name); }));
  const summary = t => `${round0(t.kcal)} kcal<br>P ${round0(t.protein)} · C ${round0(t.carbs)} · G ${round0(t.fat)} g`;
  const cell = (day, column) => day.filter(m => normalize(m.name) === normalize(column)).map(meal => {
    const recipes = activeRecipes(meal);
    // Same order as the Diet tab: blocks in the order they were added, recipes as single units
    return (meal.saltyVariant && meal.saltyVariant.on ? "<i>colazione salata</i>" : "") +
      itemBlocks(meal).map(block => block.recipeId
        ? `<div><b>${escapeHtml((recipes.find(r => r.id === block.recipeId) || { title: "" }).title)}</b><i>ricetta: vedi pagine ricette</i></div>`
        : block.items.map(j => { const i = meal.items[j]; return `<div>${escapeHtml(displayName(i.food))} <b>${i.grams} g</b></div>`; }).join("")).join("");
  }).join("");

  $("#show-nutrition").checked = state.showNutrition;
  $("#plan-sheet").innerHTML = sheetHeader("Piano alimentare", weeklyAverageKcal() + " kcal/giorno") + (columns.length
    ? `<div class="fit-area"><table class="plan-table"><thead><tr><th></th>${columns.map(c => `<th>${mealIcon(c)}${escapeHtml(c)}</th>`).join("")}</tr></thead><tbody>` +
      state.days.map((day, k) => `<tr><td><span class="day-name">${DAY_NAMES[k]}</span>${state.showNutrition ? `<div style="font-size:.8em;margin-top:.3em">${summary(sumNutrients(day.flatMap(m => m.items)))}</div>` : ""}</td>` +
        columns.map(c => `<td>${cell(day, c)}</td>`).join("") + "</tr>").join("") + "</tbody></table></div>"
    : '<p class="muted">Aggiungi dei pasti nella scheda Dieta.</p>') +
    (state.notes ? `<div style="font-size:11px;margin-top:6px;white-space:pre-wrap"><b>Note:</b> ${escapeHtml(state.notes)}</div>` : "");
}

// Alternatives of single foods (recipe ingredients are shown inside the recipe sheets instead)
function renderAlternativesSheet() {
  const rows = [], seen = new Set();
  state.days.forEach(day => day.forEach(meal => meal.items.forEach(item => {
    if (!(item.alternatives || []).length || activeRecipes(meal).some(r => r.id === item.recipeId)) return;
    const key = [meal.name, item.food, item.grams, item.alternatives.join()].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(`<tr><td>${escapeHtml(meal.name)}</td><td>${escapeHtml(displayName(item.food))} <b>${item.grams} g</b></td>` +
      `<td>${item.alternatives.map(a => `<div>${escapeHtml(displayName(a))} <b>${equivalentGrams(item.food, item.grams, a, item.criterion)} g</b></div>`).join("")}</td></tr>`);
  })));
  const sheet = $("#alternatives-sheet");
  sheet.style.display = rows.length ? "" : "none";
  sheet.innerHTML = rows.length
    ? sheetHeader("Alternative e sostituzioni", "Quantità equivalenti") +
      `<div class="fit-area"><table class="plan-table alt-table"><thead><tr><th>Pasto</th><th>Alimento previsto</th><th>Puoi sostituirlo con</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`
    : "";
}

// Two recipes per page: ingredients, alternatives (right under the ingredients) and steps
function renderRecipeSheets() {
  const list = [], seen = new Set();
  state.days.forEach(day => day.forEach(meal => activeRecipes(meal).forEach(recipe => {
    const items = meal.items.filter(t => t.recipeId === recipe.id);
    const key = [recipe.title, recipe.steps, items.map(t => t.food + ":" + t.grams + ":" + (t.alternatives || []).join("/")).join()].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ mealName: meal.name, recipe, items });
  })));
  const card = ({ mealName, recipe, items }) => {
    const steps = parseSteps(recipe.steps), withAlternatives = items.filter(t => (t.alternatives || []).length);
    return `<div class="recipe-card"><h3>${escapeHtml(recipe.title)}</h3><div style="color:#5e6e6a;font-size:.85em">${escapeHtml(mealName)} · quantità per una porzione</div>` +
      `<b>Ingredienti</b><ul>${items.map(t => `<li>${escapeHtml(displayName(t.food))} <b>${t.grams} g</b></li>`).join("")}</ul>` +
      (withAlternatives.length ? `<b>Alternative</b><ul>${withAlternatives.map(t => `<li>${escapeHtml(displayName(t.food))}: ${t.alternatives.map(a =>
        `${escapeHtml(displayName(a))} <b>${equivalentGrams(t.food, t.grams, a, t.criterion)} g</b>`).join(" · ")}</li>`).join("")}</ul>` : "") +
      (steps.length ? `<b>Preparazione</b><ol>${steps.map(s => `<li>${escapeHtml(s)}</li>`).join("")}</ol>` : "") + "</div>";
  };
  let html = "";
  for (let p = 0; p < list.length; p += 2) {
    html += `<div class="sheet">${sheetHeader("Ricette")}<div class="fit-area"><div class="recipe-grid">${list.slice(p, p + 2).map(card).join("")}</div></div></div>`;
  }
  $("#recipe-sheets").innerHTML = html;
}

function renderGuidelineSheets() {
  const table = (rows, headers, firstColumnWidth) =>
    `<div class="fit-area"><table class="plan-table alt-table"><thead><tr>${headers.map((h, i) => `<th${i ? "" : ` style="width:${firstColumnWidth}"`}>${h}</th>`).join("")}</tr></thead><tbody>` +
    rows.map(r => `<tr>${r.map((c, i) => `<td>${i ? escapeHtml(c).replace(/\n/g, "<br>") : `<span class="day-name">${escapeHtml(c)}</span>`}</td>`).join("")}</tr>`).join("") + "</tbody></table></div>";
  const filled = rows => (rows || []).filter(r => r.some(c => c.trim()));
  const frequencies = filled(state.frequencies), seasonal = filled(state.seasonal);
  let html = "";
  if ((state.guidelines || "").trim()) {
    html += `<div class="sheet">${sheetHeader("Indicazioni nutrizionali")}<div class="fit-area"><div class="guidelines-text${state.guidelines.length > 900 ? " two-columns" : ""}">${escapeHtml(state.guidelines)}</div></div></div>`;
  }
  if (frequencies.length) html += `<div class="sheet">${sheetHeader("Frequenze settimanali")}${table(frequencies, ["Alimento", "Quante volte a settimana", "Porzione indicativa"], "17em")}</div>`;
  if (seasonal.length) html += `<div class="sheet">${sheetHeader("Frutta e verdura di stagione")}${table(seasonal, ["Stagione", "Frutta", "Verdura"], "12em")}</div>`;
  $("#guideline-sheets").innerHTML = html;
}

// Shrinks the font of each sheet until its content fits the A4 page
function fitSheets() {
  $$(".sheet").forEach(sheet => {
    const area = sheet.querySelector(".fit-area"), content = area && area.firstElementChild;
    if (!content) return;
    let size = content.classList.contains("guidelines-text") ? 20 : 14;
    content.style.fontSize = size + "px";
    while (size > 3 && content.scrollHeight > area.clientHeight + 1) { size -= 0.5; content.style.fontSize = size + "px"; }
  });
}

function renderSheets() {
  renderPlanSheet();
  renderAlternativesSheet();
  renderRecipeSheets();
  renderGuidelineSheets();
  fitSheets();
}

function initSheets() {
  $("#show-nutrition").onchange = e => { state.showNutrition = e.target.checked; renderAll(); };
  const originalTitle = document.title;
  $("#export-pdf-btn").onclick = () => {
    document.title = "Dieta - " + (state.customer || "cliente") + " - " + (state.date || "");
    window.print();
  };
  $("#copy-text-btn").onclick = () => {
    try { navigator.clipboard.writeText(["#plan-sheet", "#alternatives-sheet", "#recipe-sheets", "#guideline-sheets"].map(s => $(s).innerText).join("\n\n")); } catch (e) { /* clipboard unavailable */ }
  };
  addEventListener("beforeprint", () => { $$(".sheet").forEach(s => s.classList.add("print-layout")); fitSheets(); });
  addEventListener("afterprint", () => { document.title = originalTitle; $$(".sheet").forEach(s => s.classList.remove("print-layout")); fitSheets(); });
}
