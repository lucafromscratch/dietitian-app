// Application state. Plain globals shared by all modules (classic scripts).

// ---- Current diet (what is edited on screen). Saved inside the customer file.
const state = {
  customer: "",
  date: todayISO(),
  notes: "",
  showNutrition: false,
  goal: 1500,
  dayIndex: 0,
  days: DAY_NAMES.map(() => []),   // 7 days, each an array of meals
  guidelines: "",
  frequencies: [],                 // rows: [food, how often, portion]
  seasonal: [],                    // rows: [season, fruit, vegetables]
  get meals() { return this.days[this.dayIndex]; },
  set meals(value) { this.days[this.dayIndex] = value; },
};
// A meal:  { name, items:[{food, grams, alternatives?, criterion?, recipeId?}],
//            recipes?:[{id, title, steps}], saltyVariant?:{on, items, target?, snapshot?} }

// ---- Reference data loaded from the data folder
let baseFoods = [];            // foods.jsonl
let equivalenceGroups = {};    // equivalences.json -> groups
let groupCriteria = {};        // equivalences.json -> criteria
let oneWaySubstitutes = {};    // equivalences.json -> oneWay
let presetDiets = [];          // preset-diets.json -> diets
let saltyBreakfastTemplate = [];// preset-diets.json -> saltyBreakfast
let fileTemplates = [];        // templates.json
let fileRecipes = [];          // recipes.json
let guidelineDefaults = {};    // guidelines.json
let savedCategories = [];      // categories.json -> category names managed by the user
let savedSubcategories = {};   // categories.json -> subcategory names, per category

// ---- Changes not yet written to the data folder (kept in localStorage, no personal data)
let customFoods = [];
let foodOverrides = {};
let localTemplates = [];
let localRecipes = [];
let guidelineOverrides = {};

// ---- Derived lists
let foods = [];                // baseFoods with overrides + customFoods
let foodIndex = {};            // by name; also "★<category>" and "★<category>|<subcategory>" entries holding averages

// ---- Storage / customer file
let storeMode = null;          // "folder" when a data folder is connected, null = manual mode
let rootDir = null;            // FileSystemDirectoryHandle of the data folder
let manualFiles = null;        // {fileName: text} when data files were uploaded by hand
let lastSaved = {};            // last data written to the folder, to detect changes
let syncing = false;
let currentCustomerFile = null;    // parsed customer file currently open
let currentCustomerFileName = null;
let savedSnapshot = "";            // diet snapshot at the last save
let isDirty = false;
let autosaveTimer = 0;
let customerSaving = false;        // customer file write in flight (saveCustomerNow)
let customerSavePending = false;   // edits during that write: save again when it finishes
let customerMessage = "";
let customerList = [];

// ---- Transient UI state
let editingFoodName = null;
let openSubstitution = null;   // {mealIndex, itemIndex, query} — query: text typed in the panel's food search
let recipeDraft = null;        // recipe being edited in the modal
let openSubcategories = new Set();  // categories expanded in the "Medie" / "Alimenti" tables

const isConnected = () => storeMode === "folder";
const allTemplates = () => fileTemplates.concat(localTemplates);
const allRecipes = () => fileRecipes.filter(r => !localRecipes.some(l => l.name === r.name)).concat(localRecipes);

// Snapshot used to know if the diet changed since the last save
const dietSnapshot = () => JSON.stringify([
  state.customer, state.date, state.notes, state.showNutrition, state.goal,
  state.days, state.guidelines, state.frequencies, state.seasonal,
]);

// ---- Default notes, guidelines, frequencies and seasonal tables
const guidelineValues = () => ({
  guidelines: guidelineOverrides.guidelines !== undefined ? guidelineOverrides.guidelines : guidelineDefaults.guidelines,
  frequencies: guidelineOverrides.frequencies || guidelineDefaults.frequencies,
  seasonal: guidelineOverrides.seasonal || guidelineDefaults.seasonal,
  notes: guidelineOverrides.notes !== undefined ? guidelineOverrides.notes : guidelineDefaults.notes || "",
});

function applyGuidelineDefaults() {
  const g = guidelineValues();
  state.notes = g.notes;
  state.guidelines = g.guidelines;
  state.frequencies = clone(g.frequencies);
  state.seasonal = clone(g.seasonal);
}

function resetDiet() {
  state.customer = "";
  state.date = todayISO();
  state.showNutrition = false;
  state.goal = 1500;
  state.dayIndex = 0;
  state.days = DAY_NAMES.map(() => []);
  openSubstitution = null;
  currentCustomerFile = null;
  currentCustomerFileName = null;
  clearTimeout(autosaveTimer);
  autosaveTimer = 0;
  customerMessage = "";
  applyGuidelineDefaults();
  savedSnapshot = dietSnapshot();
}

// ---- localStorage: only pending (not yet written) data, never customers
function loadLocalState() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "null");
    if (saved) {
      customFoods = saved.customFoods || [];
      foodOverrides = saved.foodOverrides || {};
      localTemplates = saved.templates || [];
      localRecipes = saved.recipes || [];
      guidelineOverrides = saved.guidelines || {};
    }
  } catch (e) { /* ignore corrupted data */ }
}
