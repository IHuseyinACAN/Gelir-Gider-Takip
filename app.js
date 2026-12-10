const STORAGE_KEY = "sade_gelir_gider_v1";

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
  type: "expense",
  filter: "all",
  transactions: loadTransactions(),
  lastDeleted: null,
  toastTimer: null,
};

const els = {
  txCount: document.getElementById("tx-count"),
  netBalance: document.getElementById("net-balance"),
  totalIncome: document.getElementById("total-income"),
  totalExpense: document.getElementById("total-expense"),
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

  // Handle Turkish (1.250,50) and dot-decimal (1250.50) inputs cleanly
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
  els.submitBtn.textContent = type === "income" ? "Gelir Ekle" : "Gider Ekle";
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

function renderSummary() {
  let income = 0;
  let expense = 0;

  for (const tx of state.transactions) {
    if (tx.type === "income") {
      income += tx.amount;
    } else {
      expense += tx.amount;
    }
  }

  const net = Math.round((income - expense) * 100) / 100;

  els.totalIncome.textContent = currencyFormatter.format(income);
  els.totalExpense.textContent = currencyFormatter.format(expense);
  els.netBalance.textContent = currencyFormatter.format(net);

  els.netBalance.classList.toggle("positive", net > 0);
  els.netBalance.classList.toggle("negative", net < 0);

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
  date.textContent = formatDateLabel(tx.createdAt);
  main.appendChild(date);

  const right = document.createElement("div");
  right.className = "tx-right";

  const amount = document.createElement("span");
  amount.className = `tx-amount ${tx.type}`;
  const sign = tx.type === "income" ? "+" : "-";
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

function showUndoToast(title) {
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
  }
  els.toastMessage.textContent = `"${title}" silindi`;
  els.undoToast.hidden = false;

  state.toastTimer = setTimeout(() => {
    els.undoToast.hidden = true;
    state.lastDeleted = null;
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
  showUndoToast(removed.title);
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
    showError("Lütfen bu işlemin ne olduğunu yazın.");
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

  setType("expense");
  renderAll();
  registerServiceWorker();
}

init();
