// Small generic helpers.

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const round0 = Math.round;
const round1 = x => Math.round(x * 10) / 10;
const clone = o => JSON.parse(JSON.stringify(o));
const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

// Local calendar date as YYYY-MM-DD: toISOString() is UTC, so in Italy it returns yesterday
// between midnight and 1-2 AM — and customer versions are keyed by this date
const todayISO = () => {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
};
const formatDate = iso => (iso ? iso.split("-").reverse().join("/") : "");
const formatDateOrNone = iso => (iso ? formatDate(iso) : "senza data");
const clockTime = () => new Date().toTimeString().slice(0, 5);
const timestamp = () => new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const makeId = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

const slugify = text =>
  (text || "customer").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "customer";

// One recipe step per line; leading "1." or "2)" numbering is stripped
const parseSteps = text => (text || "").split("\n").map(s => s.trim().replace(/^\d+[.)]\s*/, "")).filter(Boolean);

function downloadFile(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
