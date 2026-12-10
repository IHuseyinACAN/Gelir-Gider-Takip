const STORAGE_KEY = "sade_borc_odeme_v1";

const currencyFormatter = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const timeFormatter = new Intl.DateTimeFormat("tr-TR", {
  hour: "2-digit",
  minute: "2-digit",
});

const dateFormatter = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
});

const state = {
  type: "debt",
  filter: "all",
  transactions: loadTransactions(),
  lastDeleted: null,
  toastTimer: null,
};

const els = {
  txCount: document.getElementById("tx-count"),
  remainingDebt: document.getElementById("remaining-debt"),
  totalDebt: document.getElementById("total-debt"),
  totalPayment: document.getElementById("total-payment"),
  form: document.getElementById("tx-form"),
  typeButtons: document.querySelectorAll(".seg-btn"),
  amountInput: document.getElementById("amount-input"),
  titleInput: document.getElementById("title-input"),
  noteInput: document.getElementById("note-input"),
  formError: document.getElementById("form-error"),
  submitBtn: document.getElementById("submit-btn"),
  filterButtons: document.querySelectorAll(".pill"),
  txList: document.getElementById("tx-list"),
  emptyState: document.getElementById("empty-state"),
  undoToast: document.getElementById("undo-toast"),
  toastMessage: document.getElementById("toast-message"),
  undoBtn: document.getElementById("undo-btn"),
  exportXlsxBtn: document.getElementById("export-xlsx-btn"),
  exportPdfBtn: document.getElementById("export-pdf-btn"),
  shareJsonBtn: document.getElementById("share-json-btn"),
  importJsonBtn: document.getElementById("import-json-btn"),
  importFileInput: document.getElementById("import-file-input"),
};

function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.transactions));
  } catch {
    // Ignore storage quota errors silently
  }
}

function parseAmount(raw) {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return NaN;

  let normalized = cleaned;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = cleaned.replace(",", ".");
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return NaN;
  }

  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : NaN;
}

function formatDateLabel(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return `Bugün, ${timeFormatter.format(date)}`;
  }
  return `${dateFormatter.format(date)} · ${timeFormatter.format(date)}`;
}

function showError(message) {
  els.formError.textContent = message;
  els.formError.hidden = false;
}

function clearError() {
  els.formError.textContent = "";
  els.formError.hidden = true;
}

function setType(type) {
  state.type = type;
  els.typeButtons.forEach((btn) => {
    const active = btn.dataset.type === type;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-checked", String(active));
  });
  els.submitBtn.textContent = type === "payment" ? "Ödeme Ekle" : "Borç Ekle";
}

function setFilter(filter) {
  state.filter = filter;
  els.filterButtons.forEach((btn) => {
    const active = btn.dataset.filter === filter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  renderList();
}

function computeTotals() {
  let debt = 0;
  let payment = 0;

  for (const tx of state.transactions) {
    if (tx.type === "payment") {
      payment += tx.amount;
    } else {
      debt += tx.amount;
    }
  }

  const remaining = Math.round((debt - payment) * 100) / 100;
  return {
    debt: Math.round(debt * 100) / 100,
    payment: Math.round(payment * 100) / 100,
    remaining,
  };
}

function renderSummary() {
  const { debt, payment, remaining } = computeTotals();

  els.totalDebt.textContent = currencyFormatter.format(debt);
  els.totalPayment.textContent = currencyFormatter.format(payment);
  els.remainingDebt.textContent = currencyFormatter.format(remaining);

  const hasRecords = state.transactions.length > 0;
  els.remainingDebt.classList.toggle("owing", remaining > 0);
  els.remainingDebt.classList.toggle("cleared", hasRecords && remaining <= 0);

  const count = state.transactions.length;
  els.txCount.textContent = `${count} kayıt`;
}

function createTransactionElement(tx) {
  const li = document.createElement("li");
  li.className = "tx-item";

  const main = document.createElement("div");
  main.className = "tx-main";

  const title = document.createElement("span");
  title.className = "tx-title";
  title.textContent = tx.title;
  main.appendChild(title);

  if (tx.note) {
    const note = document.createElement("span");
    note.className = "tx-note";
    note.textContent = tx.note;
    main.appendChild(note);
  }

  const date = document.createElement("span");
  date.className = "tx-date";
  const typeLabel = tx.type === "payment" ? "Ödeme" : "Borç";
  date.textContent = `${typeLabel} · ${formatDateLabel(tx.createdAt)}`;
  main.appendChild(date);

  const right = document.createElement("div");
  right.className = "tx-right";

  const amount = document.createElement("span");
  amount.className = `tx-amount ${tx.type}`;
  const sign = tx.type === "payment" ? "-" : "+";
  amount.textContent = `${sign}${currencyFormatter.format(tx.amount)}`;

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "delete-btn";
  delBtn.setAttribute("aria-label", `${tx.title} kaydını sil`);
  delBtn.textContent = "×";
  delBtn.addEventListener("click", () => deleteTransaction(tx.id));

  right.appendChild(amount);
  right.appendChild(delBtn);

  li.appendChild(main);
  li.appendChild(right);

  return li;
}

function renderList() {
  const filtered = state.transactions.filter((tx) => {
    if (state.filter === "all") return true;
    return tx.type === state.filter;
  });

  els.txList.replaceChildren();

  if (filtered.length === 0) {
    els.emptyState.hidden = false;
    return;
  }

  els.emptyState.hidden = true;
  const fragment = document.createDocumentFragment();
  for (const tx of filtered) {
    fragment.appendChild(createTransactionElement(tx));
  }
  els.txList.appendChild(fragment);
}

function renderAll() {
  renderSummary();
  renderList();
}

function showToast(message, { showUndo = false } = {}) {
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
  }
  els.toastMessage.textContent = message;
  els.undoBtn.hidden = !showUndo;
  els.undoToast.hidden = false;

  state.toastTimer = setTimeout(() => {
    els.undoToast.hidden = true;
    if (showUndo) {
      state.lastDeleted = null;
    }
    state.toastTimer = null;
  }, 4500);
}

function deleteTransaction(id) {
  const index = state.transactions.findIndex((tx) => tx.id === id);
  if (index === -1) return;

  const [removed] = state.transactions.splice(index, 1);
  state.lastDeleted = { item: removed, index };
  saveTransactions();
  renderAll();
  showToast(`"${removed.title}" silindi`, { showUndo: true });
}

function undoDelete() {
  if (!state.lastDeleted) return;
  const { item, index } = state.lastDeleted;
  const targetIndex = Math.min(index, state.transactions.length);
  state.transactions.splice(targetIndex, 0, item);
  state.lastDeleted = null;

  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  els.undoToast.hidden = true;

  saveTransactions();
  renderAll();
}

function handleFormSubmit(event) {
  event.preventDefault();
  clearError();

  const amount = parseAmount(els.amountInput.value);
  if (Number.isNaN(amount)) {
    showError("Lütfen geçerli bir tutar girin (ör. 150 veya 49,90).");
    els.amountInput.focus();
    return;
  }

  const title = els.titleInput.value.trim();
  if (!title) {
    showError("Lütfen bu kaydın ne için olduğunu yazın.");
    els.titleInput.focus();
    return;
  }

  const note = els.noteInput.value.trim();

  const tx = {
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: state.type,
    amount,
    title,
    note,
    createdAt: new Date().toISOString(),
  };

  state.transactions.unshift(tx);
  saveTransactions();
  renderAll();

  els.amountInput.value = "";
  els.titleInput.value = "";
  els.noteInput.value = "";
  els.amountInput.focus();
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        // Offline cache is optional; ignore registration failures
      });
    });
  }
}

