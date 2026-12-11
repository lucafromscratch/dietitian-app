// Constants shared by all modules. Everything the user sees stays in Italian;
// identifiers, file names, folders and JSON keys are in English.

const DAY_NAMES = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];
const KCAL_OPTIONS = [1400, 1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200];

// Nutrients stored per 100 g (sugars = soluble carbohydrates)
const NUTRIENTS = ["kcal", "protein", "carbs", "sugars", "fat", "fiber"];
const MACROS = ["protein", "carbs", "fat"];
const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 };

// Computed quantities (substitutions, alternatives, scaled preset diets) are always rounded to
// this step so they can be weighed: 11 g → 10 g, 53 g → 55 g. Amounts typed by hand are untouched.
const GRAM_STEP = 5;

// Maximum number of substitution/search results shown at once in the diet and recipe panels
const MAX_CANDIDATES = 12;

// Criteria used to compute equivalent quantities when substituting a food
const CRITERIA_LABELS = {
  auto: "Automatico (macro principale)", kcal: "kcal", protein: "Proteine", carbs: "Carboidrati", fat: "Grassi",
};

// Rules that depend on how meals are named in the data (Italian meal names)
const BREAKFAST_CEREALS_GROUP = "Cereali da colazione"; // not proposed at lunch/dinner
const MAIN_MEAL_PATTERN = /pranzo|cena/i;
const BREAKFAST_PATTERN = /colaz/i;

const MEAL_ICON_PATHS = {
  cup: "<path d='M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z'/><path d='M16 10h2a2.5 2.5 0 0 1 0 5h-2'/><path d='M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3'/>",
  apple: "<path d='M12 7c-2-2-7-1-7 4 0 5 3 9 5 9 1 0 1.5-.6 2-.6s1 .6 2 .6c2 0 5-4 5-9 0-5-5-6-7-4z'/><path d='M12 7c0-2 1-4 3-4'/>",
  fork: "<path d='M7 3v7a2 2 0 0 0 2 2v9M11 3v7a2 2 0 0 1-2 2M9 3v7'/><path d='M17 3c-2 2-3 5-3 8h3v10'/>",
  moon: "<path d='M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'/>",
};
const MEAL_ICON_RULES = [[/colaz/i, "cup"], [/spuntin|merend/i, "apple"], [/pranzo/i, "fork"], [/cena/i, "moon"]];

// Data folder layout (chosen by the user, see README)
const DATA_DIR = "data";
const CUSTOMERS_DIR = "customers";
const BACKUP_DIR = ".backup";
const TRASH_DIR = ".trash";
const BACKUP_THROTTLE_MS = 5 * 60 * 1000;
const BACKUP_KEEP = 20;

const DATA_FILES = {
  foods: "foods.jsonl",
  equivalences: "equivalences.json",
  presetDiets: "preset-diets.json",
  templates: "templates.json",
  recipes: "recipes.json",
  guidelines: "guidelines.json",
  categories: "categories.json",
};
const ALL_DATA_FILES = Object.values(DATA_FILES);
const WRITABLE_DATA = ["foods", "recipes", "templates", "guidelines", "categories"];

const CUSTOMER_FILE_PATTERN = /^[a-z0-9][a-z0-9-]{0,80}\.json$/;
const CUSTOMER_FORMAT = "diet-planner-customer";
const CUSTOMER_SCHEMA_VERSION = 3;
const LOCAL_STORAGE_KEY = "diet-planner";
const IDB_NAME = "diet-planner";
