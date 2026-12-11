// "Indicazioni", "Frequenze" and "Stagionalità" tabs, and the default notes/guidelines.

const FREQUENCY_HEADERS = ["Alimento / gruppo", "Quante volte a settimana", "Porzione indicativa"];
const SEASONAL_HEADERS = ["Stagione", "Frutta", "Verdura"];

// Re-renders the editable tables, unless the user is typing in one (force = always)
function renderGuidelineEditors(force) {
  const active = document.activeElement, textarea = $("#guidelines-text");
  if (force || active !== textarea) textarea.value = state.guidelines || "";
  [["#frequencies-editor", "frequencies", FREQUENCY_HEADERS, false], ["#seasonal-editor", "seasonal", SEASONAL_HEADERS, true]].forEach(([selector, key, headers, longText]) => {
    const box = $(selector);
    if (!force && box.contains(active)) return;
    box.innerHTML = `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th class="left">${h}</th>`).join("")}<th></th></tr></thead><tbody>` +
      (state[key] || []).map((row, i) => `<tr>${row.map((value, col) => `<td class="left" style="white-space:normal">` +
        (longText && col ? `<textarea rows="3" data-table="${key}" data-row="${i}" data-col="${col}" style="width:100%;min-width:200px">${escapeHtml(value)}</textarea>`
          : `<input data-table="${key}" data-row="${i}" data-col="${col}" value="${escapeHtml(value)}" style="width:100%;min-width:${col ? 150 : 200}px">`) + "</td>").join("")}` +
      `<td><button class="icon-btn" data-delete-row="${key}" data-row="${i}" title="Elimina riga">✕</button></td></tr>`).join("") + "</tbody></table></div>";
  });
}

function initGuidelines() {
  $("#guidelines-text").onchange = e => { state.guidelines = e.target.value; renderAll(); };
  const onTableChange = e => {
    const d = e.target.dataset;
    if (!d.table) return;
    state[d.table][+d.row][+d.col] = e.target.value;
    renderAll();
  };
  $("#frequencies-editor").onchange = onTableChange;
  $("#seasonal-editor").onchange = onTableChange;

  document.addEventListener("click", e => {
    const button = e.target.closest("button[data-defaults],button[data-add-row],button[data-delete-row]");
    if (!button) return;
    const d = button.dataset;
    if (d.addRow) { state[d.addRow].push(["", "", ""]); renderGuidelineEditors(true); renderAll(); return; }
    if (d.deleteRow) { state[d.deleteRow].splice(+d.row, 1); renderGuidelineEditors(true); renderAll(); return; }
    const key = d.defaults;
    if (d.op === "reset") {
      const defaults = guidelineValues();
      state[key] = typeof defaults[key] === "string" ? defaults[key] : clone(defaults[key]);
      renderGuidelineEditors(true);
      renderAll();
    } else if (d.op === "save") {
      guidelineOverrides[key] = typeof state[key] === "string" ? state[key] : clone(state[key]);
      persistLocal();
      const label = button.textContent;
      button.textContent = "Salvato ✓";
      setTimeout(() => (button.textContent = label), 1400);
    } else if (d.op === "export") {
      downloadFile(DATA_FILES.guidelines, JSON.stringify(guidelinesFileObject(), null, 1) + "\n", "application/json");
    }
  });
}
