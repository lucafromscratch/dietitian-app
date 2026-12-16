// Food database model, nutrient maths, substitutions and day adaptation.

const NO_NUTRIENTS = () => Object.fromEntries(NUTRIENTS.map(k => [k, 0]));
// Categories on screen: the ones saved in data/categories.json plus the ones used by the foods,
// so a new category is available as soon as a food uses it (rememberCategory in foods-view.js)
const categories = () => [...new Set(savedCategories.concat(foods.map(f => f.category)))];
// Categories with at least one food: the averages, the category filter and the diet picker use them
const usedCategories = () => categories().filter(c => foods.some(f => f.category === c));
// Subcategories of a category: the ones saved in data/categories.json plus the ones used by the foods
const subcategoriesOf = category => [...new Set((savedSubcategories[category] || [])
  .concat(foods.filter(f => f.category === category && f.subcategory).map(f => f.subcategory)))].sort((a, b) => a.localeCompare(b, "it"));
// Only the subcategories a food actually uses (the averages and the filter show those)
const usedSubcategoriesOf = category => subcategoriesOf(category).filter(sub => foods.some(f => f.category === category && f.subcategory === sub));
// Every subcategory known so far, suggested in the dialog when no category is selected yet
const allSubcategories = () => [...new Set(Object.values(savedSubcategories).flat()
  .concat(foods.map(f => f.subcategory).filter(Boolean)))].sort((a, b) => a.localeCompare(b, "it"));
const displayName = id => (foodIndex[id] ? foodIndex[id].name : id);

// Merges base foods, overrides and custom foods, and adds the average of each category (and subcategory)
function rebuildFoodIndex() {
  foods = baseFoods.map(f => (foodOverrides[f.name] ? { ...f, ...foodOverrides[f.name] } : f)).concat(customFoods);
  foodIndex = {};
  foods.forEach(f => (foodIndex[f.name] = f));
  usedCategories().forEach(category => {
    const list = foods.filter(f => f.category === category);
    const average = key => list.reduce((s, f) => s + f[key], 0) / list.length;
    const entry = { name: capitalize(category) + " (a scelta)", category, isAverage: true, count: list.length };
    NUTRIENTS.forEach(k => (entry[k] = average(k)));
    foodIndex["★" + category] = entry;
    // Average of each subcategory ("★<category>|<subcategory>"), shown in the Alimenti and Medie tabs
    usedSubcategoriesOf(category).forEach(sub => {
      const subList = list.filter(f => f.subcategory === sub);
      const subEntry = { name: capitalize(category) + " › " + capitalize(sub) + " (a scelta)", category, subcategory: sub, isAverage: true, count: subList.length };
      NUTRIENTS.forEach(k => (subEntry[k] = subList.reduce((s, f) => s + f[k], 0) / subList.length));
      foodIndex["★" + category + "|" + sub] = subEntry;
    });
  });
}

// ---- JSON <-> food object (the file format uses English keys, values stay Italian)
function rowToFood(row) {
  const { name, category, subcategory, kcal, protein, carbs, sugars, fat, fiber, ...extra } = row;
  return { name, category, ...(subcategory ? { subcategory } : {}), kcal, protein, carbs, sugars: sugars || 0, fat, fiber: fiber || 0, extra };
}
// "subcategory" is optional (any category can have one; see data/categories.json) and must survive
// the round trip: storage.js rewrites foods.jsonl from foodToRow on every save
const foodToRow = f => JSON.stringify({
  name: f.name, category: f.category, ...(f.subcategory ? { subcategory: f.subcategory } : {}),
  kcal: f.kcal, protein: f.protein, carbs: f.carbs,
  sugars: f.sugars, fat: f.fat, fiber: f.fiber, ...(f.extra || {}),
});
// An empty or a missing subcategory are the same value
const sameNutrition = (a, b) => ["category", ...NUTRIENTS].every(k => a[k] === b[k]) && (a.subcategory || "") === (b.subcategory || "");

