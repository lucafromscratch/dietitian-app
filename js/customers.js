// Customer files: one JSON file per customer, with one version per date (monthly follow-up).
//   { format, schemaVersion, customer:{name}, versions:[{date, goal, showNutrition, notes, guidelines, frequencies, seasonal, days}] }
// With a connected folder every change is saved automatically in customers/; otherwise files are downloaded/uploaded.

function buildCustomerFile() {
  const file = currentCustomerFile || { format: CUSTOMER_FORMAT, schemaVersion: CUSTOMER_SCHEMA_VERSION, versions: [] };
  const version = clone({
    date: state.date, goal: state.goal, showNutrition: state.showNutrition, notes: state.notes,
    guidelines: state.guidelines, frequencies: state.frequencies, seasonal: state.seasonal, days: state.days,
  });
  file.customer = { name: state.customer };
  const i = file.versions.findIndex(v => v.date === version.date);
  if (i < 0) file.versions.push(version); else file.versions[i] = version;
  file.versions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return file;
}

function applyVersion(index) {
  const version = currentCustomerFile.versions[index], defaults = guidelineValues();
  state.customer = currentCustomerFile.customer.name || "";
  state.date = version.date || "";
  state.notes = version.notes || "";
  state.showNutrition = !!version.showNutrition;
  state.goal = version.goal || 1500;
  state.guidelines = version.guidelines !== undefined ? version.guidelines : defaults.guidelines;
  state.frequencies = clone(version.frequencies || defaults.frequencies);
  state.seasonal = clone(version.seasonal || defaults.seasonal);
  state.days = clone(version.days);
  while (state.days.length < 7) state.days.push([]);
  state.dayIndex = 0;
  openSubstitution = null;
  savedSnapshot = dietSnapshot();
  renderAll();
}

function loadCustomerFile(text, fileName) {
  try {
    const parsed = JSON.parse(text);
    if (parsed.format !== CUSTOMER_FORMAT || !Array.isArray(parsed.versions) || !parsed.versions.length) throw new Error("invalid");
    currentCustomerFile = parsed;
    currentCustomerFileName = fileName || null;
    applyVersion(parsed.versions.length - 1);
  } catch (e) { alert("File non valido: serve un file cliente salvato con «Salva»."); }
}

// ---- Status line and version selector
function setCustomerMessage(text) { customerMessage = text; renderCustomerStatus(); }

function renderCustomerStatus() {
  const select = $("#version-select"), status = $("#customer-status"), file = currentCustomerFile;
  select.disabled = !file;
  status.style.color = customerMessage[0] === "⚠" ? "var(--bad)" : "";
  if (!file) {
    select.innerHTML = "";
    status.textContent = isConnected() ? customerMessage || (state.customer.trim() ? "" : "Inserisci il nome del cliente: la dieta si salverà da sola nella cartella customers/") : "";
    return;
  }
  const k = file.versions.findIndex(v => v.date === state.date);
  select.innerHTML = file.versions.map((v, i) => `<option value="${i}">${formatDateOrNone(v.date)}</option>`).join("") +
    (k < 0 ? `<option value="new">${formatDateOrNone(state.date)} (nuova)</option>` : "");
  select.value = k < 0 ? "new" : k;
  const count = file.versions.length + (file.versions.length === 1 ? " versione" : " versioni") + " nel file";
  status.textContent = count + (isConnected()
    ? " · " + (customerMessage || "salvataggio automatico in customers/" + (currentCustomerFileName || ""))
    : " · «Salva» scarica il file: sostituisci quello vecchio");
}

// ---- Saving
function downloadCustomerFile() {
  const file = buildCustomerFile();
  downloadFile("customer-" + slugify(state.customer) + ".json", JSON.stringify(file, null, 1), "application/json");
  currentCustomerFile = file;
  savedSnapshot = dietSnapshot();
  renderAll();
}

async function saveCustomerNow() {
  clearTimeout(autosaveTimer);
  autosaveTimer = 0;
  if (customerSaving) { customerSavePending = true; return; }   // a write is in flight: re-run when it finishes
  if (!isConnected()) return downloadCustomerFile();
  if (!state.customer.trim()) { setCustomerMessage("⚠ Inserisci il nome del cliente per salvare"); return; }
  const file = buildCustomerFile(), text = JSON.stringify(file, null, 1);
  const written = dietSnapshot();   // the state actually going to disk; edits during the write stay dirty
  customerSaving = true;
  try {
    if (!currentCustomerFileName) {   // new customer: pick a free file name (same name twice -> name-2.json)
      const existing = await listCustomerFiles(), base = slugify(state.customer);
      let name = base, n = 2;
      while (existing.some(x => x.file === name + ".json")) name = base + "-" + n++;
      currentCustomerFileName = name + ".json";
    }
    await writeCustomerFile(currentCustomerFileName, text);
    currentCustomerFile = file;
    savedSnapshot = written;
    customerMessage = "● Cliente salvato in customers/" + currentCustomerFileName + " alle " + clockTime();
    renderAll();
  } catch (e) { setCustomerMessage("⚠ Cliente NON salvato: " + e.message); }
  finally {
    customerSaving = false;
    if (customerSavePending) {   // edits arrived during the write: requeue them (debounced)
      customerSavePending = false;
      if (dietSnapshot() !== savedSnapshot) scheduleAutosave();
    }
  }
}

