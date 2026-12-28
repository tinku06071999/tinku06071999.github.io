const STORAGE_KEY = "lotpilot-parking-data-v1";
const VEHICLES = {
  bike: { label: "Bike", icon: "🏍", prefix: "BI", capacity: 30 },
  car: { label: "Car", icon: "🚘", prefix: "CA", capacity: 50 },
  truck: { label: "Truck", icon: "🚚", prefix: "TR", capacity: 12 }
};
const THEMES = {
  navy: { name: "Navy", accent: "#3157d5", soft: "#e9edff", swatch: "#3157d5" },
  evergreen: { name: "Evergreen", accent: "#16836b", soft: "#e5f5ee", swatch: "#16836b" },
  graphite: { name: "Graphite", accent: "#515b6b", soft: "#e9edf1", swatch: "#515b6b" }
};

function loadState() {
  const defaults = {
    records: [],
    rates: { bike: 20, car: 40, truck: 70 },
    theme: "navy"
  };
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return defaults;
    const parsed = JSON.parse(saved);
    return {
      records: Array.isArray(parsed.records) ? parsed.records : [],
      rates: { ...defaults.rates, ...(parsed.rates || {}) },
      theme: THEMES[parsed.theme] ? parsed.theme : "navy"
    };
  } catch {
    return defaults;
  }
}

const state = loadState();
let activeFilter = "all";
let checkoutRecordId = null;

const $ = selector => document.querySelector(selector);
const activeRecords = () => state.records.filter(record => !record.exitDate).sort((a, b) => b.entryDate - a.entryDate);
const completedRecords = () => state.records.filter(record => record.exitDate).sort((a, b) => b.exitDate - a.exitDate);
const totalCapacity = Object.values(VEHICLES).reduce((sum, vehicle) => sum + vehicle.capacity, 0);

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[character]);
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    showNotice("Could not save", "This browser could not save your parking data. Check Safari storage settings and try again.");
  }
}

function money(amount) {
  return new Intl.NumberFormat(undefined, {
    style: "currency", currency: "INR", maximumFractionDigits: 0
  }).format(amount);
}

function formatDate(value, options = {}) {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(value));
}

function billFor(record, now = Date.now()) {
  const hours = Math.max(1, Math.ceil(Math.max(0, now - record.entryDate) / 3_600_000));
  return { hours, amount: hours * Number(state.rates[record.type]) };
}

function showNotice(title, message) {
  $("#noticeTitle").textContent = title;
  $("#noticeMessage").textContent = message;
  $("#noticeDialog").showModal();
}