// ---- foods.jsonl validation: a row whose values are not numbers would poison the averages, the
// meal totals and the saved customer files with NaN, so bad rows are skipped and reported instead
const FOOD_NUMBER_FIELDS = ["kcal", "protein", "carbs", "sugars", "fat", "fiber"];
// Accepts numbers, numeric strings and comma decimals ("73,5" -> 73.5); anything else is NaN
const foodNumber = v => {
  if (v === undefined || v === null || v === "") return NaN;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
// Parses a foods.jsonl text line by line and returns { foods, skipped }: every invalid row is
// reported with its 1-based line number and the reason it could not be used
function parseFoodsFile(text) {
  const foods = [], skipped = [];
  text.split("\n").forEach((raw, k) => {
    const line = raw.trim();
    if (!line) return;
    const fail = reason => skipped.push({ line: k + 1, reason });
    let row;
    try { row = JSON.parse(line); } catch (e) { return fail("JSON non valido"); }
    if (!row || typeof row !== "object" || Array.isArray(row)) return fail("JSON non valido");
    if (!String(row.name || "").trim() || !String(row.category || "").trim()) return fail("name o category mancanti");
    const values = {};
    for (const key of FOOD_NUMBER_FIELDS) {
      const n = foodNumber(row[key]);
      if (!Number.isNaN(n)) { values[key] = n; continue; }
      // sugars and fiber are optional: missing or empty means 0, a present but broken value is an error
      if ((key === "sugars" || key === "fiber") && (row[key] === undefined || row[key] === null || row[key] === "")) values[key] = 0;
      else return fail(key + " non numerico");
    }
    foods.push(rowToFood({ ...row, ...values }));
  });
  return { foods, skipped };
}

// ---- Nutrient totals
function nutrientsFor(foodId, grams) {
  const f = foodIndex[foodId];
  const result = NO_NUTRIENTS();
  if (f) NUTRIENTS.forEach(k => (result[k] = (f[k] || 0) * grams / 100));
  return result;
}
const sumNutrients = items => items.reduce((total, item) => {
  const n = nutrientsFor(item.food, item.grams);
  NUTRIENTS.forEach(k => (total[k] += n[k]));
  return total;
}, NO_NUTRIENTS());
const macroKcal = t => t.protein * 4 + t.carbs * 4 + t.fat * 9 || 1;

function weeklyAverageKcal() {
  const days = state.days.map(d => sumNutrients(d.flatMap(m => m.items)).kcal).filter(k => k > 0);
  return days.length ? round0(days.reduce((s, k) => s + k, 0) / days.length) : 0;
}

// ---- Substitutions
const dominantMacro = f => MACROS.reduce((best, k) => (f[k] * KCAL_PER_GRAM[k] > f[best] * KCAL_PER_GRAM[best] ? k : best), "protein");
// Always a multiple of GRAM_STEP: 11 g → 10 g, 53 g → 55 g. A quantity that is not zero is never
// rounded down to zero, so the smallest amount proposed is 5 g.
const roundGrams = x => (x > 0 ? Math.max(GRAM_STEP, GRAM_STEP * round0(x / GRAM_STEP)) : 0);

function groupsOf(foodName, mealName) {
  return Object.keys(equivalenceGroups).filter(g =>
    equivalenceGroups[g].includes(foodName) && !(g === BREAKFAST_CEREALS_GROUP && MAIN_MEAL_PATTERN.test(mealName || "")));
}

// y can replace x: explicit one-way list, shared equivalence group, or same category
function isSubstitute(x, y, mealName) {
  if (oneWaySubstitutes[x.name]) return oneWaySubstitutes[x.name].includes(y.name);
  const groups = groupsOf(x.name, mealName);
  return groups.length ? groupsOf(y.name, mealName).some(g => groups.includes(g)) : y.category === x.category;
}

function equivalentGrams(sourceId, grams, targetId, criterion) {
  const a = foodIndex[sourceId], b = foodIndex[targetId];
  if (!a || !b) return 0;
  const key = !criterion || criterion === "auto" ? groupCriteria[groupsOf(a.name)[0]] || dominantMacro(a) : criterion;
  return b[key] > 0 ? roundGrams(grams * a[key] / b[key]) : 0;
}

// Equivalent grams and kcal difference for a list of foods replacing the item
function toCandidates(list, item) {
  const baseKcal = nutrientsFor(item.food, item.grams).kcal;
  return list
    .map(y => ({ food: y, grams: equivalentGrams(item.food, item.grams, y.name, item.criterion) }))
    .filter(c => c.grams > 0)
    .map(c => ({ ...c, kcalDiff: nutrientsFor(c.food.name, c.grams).kcal - baseKcal }));
}

// Up to MAX_CANDIDATES closest (in kcal) foods that can replace the item, with equivalent grams
function substituteCandidates(item, mealName) {
  const x = foodIndex[item.food];
  if (!x) return [];
  return toCandidates(foods.filter(y => y.name !== item.food && isSubstitute(x, y, mealName)), item)
    .sort((a, b) => Math.abs(a.kcalDiff) - Math.abs(b.kcalDiff))
    .slice(0, MAX_CANDIDATES);
}

// Free search for the substitution panels: any food in the database whose name contains the
// query, not only the equivalence/category proposals, in alphabetical order. All matches are
// returned; the view shows the first MAX_CANDIDATES.
function searchCandidates(item, query) {
  const q = (query || "").trim().toLowerCase();
  return q
    ? toCandidates(foods.filter(y => y.name.toLowerCase().includes(q) && y.name !== item.food), item)
        .sort((a, b) => a.food.name.localeCompare(b.food.name, "it"))
    : [];
}

// ---- Preset diets: scale a day plan to the chosen kcal
function scaleDayPlan(meals, kcal) {
  const total = sumNutrients(meals.flatMap(m => m.items.map(([food, grams]) => ({ food, grams })))).kcal || 1;
  const factor = kcal / total;
  return meals.map(m => ({ name: m.name, items: m.items.map(([food, grams]) => ({ food, grams: roundGrams(grams * factor) })) }));
}
const dayPlanFor = (preset, dayIndex) => preset.dayPlans[preset.week[dayIndex % preset.week.length]];

// ---- Salty breakfast variant: swapping it re-balances the rest of the day
function createSaltyVariant(meal) {
  const items = saltyBreakfastTemplate.map(([food, grams]) => ({ food, grams }));
  const factor = (sumNutrients(meal.items).kcal || 300) / sumNutrients(items).kcal;
  items.forEach(i => (i.grams = roundGrams(i.grams * factor)));
  meal.saltyVariant = { on: false, items };
}

const det3 = m =>
  m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
  m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
  m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);