// Called after every change: saves shortly after the last edit
function scheduleAutosave() {
  if (isConnected() && state.customer.trim() && dietSnapshot() !== savedSnapshot && !autosaveTimer) {
    autosaveTimer = setTimeout(() => { autosaveTimer = 0; saveCustomerNow(); }, 800);
  }
}

// ---- Opening
function renderCustomerPicker() {
  const query = $("#customer-search").value.toLowerCase();
  const list = customerList.filter(c => (c.name || c.file).toLowerCase().includes(query));
  $("#customer-list").innerHTML = list.length
    ? `<div class="table-wrap" style="border:0"><table><tbody>${list.map(c => `<tr><td class="left" style="white-space:normal"><b>${escapeHtml(c.name || c.file)}</b><br>` +
      `<span class="muted" style="font-size:13px">${c.versions} ${c.versions === 1 ? "versione" : "versioni"} · ultima ${formatDateOrNone(c.lastDate)} · salvato il ${new Date(c.modified * 1000).toLocaleDateString("it-IT")}</span></td>` +
      `<td style="white-space:nowrap"><button class="btn" data-action="open-customer" data-file="${escapeHtml(c.file)}">Apri</button> ` +
      `<button class="icon-btn" data-action="trash-customer" data-file="${escapeHtml(c.file)}" title="Sposta nel cestino">✕</button></td></tr>`).join("")}</tbody></table></div>`
    : '<p class="muted">Nessun cliente salvato.</p>';
}

async function openCustomerFlow() {
  if (isDirty && isConnected() && state.customer.trim()) await saveCustomerNow();
  else if (isDirty && !confirm("Ci sono modifiche non salvate. Aprire un altro cliente?")) return;
  if (!isConnected()) { $("#customer-file-input").click(); return; }
  customerList = await listCustomerFiles();
  $("#customer-search").value = "";
  renderCustomerPicker();
  $("#customer-picker").hidden = false;
  $("#customer-search").focus();
}

function initCustomers() {
  $("#open-customer-btn").onclick = openCustomerFlow;
  $("#save-customer-btn").onclick = saveCustomerNow;
  $("#customer-file-input").onchange = async e => { const f = e.target.files[0]; if (f) loadCustomerFile(await f.text(), null); e.target.value = ""; };
  $("#picker-file-input").onchange = async e => {
    const f = e.target.files[0];
    if (f) { $("#customer-picker").hidden = true; loadCustomerFile(await f.text(), null); }
    e.target.value = "";
  };
  $("#new-version-btn").onclick = () => { state.date = todayISO(); renderAll(); };
  $("#version-select").onchange = e => {
    const value = e.target.value;
    if (value === "new") return;
    if (isDirty && isConnected() && state.customer.trim()) { saveCustomerNow().then(() => applyVersion(+value)); return; }
    if (isDirty && !confirm("Ci sono modifiche non salvate. Aprire un’altra versione?")) { renderCustomerStatus(); return; }
    applyVersion(+value);
  };
  $("#new-diet-btn").onclick = async () => {
    if (isDirty && isConnected() && state.customer.trim()) await saveCustomerNow();
    if (isDirty && !confirm("Ci sono modifiche non salvate nel file del cliente. Cancellare comunque i dati in corso?")) return;
    resetDiet();
    renderAll();
  };

  $("#customer-search").oninput = renderCustomerPicker;
  $("#picker-close-btn").onclick = () => ($("#customer-picker").hidden = true);
  $("#customer-picker").onclick = e => { if (e.target.id === "customer-picker") e.target.hidden = true; };
  $("#customer-list").onclick = async e => {
    const button = e.target.closest("button[data-action]");
    if (!button) return;
    const file = button.dataset.file, entry = customerList.find(c => c.file === file);
    if (button.dataset.action === "open-customer") {
      const text = await readCustomerFile(file);
      if (text === null) { alert("Impossibile aprire il file del cliente."); return; }
      $("#customer-picker").hidden = true;
      loadCustomerFile(text, file);
    } else if (confirm("Spostare nel cestino il cliente «" + ((entry && entry.name) || file) + "»? Il file passa in customers/.trash/.")) {
      await trashCustomerFile(file);
      if (currentCustomerFileName === file) { resetDiet(); renderAll(); }
      customerList = await listCustomerFiles();
      renderCustomerPicker();
    }
  };
}
