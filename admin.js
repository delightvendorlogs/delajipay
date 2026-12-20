import { createClient } from "https://esm.sh/@supabase/supabase-js@2.81.1";

const supabase = createClient(
  "https://fgkkzxfaxgkkcbkwbamx.supabase.co",
  "sb_publishable_ImuiMjql4SAceGSyvvgeww_YPC9X4I_",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);

const $ = (selector) => document.querySelector(selector);
const money = (kobo) => new Intl.NumberFormat("en-NG", {
  style: "currency", currency: "NGN", maximumFractionDigits: 2
}).format(Number(kobo || 0) / 100);
const setText = (selector, value) => { const node = $(selector); if (node) node.textContent = value; };
const showError = (message) => {
  const node = $("#admin-error");
  if (node) { node.hidden = false; node.textContent = message; }
};
let allSmsOrders = [];
let dashboardEndpointAvailable = false;

let { data: { session }, error: sessionError } = await supabase.auth.getSession();
if (session) {
  const refreshed = await supabase.auth.refreshSession();
  if (!refreshed.error && refreshed.data?.session) session = refreshed.data.session;
  else if (refreshed.error) session = null;
}
let isAdmin = session?.user?.app_metadata?.role === "admin";
if (session && !isAdmin) {
  try {
    const { data, error } = await supabase.from("admin_users").select("user_id").eq("user_id", session.user.id).maybeSingle();
    if (!error && data) isAdmin = true;
  } catch {}
}
if (sessionError || !session) {
  window.location.replace("login.html?next=admin.html");
} else if (!isAdmin) {
  window.location.replace("dashboard.html");
} else {
  setText("#admin-user", session.user.email || "Administrator");
  await loadOverview();
  $("#admin-period")?.addEventListener("change", () => {
    const custom = $("#admin-custom-dates");
    if (custom) custom.hidden = $("#admin-period").value !== "custom";
    renderBusinessMetrics();
  });
  $("#admin-start-date")?.addEventListener("change", renderBusinessMetrics);
  $("#admin-end-date")?.addEventListener("change", renderBusinessMetrics);
}

async function loadOverview() {
  const button = $("#admin-refresh");
  if (button) { button.disabled = true; button.textContent = "Refreshing…"; }
  const [profiles, ledger, smsOrders, board] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("wallet_ledger").select("id,entry_type,amount_kobo,description,status,created_at").order("created_at", { ascending: false }).limit(12),
    supabase.functions.invoke("sparkle-sms-orders", { body: { action: "admin-dashboard" } }),
    supabase.from("platform_settings").select("sms_board_config").eq("singleton", true).maybeSingle()
  ]);
  const failures = [profiles, ledger, smsOrders, board].filter(result => result.error);
  if (failures.length) showError("Some dashboard information could not be loaded. Check administrator access and database permissions, then refresh.");
  else { const node = $("#admin-error"); if (node) { node.hidden = true; node.textContent = ""; } }

  let orderResponse = smsOrders;
  dashboardEndpointAvailable = !orderResponse.error && orderResponse.data?.success === true && Array.isArray(orderResponse.data.orders);
  if (!dashboardEndpointAvailable) {
    orderResponse = await supabase.functions.invoke("sparkle-sms-orders", { body: { action: "admin-orders" } });
  }
  if (orderResponse.error || orderResponse.data?.success === false) {
    showError(orderResponse.data?.error || orderResponse.error?.message || "Could not load SMS order data.");
    allSmsOrders = [];
  } else {
    allSmsOrders = Array.isArray(orderResponse.data?.orders) ? orderResponse.data.orders : [];
  }
  const note = $("#admin-data-note");
  const orderLabel = $("#stat-orders-label");
  if (note) {
    note.hidden = dashboardEndpointAvailable;
    note.textContent = dashboardEndpointAvailable ? "" : "Temporary data limit: the secure existing SMS Orders endpoint returns the latest 200 orders and does not include provider-cost fields. Full date-range sales and profit reporting will be available after the new dashboard endpoint is deployed to Supabase.";
  }
  if (orderLabel) orderLabel.textContent = dashboardEndpointAvailable ? "Total number orders" : "Orders loaded · latest 200";
  setText("#stat-customers", profiles.count == null ? "—" : profiles.count.toLocaleString("en-NG"));
  renderBusinessMetrics();

  const serviceList = $("#admin-services");
  if (serviceList) {
    serviceList.replaceChildren();
    const config = board.data?.sms_board_config || {};
    const server1 = config.servers?.server1?.enabled !== false;
    const server2 = config.servers?.server2?.enabled !== false;
    const routes = [
      { name: "USA tab · TestVerified", detail: "Dedicated USA catalogue · separate from All Countries", enabled: true, statusLabel: "Fixed route" },
      { name: "All Countries · Server 1", detail: "VirtualSMS international · FetchSMS for USA", enabled: server1 },
      { name: "All Countries · Server 2", detail: "SMSBower pool inventory", enabled: server2 }
    ];
    for (const route of routes) {
      const item = document.createElement("div"); item.className = "admin-service-row";
      const detail = document.createElement("div");
      const name = document.createElement("strong"); name.textContent = route.name;
      const meta = document.createElement("small"); meta.textContent = route.detail;
      detail.append(name, meta);
      const status = document.createElement("span"); status.className = "pill " + (route.enabled ? "active" : "inactive"); status.textContent = route.statusLabel || (route.enabled ? "Enabled" : "Disabled");
      item.append(detail, status); serviceList.append(item);
    }
  }

  const activity = $("#admin-activity");
  if (activity) {
    activity.replaceChildren();
    for (const row of ledger.data || []) {
      const item = document.createElement("article");
      item.className = "activity-row";
      const detail = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = row.description || (row.entry_type === "credit" ? "Wallet credit" : "Wallet activity");
      const meta = document.createElement("small");
      meta.textContent = new Date(row.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) + " · " + row.status;
      detail.append(title, meta);
      const amount = document.createElement("b");
      amount.textContent = (row.entry_type === "debit" ? "−" : "+") + money(row.amount_kobo);
      item.append(detail, amount);
      activity.append(item);
    }
    if (!ledger.data?.length) activity.textContent = "No wallet activity has been recorded yet.";
  }
  setText("#admin-updated", "Updated " + new Date().toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" }));
  if (button) { button.disabled = false; button.textContent = "↻ Refresh dashboard"; }
}