// Scales the other meals so the whole day keeps the target protein/carbs/fat (3x3 linear system)
function adaptDay(day, mealIndex, target) {
  const groups = { protein: [], carbs: [], fat: [] };
  const others = day.flatMap((m, k) => (k === mealIndex ? [] : m.items));
  others.forEach(i => { const f = foodIndex[i.food]; if (f) groups[dominantMacro(f)].push(i); });
  const current = sumNutrients(day[mealIndex].items);
  const need = [target.protein - current.protein, target.carbs - current.carbs, target.fat - current.fat];
  const columns = MACROS.map(k => { const q = sumNutrients(groups[k]); return [q.protein, q.carbs, q.fat]; });
  const matrix = [0, 1, 2].map(r => [0, 1, 2].map(g => columns[g][r]));
  const determinant = det3(matrix);
  let factors;
  if (Math.abs(determinant) > 1e-6) {
    factors = [0, 1, 2].map(g => det3(matrix.map((row, r) => row.map((v, q) => (q === g ? need[r] : v)))) / determinant);
  } else {
    const othersKcal = sumNutrients(others).kcal || 1;
    factors = [1, 1, 1].map(() => 1 + (target.kcal - current.kcal - othersKcal) / othersKcal);
  }
  factors = factors.map(v => (isFinite(v) ? Math.min(2.2, Math.max(0.3, v)) : 1));
  MACROS.forEach((k, g) => groups[k].forEach(i => (i.grams = roundGrams(i.grams * factors[g]))));
}

function toggleSaltyVariant(day, mealIndex, on) {
  const meal = day[mealIndex], variant = meal.saltyVariant;
  if (on) {
    variant.target = sumNutrients(day.flatMap(m => m.items));
    variant.snapshot = day.map((m, k) => (k === mealIndex ? null : m.items.map(t => t.grams)));
  }
  [meal.items, variant.items] = [variant.items, meal.items];
  variant.on = on;
  if (on) adaptDay(day, mealIndex, variant.target);
  else if (variant.snapshot && variant.snapshot.length === day.length) {
    day.forEach((m, k) => {
      const grams = variant.snapshot[k];
      if (grams && grams.length === m.items.length) m.items.forEach((t, j) => (t.grams = grams[j]));
    });
  }
}

// ---- Recipes inside a meal: items with the same recipeId belong to one recipe
const activeRecipes = meal => (meal.recipes || []).filter(r => meal.items.some(t => t.recipeId === r.id));

// Movable units of a meal, in the order they were added: a single food is its own block,
// a recipe is one block with all its ingredients (they stay together under the recipe header)
function itemBlocks(meal) {
  const active = activeRecipes(meal), blocks = [], byRecipe = new Map();
  meal.items.forEach((item, j) => {
    const recipe = active.find(r => r.id === item.recipeId);
    if (!recipe) { blocks.push({ recipeId: null, items: [j] }); return; }
    if (byRecipe.has(recipe.id)) byRecipe.get(recipe.id).items.push(j);
    else { const block = { recipeId: recipe.id, items: [j] }; byRecipe.set(recipe.id, block); blocks.push(block); }
  });
  return blocks;
}

// Display order: block by block, in the order they were added — a new food stays below the existing ones
const orderedItemIndexes = meal => itemBlocks(meal).flatMap(b => b.items);

// Moves the block at fromBlock next to the block at toBlock (after it when `after` is true).
// A recipe moves as a whole and is never split; out-of-range moves do nothing.
function moveBlockTo(meal, fromBlock, toBlock, after) {
  const blocks = itemBlocks(meal);
  if (fromBlock === toBlock || fromBlock < 0 || fromBlock >= blocks.length || toBlock < 0 || toBlock >= blocks.length) return;
  const [block] = blocks.splice(fromBlock, 1);
  const target = blocks[toBlock - (fromBlock < toBlock ? 1 : 0)];   // index of the reference block after the removal
  blocks.splice(blocks.indexOf(target) + (after ? 1 : 0), 0, block);
  meal.items = blocks.flatMap(b => b.items.map(j => meal.items[j]));
}
const itemsToIngredients = items => items.map(t => ({
  food: t.food, grams: t.grams,
  ...(t.alternatives && t.alternatives.length ? { alternatives: [...t.alternatives] } : {}),
  ...(t.criterion ? { criterion: t.criterion } : {}),
}));
