import { createClient } from "https://esm.sh/@supabase/supabase-js@2.81.1";

const supabase = createClient(
  "https://fgkkzxfaxgkkcbkwbamx.supabase.co",
  "sb_publishable_ImuiMjql4SAceGSyvvgeww_YPC9X4I_",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: window.sessionStorage?.getItem("bjverify-admin-impersonation") === "1" ? "bjverify-admin-impersonation-auth-token" : undefined } }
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

const { data: { session }, error: sessionError } = await supabase.auth.getSession();
const isAdmin = String(session?.user?.app_metadata?.role || "").toLowerCase() === "admin";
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
  $("#admin-status")?.addEventListener("change", renderBusinessMetrics);
  $("#admin-service")?.addEventListener("change", renderBusinessMetrics);
}

async function loadOverview() {
  const button = $("#admin-refresh");
  if (button) { button.disabled = true; button.textContent = "Refreshing…"; }
  try {
    const { data, error } = await supabase.functions.invoke("admin-dashboard", { body: { action: "overview" } });
    if (error || !data?.success) throw new Error(data?.error || error?.message || "Could not load live dashboard data.");
    allSmsOrders = Array.isArray(data.orders) ? data.orders : [];
    dashboardEndpointAvailable = true;
    const metrics = data.metrics || {};
    const fmt = value => Number(value || 0).toLocaleString("en-NG");
    setText("#stat-customers", fmt(metrics.total_customers ?? data.customers_count));
    setText("#stat-customer-total", fmt(metrics.total_customers ?? data.customers_count));
    setText("#stat-deposits", money(metrics.total_deposits_kobo || 0));
    setText("#stat-deposit-count", fmt(metrics.verified_deposits || 0) + " verified deposits");
    setText("#stat-verified", fmt(metrics.verified_customers || 0));
    setText("#stat-unverified", fmt(metrics.unverified_customers || 0));
    setText("#stat-with-deposits", fmt(metrics.customers_with_deposits || 0));
    setText("#stat-without-deposits", fmt(metrics.customers_without_deposits || 0));
    setText("#stat-users", fmt(metrics.total_users ?? metrics.total_customers ?? data.customers_count));
    setText("#stat-wallet-balance", money(metrics.wallet_balance_kobo || 0));
    setText("#stat-total-orders", fmt(metrics.total_orders ?? allSmsOrders.length));
    setText("#stat-transactions", fmt(metrics.total_transactions || 0));
    const note = $("#admin-data-note");
    if (note) {
      note.hidden = !data.orders_truncated;
      note.textContent = data.orders_truncated ? "Only the latest 50,000 orders are included in this view. Contact support for a full historical export." : "";
    }
    const orderLabel = $("#stat-orders-label");
    if (orderLabel) orderLabel.textContent = "Total number orders";
    const serviceSelect = $("#admin-service");
    if (serviceSelect) {
      const selected = serviceSelect.value || "all";
      const names = [...new Set(allSmsOrders.map(order => String(order.service_name || "").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
      serviceSelect.replaceChildren();
      const all = document.createElement("option"); all.value = "all"; all.textContent = "All services"; serviceSelect.append(all);
      for (const name of names) { const option = document.createElement("option"); option.value = name; option.textContent = name; serviceSelect.append(option); }
      serviceSelect.value = names.includes(selected) ? selected : "all";
    }
    setText("#stat-customers", Number(data.customers_count || 0).toLocaleString("en-NG"));
    setText("#stat-customer-total", fmt(metrics.total_customers ?? data.customers_count));
    setText("#stat-order-total", fmt(metrics.total_orders ?? allSmsOrders.length));
    const errorNode = $("#admin-error");
    if (errorNode) { errorNode.hidden = true; errorNode.textContent = ""; }
    setText("#admin-updated", "Updated " + new Date(data.generated_at || Date.now()).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" }));
    renderBusinessMetrics();
  } catch (error) {
    showError(error instanceof Error ? error.message : "Could not load live dashboard data.");
  } finally {
    if (button) { button.disabled = false; button.textContent = "↻ Refresh dashboard"; }
  }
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

function normalizedStatus(order) {
  const value = String(order.status || "").toLowerCase();
  if (["received","completed","success","successful"].includes(value)) return "completed";
  if (["failed","failure","error"].includes(value)) return "failed";
  if (["cancelled","canceled","refunded"].includes(value)) return "cancelled";
  return value || "other";
}

function renderBusinessMetrics() {
  const rows = selectedPeriodOrders();
  if (!rows) {
    for (const id of ["#stat-sales","#stat-orders","#stat-aov","#stat-profit"]) setText(id, "Select dates");
    return;
  }
  const status = $("#admin-status")?.value || "completed";
  const service = $("#admin-service")?.value || "all";
  const filtered = rows.filter(order =>
    (status === "all" || normalizedStatus(order) === status) &&
    (service === "all" || String(order.service_name || "") === service)
  );
  const completed = filtered.filter(order => normalizedStatus(order) === "completed");
  const salesKobo = completed.reduce((sum, order) => sum + Number(order.customer_price_kobo || 0), 0);
  const withCost = completed.filter(order => order.provider_cost_kobo !== null && order.provider_cost_kobo !== undefined && Number.isFinite(Number(order.provider_cost_kobo)));
  const profitKobo = withCost.reduce((sum, order) => sum + Number(order.customer_price_kobo || 0) - Number(order.provider_cost_kobo || 0), 0);
  setText("#stat-sales", money(salesKobo));
  setText("#stat-orders", filtered.length.toLocaleString("en-NG"));
  setText("#stat-orders-label", status === "all" ? "Orders" : status.charAt(0).toUpperCase()+status.slice(1)+" orders");
  setText("#stat-aov", completed.length ? money(salesKobo / completed.length) : money(0));
  setText("#stat-profit", dashboardEndpointAvailable ? (withCost.length ? money(profitKobo) : money(0)) : "Pending deploy");
  const allCompleted = allSmsOrders.filter(order => normalizedStatus(order) === "completed");
  const allSales = allCompleted.reduce((sum, order) => sum + Number(order.customer_price_kobo || 0), 0);
  setText("#stat-all-sales", money(allSales));
  setText("#stat-all-orders", allCompleted.length.toLocaleString("en-NG"));
}

$("#admin-refresh")?.addEventListener("click", loadOverview);
$("#admin-refresh-sales")?.addEventListener("click", loadOverview);
