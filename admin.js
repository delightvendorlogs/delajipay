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
}

async function loadOverview() {
  const button = $("#admin-refresh");
  if (button) { button.disabled = true; button.textContent = "Refreshing…"; }
  try {
    const { data, error } = await supabase.functions.invoke("admin-dashboard", { body: { action: "overview" } });
    if (error || !data?.success) throw new Error(data?.error || error?.message || "Could not load live dashboard data.");
    allSmsOrders = Array.isArray(data.orders) ? data.orders : [];
    dashboardEndpointAvailable = true;
    setText("#stat-customers", Number(data.customers_count || 0).toLocaleString("en-NG"));
    const note = $("#admin-data-note");
    if (note) {
      note.hidden = !data.orders_truncated;
      note.textContent = data.orders_truncated ? "Only the latest 50,000 orders are included in this view. Contact support for a full historical export." : "";
    }
    const orderLabel = $("#stat-orders-label");
    if (orderLabel) orderLabel.textContent = "Total number orders";
    const serviceList = $("#admin-services");
    if (serviceList) {
      serviceList.replaceChildren();
      const config = data.sms_board_config || {};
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
      for (const row of data.ledger || []) {
        const item = document.createElement("article"); item.className = "activity-row";
        const detail = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = row.description || (row.entry_type === "credit" ? "Wallet credit" : "Wallet activity");
        const meta = document.createElement("small");
        meta.textContent = new Date(row.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) + " · " + row.status;
        detail.append(title, meta);
        const amount = document.createElement("b");
        amount.textContent = (row.entry_type === "debit" ? "−" : "+") + money(row.amount_kobo);
        item.append(detail, amount); activity.append(item);
      }
      if (!data.ledger?.length) activity.textContent = "No wallet activity has been recorded yet.";
    }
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