function selectedPeriodOrders() {
  const period = $("#admin-period")?.value || "today";
  const now = new Date();
  let start = null, end = null;
  if (period === "today") {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  } else if (period === "last7") {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  } else if (period === "last30") {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  } else if (period === "year") {
    start = new Date(now.getFullYear(), 0, 1);
    end = new Date(now.getFullYear() + 1, 0, 1);
  } else if (period === "custom") {
    const from = $("#admin-start-date")?.value;
    const to = $("#admin-end-date")?.value;
    if (!from || !to) return null;
    start = new Date(from + "T00:00:00");
    end = new Date(to + "T00:00:00");
    end.setDate(end.getDate() + 1);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) return null;
  }
  return allSmsOrders.filter(order => {
    const created = new Date(order.created_at);
    return !Number.isNaN(created.getTime()) && (!start || created >= start) && (!end || created < end);
  });
}

function renderBusinessMetrics() {
  const rows = selectedPeriodOrders();
  if (!rows) {
    for (const id of ["#stat-sales","#stat-orders","#stat-aov","#stat-profit","#stat-missing-cost","#stat-pending"]) setText(id, "Select dates");
    return;
  }
  const completed = rows.filter(order => ["received","completed","success","successful"].includes(String(order.status || "").toLowerCase()));
  const pending = rows.filter(order => ["waiting","creating","unknown","pending","processing","initiated"].includes(String(order.status || "").toLowerCase()));
  const salesKobo = completed.reduce((sum, order) => sum + Number(order.customer_price_kobo || 0), 0);
  const withCost = completed.filter(order => order.provider_cost_kobo !== null && order.provider_cost_kobo !== undefined && Number.isFinite(Number(order.provider_cost_kobo)));
  const profitKobo = withCost.reduce((sum, order) => sum + Number(order.customer_price_kobo || 0) - Number(order.provider_cost_kobo || 0), 0);
  const missingCost = completed.length - withCost.length;
  setText("#stat-sales", money(salesKobo));
  setText("#stat-orders", rows.length.toLocaleString("en-NG"));
  setText("#stat-aov", completed.length ? money(salesKobo / completed.length) : money(0));
  setText("#stat-profit", dashboardEndpointAvailable ? (withCost.length ? money(profitKobo) : "—") : "Pending deploy");
  setText("#stat-missing-cost", dashboardEndpointAvailable ? missingCost.toLocaleString("en-NG") : "—");
  setText("#stat-pending", pending.length.toLocaleString("en-NG"));
}

$("#admin-refresh")?.addEventListener("click", loadOverview);