function changePage(pageId) {
  document.querySelectorAll(".page").forEach(page => page.classList.toggle("active", page.id === pageId));
  document.querySelectorAll(".tab").forEach(tab => tab.classList.toggle("active", tab.dataset.tab === pageId));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function render() {
  renderTheme();
  renderOverview();
  renderVehicles();
  renderHistory();
  renderSettings();
  $("#todayLabel").textContent = formatDate(Date.now(), { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function renderTheme() {
  const theme = THEMES[state.theme];
  document.documentElement.style.setProperty("--accent", theme.accent);
  document.documentElement.style.setProperty("--accent-soft", theme.soft);
  document.querySelector('meta[name="theme-color"]').content = "#17243a";
  $(".brand-mark").textContent = "P";
}

function renderOverview() {
  const active = activeRecords();
  const available = totalCapacity - active.length;
  const todayRevenue = completedRecords()
    .filter(record => new Date(record.exitDate).toDateString() === new Date().toDateString())
    .reduce((sum, record) => sum + Number(record.amountPaid || 0), 0);

  $("#occupancyValue").textContent = active.length;
  $("#capacityLabel").textContent = `of ${totalCapacity} spaces`;
  $("#availableValue").textContent = available;
  $("#revenueValue").textContent = money(todayRevenue);
  $("#ticketsValue").textContent = active.length;
  $("#capacityPercent").textContent = `${Math.round(active.length / totalCapacity * 100)}%`;

  $("#occupancyRows").innerHTML = Object.entries(VEHICLES).map(([type, vehicle]) => {
    const occupied = active.filter(record => record.type === type).length;
    const percent = occupied / vehicle.capacity * 100;
    return `<div>
      <div class="occupancy-head">
        <span class="vehicle-label"><span class="vehicle-symbol">${vehicle.icon}</span>${vehicle.label}</span>
        <span class="count-label">${occupied} / ${vehicle.capacity}</span>
      </div>
      <div class="progress-track"><div class="progress-bar" style="width:${percent}%;background:${THEMES[state.theme].accent}"></div></div>
    </div>`;
  }).join("");

  const recent = active.slice(0, 4);
  $("#recentList").innerHTML = recent.length
    ? recent.map(record => renderRecordCard(record, false)).join("")
    : emptyState("🚘", "No vehicles parked", "New check-ins will appear here.");
}

function renderRecordCard(record, includeCheckout) {
  const vehicle = VEHICLES[record.type] || VEHICLES.car;
  const estimate = record.exitDate ? null : billFor(record);
  const displayTime = record.exitDate ? record.exitDate : record.entryDate;
  const timeLabel = record.exitDate ? "Exit" : "Entry";
  const time = `${timeLabel} ${formatDate(displayTime, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
  return `<article class="record-card">
    <div class="record-top">
      <span class="record-icon">${vehicle.icon}</span>
      <div class="record-main">
        <div class="record-plate">${escapeHTML(record.plate)}</div>
        <div class="record-sub">${vehicle.label} · Space ${escapeHTML(record.spot)}</div>
      </div>
      <div class="record-trailing">
        <span class="status-tag">${record.exitDate ? "EXITED" : "PARKED"}</span>
      </div>
    </div>
    <div class="record-divider"></div>
    <div class="record-foot">
      <span><strong>${escapeHTML(record.ticketID)}</strong><br>${time}</span>
      ${record.exitDate
        ? `<span><strong>${money(Number(record.amountPaid || 0))}</strong><br>${escapeHTML(record.paymentMethod || "Recorded")}</span>`
        : `<span><strong>Est. ${money(estimate.amount)}</strong><br>${estimate.hours} billable hour${estimate.hours === 1 ? "" : "s"}</span>
           ${includeCheckout ? `<button class="checkout-button" data-checkout="${escapeHTML(record.id)}">Check out</button>` : ""}`}
    </div>
  </article>`;
}

function renderVehicles() {
  const active = activeRecords();
  const query = $("#vehicleSearch").value.trim().toUpperCase();
  $("#activeCountLabel").textContent = `${active.length} active ticket${active.length === 1 ? "" : "s"}`;
  const filtered = active.filter(record => {
    const normalized = query.replace(/[^A-Z0-9]/g, "");
    const searchMatch = !query
      || (normalized && record.plate.includes(normalized))
      || record.ticketID.includes(query)
      || record.spot.includes(query);
    return searchMatch && (activeFilter === "all" || record.type === activeFilter);
  });
  $("#vehicleList").innerHTML = filtered.length
    ? filtered.map(record => renderRecordCard(record, true)).join("")
    : emptyState("⌕", query ? "No matches found" : "No active vehicles",
      query ? "Search by registration, ticket, or parking space." : "Check in a vehicle to issue a ticket.");
}

function renderHistory() {
  const query = $("#historySearch").value.trim().toUpperCase();
  const normalized = query.replace(/[^A-Z0-9]/g, "");
  const filtered = completedRecords().filter(record => !query
    || (normalized && record.plate.includes(normalized))
    || record.ticketID.includes(query));
  $("#historyList").innerHTML = filtered.length
    ? filtered.map(record => renderRecordCard(record, false)).join("")
    : emptyState("◷", query ? "No matches found" : "No completed visits",
      query ? "Try another plate or ticket number." : "Exited vehicles and recorded payments will appear here.");
  $("#clearHistory").disabled = completedRecords().length === 0;
}

function renderSettings() {
  $("#rateControls").innerHTML = Object.entries(VEHICLES).map(([type, vehicle]) => `
    <div class="rate-row">
      <span class="vehicle-symbol">${vehicle.icon}</span>
      <span class="rate-name">${vehicle.label}</span>
      <div class="rate-stepper">
        <button data-rate="${type}" data-delta="-5" aria-label="Lower ${vehicle.label} rate">−</button>
        <output>${money(Number(state.rates[type]))}</output>
        <button data-rate="${type}" data-delta="5" aria-label="Raise ${vehicle.label} rate">+</button>
      </div>
    </div>`).join("");

  $("#themeOptions").innerHTML = Object.entries(THEMES).map(([key, theme]) => `
    <button class="theme-choice ${state.theme === key ? "selected" : ""}" data-theme="${key}">
      <span class="theme-swatch" style="background:${theme.swatch}"></span>
      ${theme.name}
      ${state.theme === key ? '<span class="theme-check">✓</span>' : ""}
    </button>`).join("");

  $("#facilityRows").innerHTML = Object.entries(VEHICLES).map(([type, vehicle]) => `
    <div class="facility-row">
      <span class="vehicle-label"><span class="vehicle-symbol">${vehicle.icon}</span>${vehicle.label}</span>
      <span class="count-label">${activeRecords().filter(record => record.type === type).length} / ${vehicle.capacity}</span>
    </div>`).join("");
}

function emptyState(symbol, title, message) {
  return `<div class="empty-state"><span class="empty-symbol">${symbol}</span><strong>${title}</strong><p>${message}</p></div>`;
}

function openCheckIn() {
  $("#plateInput").value = "";
  $("#checkInError").textContent = "";
  updateCheckInAvailability();
  $("#checkInDialog").showModal();
  window.setTimeout(() => $("#plateInput").focus(), 100);
}

function updateCheckInAvailability() {
  const type = $("#typeInput").value;
  const used = activeRecords().filter(record => record.type === type).length;
  $("#checkInAvailability").textContent = Math.max(0, VEHICLES[type].capacity - used);
}

function issueTicket() {
  const type = $("#typeInput").value;
  const plate = $("#plateInput").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const error = $("#checkInError");
  error.textContent = "";

  if (plate.length < 4 || plate.length > 12) {
    error.textContent = "Enter a registration with 4–12 letters or numbers.";
    return;
  }
  if (activeRecords().some(record => record.plate === plate)) {
    error.textContent = "This vehicle already has an active parking ticket.";
    return;
  }

  const vehicle = VEHICLES[type];
  const occupied = new Set(activeRecords().filter(record => record.type === type).map(record => record.spot));
  let spotNumber = 0;
  for (let candidate = 1; candidate <= vehicle.capacity; candidate++) {
    if (!occupied.has(`${vehicle.prefix}-${String(candidate).padStart(2, "0")}`)) {
      spotNumber = candidate;
      break;
    }
  }
  if (!spotNumber) {
    error.textContent = `The ${vehicle.label.toLowerCase()} parking area is full.`;
    return;
  }

  const now = Date.now();
  const suffix = (globalThis.crypto?.randomUUID?.() || `${now}-${Math.random()}`).replace(/[^A-Fa-f0-9]/g, "").slice(0, 8).toUpperCase();
  const record = {
    id: `${now}-${Math.random().toString(16).slice(2, 8)}`,
    ticketID: `PL-${suffix}`,
    plate,
    type,
    spot: `${vehicle.prefix}-${String(spotNumber).padStart(2, "0")}`,
    entryDate: now,
    exitDate: null,
    amountPaid: null,
    paymentMethod: null
  };
  state.records.push(record);
  persist();
  render();
  $("#checkInDialog").close();
  $("#ticketDetails").innerHTML = ticketDetails(record);
  $("#ticketDialog").showModal();
}

function ticketDetails(record) {
  return `<div class="ticket-line"><span>Ticket ID</span><strong>${escapeHTML(record.ticketID)}</strong></div>
    <div class="ticket-line"><span>Registration</span><strong>${escapeHTML(record.plate)}</strong></div>
    <div class="ticket-line"><span>Vehicle</span><strong>${VEHICLES[record.type].label}</strong></div>
    <div class="ticket-line"><span>Assigned space</span><strong>${escapeHTML(record.spot)}</strong></div>
    <div class="ticket-line"><span>Entry time</span><strong>${formatDate(record.entryDate, { dateStyle: "medium", timeStyle: "short" })}</strong></div>`;
}

function openCheckout(recordId) {
  const record = activeRecords().find(item => item.id === recordId);
  if (!record) {
    showNotice("Ticket not found", "Refresh the active vehicle list and try again.");
    return;
  }
  checkoutRecordId = record.id;
  const estimate = billFor(record);
  $("#checkoutDetails").innerHTML = ticketDetails(record);
  $("#billHours").textContent = `${estimate.hours} hour${estimate.hours === 1 ? "" : "s"}`;
  $("#billRate").textContent = `${money(Number(state.rates[record.type]))} / started hour`;
  $("#billTotal").textContent = money(estimate.amount);
  $("#checkoutError").textContent = "";
  $("#checkoutDialog").showModal();
}

function recordExit() {
  const record = state.records.find(item => item.id === checkoutRecordId && !item.exitDate);
  if (!record) {
    $("#checkoutError").textContent = "This ticket is no longer active. Refresh the list.";
    return;
  }
  const amount = billFor(record).amount;
  record.exitDate = Date.now();
  record.amountPaid = amount;
  record.paymentMethod = $("#paymentInput").value.toUpperCase();
  persist();
  $("#checkoutDialog").close();
  checkoutRecordId = null;
  render();
  showNotice("Checkout recorded", `${record.plate} exited.\nRecorded amount: ${money(amount)}\nMethod: ${record.paymentMethod}`);
}

function handleClick(event) {
  const tab = event.target.closest("[data-tab]");
  if (tab) {
    changePage(tab.dataset.tab);
    return;
  }
  const go = event.target.closest("[data-go]");
  if (go) {
    changePage(go.dataset.go);
    return;
  }
  const close = event.target.closest("[data-close]");
  if (close) {
    document.getElementById(close.dataset.close).close();
    return;
  }
  const checkout = event.target.closest("[data-checkout]");
  if (checkout) {
    openCheckout(checkout.dataset.checkout);
    return;
  }
  const filter = event.target.closest("[data-filter]");
  if (filter) {
    activeFilter = filter.dataset.filter;
    document.querySelectorAll(".filter-chip").forEach(button => button.classList.toggle("selected", button === filter));
    renderVehicles();
    return;
  }
  const rateButton = event.target.closest("[data-rate]");
  if (rateButton) {
    const type = rateButton.dataset.rate;
    state.rates[type] = Math.max(5, Number(state.rates[type]) + Number(rateButton.dataset.delta));
    persist();
    render();
    return;
  }
  const themeButton = event.target.closest("[data-theme]");
  if (themeButton) {
    state.theme = themeButton.dataset.theme;
    persist();
    render();
  }
}

document.addEventListener("click", handleClick);
$("#overviewCheckIn").addEventListener("click", openCheckIn);
$("#mainCheckIn").addEventListener("click", openCheckIn);
$("#vehiclesCheckIn").addEventListener("click", openCheckIn);
$("#typeInput").addEventListener("change", updateCheckInAvailability);
$("#issueTicket").addEventListener("click", issueTicket);
$("#recordExit").addEventListener("click", recordExit);
$("#vehicleSearch").addEventListener("input", renderVehicles);
$("#historySearch").addEventListener("input", renderHistory);
$("#clearHistory").addEventListener("click", () => {
  if (completedRecords().length && window.confirm("Clear all completed visit history? Active parking tickets will remain.")) {
    state.records = activeRecords();
    persist();
    render();
  }
});

render();
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {
    showNotice("Offline mode unavailable", "The game still works online, but this browser did not enable offline support.");
  }));
}
