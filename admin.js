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
    let activityUsers = [], activityUsersError = null;
    try { for (let from = 0; ; from += 1000) { const { data: batch, error } = await supabase.rpc("admin_customer_activity").range(from, from + 999); if (error) throw error; const page = Array.isArray(batch) ? batch : []; activityUsers.push(...page); if (page.length < 1000) break; } } catch (error) { activityUsersError = error; }
    const registeredUserCount = !activityUsersError ? activityUsers.length : Number(metrics.total_customers ?? data.customers_count ?? 0);
    const fmt = value => Number(value || 0).toLocaleString("en-NG");
    setText("#stat-customers", fmt(registeredUserCount));
    setText("#stat-customer-total", fmt(registeredUserCount));
    setText("#stat-deposits", money(metrics.total_deposits_kobo || 0));
    setText("#stat-deposit-count", fmt(metrics.verified_deposits || 0) + " verified deposits");
    setText("#stat-verified", fmt(metrics.verified_customers || 0));
    setText("#stat-unverified", fmt(metrics.unverified_customers || 0));
    setText("#stat-with-deposits", fmt(metrics.customers_with_deposits || 0));
    setText("#stat-without-deposits", fmt(metrics.customers_without_deposits || 0));
    setText("#stat-users", fmt(registeredUserCount));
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
    setText("#stat-customers", fmt(registeredUserCount));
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

 
/* Customer Activities — BojexSim */
(function(){
 const mount=()=>{
  const anchor=document.querySelector("#salesOverviewPanel")||document.querySelector(".admin-overview-tools")||document.querySelector("main");
  if(!anchor||document.getElementById("customerActivityPanel"))return;
  const panel=document.createElement("section");panel.id="customerActivityPanel";panel.className="admin-panel";
  panel.innerHTML='<div class="admin-panel-head"><div><h2>Customer Activities</h2><p>Registered customers, recent activity and top virtual-number purchasers.</p></div><button class="admin-button primary" id="caRefresh" type="button">Refresh</button></div><div class="ca-tools"><label>Period<select id="caPeriod"><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="last7">Last 7 days</option><option value="last30" selected>Last 30 days</option><option value="month">This month</option><option value="year">This year</option><option value="all">All time</option><option value="custom">Custom dates</option></select></label><label id="caFromWrap" hidden>From<input id="caFrom" type="date"></label><label id="caToWrap" hidden>To<input id="caTo" type="date"></label><label>Search customer<input id="caSearch" type="search" placeholder="Name or email"></label></div><div class="ca-metrics"><article><small>Registered users</small><strong id="caRegistered">—</strong></article><article><small>Active today</small><strong id="caToday">—</strong></article><article><small>Active this week</small><strong id="caWeek">—</strong></article><article><small>Active this month</small><strong id="caMonth">—</strong></article></div><h3 class="ca-heading">Top purchasers</h3><div class="ca-table-wrap"><table><thead><tr><th>Customer</th><th>Completed orders</th><th>Total spent</th><th>Last active</th></tr></thead><tbody id="caTop"><tr><td colspan="4">Loading…</td></tr></tbody></table></div><button type="button" id="caTopToggle" hidden>See all</button><h3 class="ca-heading">Customer activity</h3><div class="ca-table-wrap"><table><thead><tr><th>Customer</th><th>Registered</th><th>Last active</th><th>Orders</th><th>Purchases</th><th>Total spent</th></tr></thead><tbody id="caRows"><tr><td colspan="6">Loading…</td></tr></tbody></table></div><button type="button" id="caRowsToggle" hidden>See all</button><p class="ca-note">Last active is updated on signed-in customer visits from now on and also includes the latest recorded order. Older visits cannot be reconstructed.</p>';
  const style=document.createElement("style");style.textContent='#customerActivityPanel{margin:18px 0;padding:16px;overflow:hidden}#customerActivityPanel .ca-tools{display:grid;grid-template-columns:1fr 2fr;gap:10px;margin:12px 0}#customerActivityPanel label{display:grid;gap:5px;font-size:11px;font-weight:800;color:#526b82}#customerActivityPanel input,#customerActivityPanel select{width:100%;min-height:40px;padding:8px 10px;border:1px solid #cbdff0;border-radius:9px;background:#fff;color:#173b5c}#customerActivityPanel .ca-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0 18px}#customerActivityPanel .ca-metrics article{padding:13px;border:1px solid #dbe8f4;border-radius:11px;background:#f6faff}#customerActivityPanel .ca-metrics small{display:block;color:#71869c;font-size:10px;font-weight:750}#customerActivityPanel .ca-metrics strong{display:block;margin-top:6px;color:#1677ff;font-size:22px}#customerActivityPanel .ca-heading{margin:17px 0 8px;font-size:14px;color:#173b5c}#customerActivityPanel .ca-table-wrap{overflow-x:auto}#customerActivityPanel table{width:100%;min-width:600px;border-collapse:collapse}#customerActivityPanel th,#customerActivityPanel td{padding:10px;border-bottom:1px solid #e1ebf4;text-align:left;font-size:11px;white-space:nowrap}#customerActivityPanel th{background:#f2f7fc;color:#59738b}#customerActivityPanel td:first-child{font-weight:750}#customerActivityPanel .ca-note{margin-top:12px;color:#71869c;font-size:10px;line-height:1.5}@media(max-width:650px){#customerActivityPanel .ca-tools{grid-template-columns:1fr}#customerActivityPanel .ca-metrics{grid-template-columns:1fr 1fr}}';
  style.textContent += '#customerActivityPanel [hidden]{display:none!important}';document.head.append(style);anchor.insertAdjacentElement("afterend",panel);
  let rows=[],currentTop=[],currentActivity=[];const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const fmt=n=>Number(n||0).toLocaleString("en-NG"),money=n=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(n||0)/100),date=v=>v?new Date(v).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"}):"Never";
  const within=(v,a,b)=>v&&new Date(v)>=a&&new Date(v)<=b;
  function render(){const q=$("caSearch").value.toLowerCase().trim(),filtered=rows.filter(x=>!q||String(x.full_name||"").toLowerCase().includes(q)||String(x.email||"").toLowerCase().includes(q));const now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate()),week=new Date(today),month=new Date(today);week.setDate(week.getDate()-6);month.setDate(month.getDate()-29);const p=$("caPeriod").value;let start=new Date(today),end=new Date(now);if(p==="yesterday"){start.setDate(start.getDate()-1);end=new Date(start);end.setDate(end.getDate()+1)}else if(p==="last7")start=week;else if(p==="last30")start=month;else if(p==="month")start=new Date(now.getFullYear(),now.getMonth(),1);else if(p==="year")start=new Date(now.getFullYear(),0,1);else if(p==="all")start=new Date(0);else if(p==="custom"){if(!$("caFrom").value||!$("caTo").value){$("caRegistered").textContent="—";$("caTop").innerHTML='<tr><td colspan="4">Choose both dates to view this period.</td></tr>';$("caRows").innerHTML='<tr><td colspan="6">Choose both dates to view this period.</td></tr>';return}start=new Date($("caFrom").value+"T00:00:00");end=new Date($("caTo").value+"T23:59:59.999")}else end=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);$("caRegistered").textContent=fmt(rows.filter(x=>within(x.registered_at,start,end)).length);$("caToday").textContent=fmt(rows.filter(x=>within(x.last_active_at,today,now)).length);$("caWeek").textContent=fmt(rows.filter(x=>within(x.last_active_at,week,now)).length);$("caMonth").textContent=fmt(rows.filter(x=>within(x.last_active_at,month,now)).length);const visible=filtered.filter(x=>within(x.last_active_at,start,end)||within(x.registered_at,start,end));const top=[...visible].sort((a,b)=>Number(b.purchase_count||0)-Number(a.purchase_count||0)||Number(b.total_spent||0)-Number(a.total_spent||0));currentTop=top;$("caTop").innerHTML=top.slice(0,5).length?top.slice(0,5).map(x=>'<tr><td>'+esc(x.full_name||x.email||"Customer")+'</td><td>'+fmt(x.purchase_count)+'</td><td>'+money(x.total_spent)+'</td><td>'+esc(date(x.last_active_at))+'</td></tr>').join(""):'<tr><td colspan="4">No purchases found.</td></tr>';$("caTopToggle").hidden=top.length<=5;const ordered=visible.sort((a,b)=>new Date(b.last_active_at||b.registered_at)-new Date(a.last_active_at||a.registered_at));currentActivity=ordered;$("caRows").innerHTML=ordered.slice(0,5).length?ordered.slice(0,5).map(x=>'<tr><td>'+esc(x.full_name||"Customer")+'<br>'+esc(x.email||"")+'</td><td>'+esc(date(x.registered_at))+'</td><td>'+esc(date(x.last_active_at))+'</td><td>'+fmt(x.activity_count)+'</td><td>'+fmt(x.purchase_count)+'</td><td>'+money(x.total_spent)+'</td></tr>').join(""):'<tr><td colspan="6">No customers found.</td></tr>';$("caRowsToggle").hidden=ordered.length<=5;$("caRowsToggle").textContent= "See all" }

  function openActivityFullView(title,headers,bodyRows){
    const old=document.getElementById("caFullView");if(old)old.remove();
    const view=document.createElement("section");view.id="caFullView";
    view.style.cssText="position:fixed;inset:0;z-index:2147483000;background:var(--page-bg,var(--bg,#f5f7fb));color:var(--text,#172033);overflow:auto;padding:18px;box-sizing:border-box";
    view.innerHTML='<div style="max-width:1200px;margin:0 auto"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;position:sticky;top:0;background:inherit;padding:8px 0 16px;z-index:2"><div><h2 style="margin:0;font-size:20px">'+esc(title)+'</h2><p style="margin:5px 0 0;color:var(--muted,#718096);font-size:12px">Complete list for the selected period and search.</p></div><button type="button" id="caFullBack" style="border:0;border-radius:9px;padding:10px 16px;background:var(--blue,#1677ff);color:white;font-weight:700;cursor:pointer">← Back to Dashboard</button></div><div style="overflow-x:auto;background:var(--white,#fff);border:1px solid var(--border,#e5eaf1);border-radius:12px"><table style="width:100%;min-width:620px;border-collapse:collapse"><thead>'+headers+'</thead><tbody>'+(bodyRows||'<tr><td style="padding:16px">No records found.</td></tr>')+'</tbody></table></div></div>';
    document.body.appendChild(view);view.querySelector("#caFullBack").addEventListener("click",()=>view.remove());
  }
  async function load(){try{const allRows=[];for(let from=0;;from+=1000){const {data,error}=await supabase.rpc("admin_customer_activity").range(from,from+999);if(error)throw error;const batch=Array.isArray(data)?data:[];allRows.push(...batch);if(batch.length<1000)break;}rows=allRows;render()}catch(e){$("caRows").innerHTML='<tr><td colspan="6">Unable to load: '+esc(e.message)+'</td></tr>'}}
  $("caTopToggle").addEventListener("click",()=>openActivityFullView("Top purchasers","<tr><th>Customer</th><th>Completed orders</th><th>Total spent</th><th>Last active</th></tr>",currentTop.map(x=>"<tr><td>"+esc(x.full_name||x.email||"Customer")+"</td><td>"+fmt(x.purchase_count)+"</td><td>"+money(x.total_spent)+"</td><td>"+esc(date(x.last_active_at))+"</td></tr>").join("")));$("caRowsToggle").addEventListener("click",()=>openActivityFullView("Customer activity","<tr><th>Customer</th><th>Registered</th><th>Last active</th><th>Orders</th><th>Purchases</th><th>Total spent</th></tr>",currentActivity.map(x=>"<tr><td>"+esc(x.full_name||"Customer")+"<br>"+esc(x.email||"")+"</td><td>"+esc(date(x.registered_at))+"</td><td>"+esc(date(x.last_active_at))+"</td><td>"+fmt(x.activity_count)+"</td><td>"+fmt(x.purchase_count)+"</td><td>"+money(x.total_spent)+"</td></tr>").join("")));$("caRefresh").addEventListener("click",load);$("caSearch").addEventListener("input",()=>{render()});$("caPeriod").addEventListener("change",()=>{const custom=$("caPeriod").value==="custom";$("caFromWrap").hidden=!custom;$("caToWrap").hidden=!custom;render()});$("caFrom").addEventListener("change",()=>{render()});$("caTo").addEventListener("change",()=>{render()});load();
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount);else mount();
})();