function handleExportXlsx() {
  if (state.transactions.length === 0) {
    showToast("Dışa aktarılacak kayıt yok");
    return;
  }
  window.BorcOdemeIO.exportTransactionsXlsx(state.transactions, computeTotals());
  showToast("Excel dosyası indirildi");
}

function handleExportPdf() {
  if (state.transactions.length === 0) {
    showToast("Dışa aktarılacak kayıt yok");
    return;
  }
  window.BorcOdemeIO.exportTransactionsPdf(
    state.transactions,
    computeTotals(),
    currencyFormatter
  );
  showToast("PDF raporu indirildi");
}

async function handleShareJson() {
  if (state.transactions.length === 0) {
    showToast("Paylaşılacak kayıt yok");
    return;
  }
  const result = await window.BorcOdemeIO.shareTransactionsJson(state.transactions);
  if (result === "downloaded") {
    showToast("Kayıt dosyası indirildi");
  } else if (result === "shared") {
    showToast("Kayıt dosyası paylaşıldı");
  }
}

async function handleImportFileChange(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;

  try {
    const rawText = await file.text();
    const imported = window.BorcOdemeIO.parseImportedJson(rawText);
    const existingIds = new Set(state.transactions.map((tx) => tx.id));

    let addedCount = 0;
    for (const tx of imported) {
      if (!existingIds.has(tx.id)) {
        state.transactions.push(tx);
        existingIds.add(tx.id);
        addedCount += 1;
      }
    }

    if (addedCount === 0) {
      showToast("Dosyadaki kayıtlar zaten mevcut");
      return;
    }

    state.transactions.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    saveTransactions();
    renderAll();
    showToast(`${addedCount} yeni kayıt eklendi`);
  } catch (err) {
    showToast(err instanceof Error ? err.message : "Dosya içe aktarılamadı");
  }
}

function init() {
  els.typeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setType(btn.dataset.type));
  });

  els.filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => setFilter(btn.dataset.filter));
  });

  els.form.addEventListener("submit", handleFormSubmit);
  els.amountInput.addEventListener("input", clearError);
  els.titleInput.addEventListener("input", clearError);
  els.undoBtn.addEventListener("click", undoDelete);

  els.exportXlsxBtn.addEventListener("click", handleExportXlsx);
  els.exportPdfBtn.addEventListener("click", handleExportPdf);
  els.shareJsonBtn.addEventListener("click", handleShareJson);
  els.importJsonBtn.addEventListener("click", () => els.importFileInput.click());
  els.importFileInput.addEventListener("change", handleImportFileChange);

  setType("debt");
  renderAll();
  registerServiceWorker();
}

init();
