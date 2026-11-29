import { createClient } from "https://esm.sh/@supabase/supabase-js@2.81.1";
const supabase=createClient("https://fgkkzxfaxgkkcbkwbamx.supabase.co","sb_publishable_ImuiMjql4SAceGSyvvgeww_YPC9X4I_",{auth:{persistSession:true,autoRefreshToken:true,storageKey:window.sessionStorage?.getItem("bjverify-admin-impersonation")==="1"?"bjverify-admin-impersonation-auth-token":undefined}});
const money=k=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",minimumFractionDigits:2}).format(Number(k||0)/100);
const date=v=>v?new Date(v).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"}):"—";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ledgerBox=document.querySelector("#wallet-ledger"),transactionBox=document.querySelector("[data-transactions-list]");
const search=document.querySelector("#transaction-search"),filter=document.querySelector("#transaction-filter");
let entries=[];
function paint(){
 const box=ledgerBox||transactionBox;if(!box)return;
 const q=(search?.value||"").trim().toLowerCase(),kind=filter?.value||"all";
 const rows=entries.filter(x=>(kind==="all"||x.kind===kind)&&(!q||(x.title+" "+x.detail+" "+x.reference).toLowerCase().includes(q)));
 box.replaceChildren();
 if(!rows.length){box.className="empty";box.textContent=entries.length?"No activity matches your search.":"No wallet activity yet. Funding and purchases will appear here.";return;}
 box.className="wallet-activity-list";
 for(const item of rows){
  const card=document.createElement("article");card.className="wallet-activity-item";
  const info=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("small"),stamp=document.createElement("small");
  title.textContent=item.title;detail.textContent=item.detail||item.reference||"Wallet activity";stamp.textContent=date(item.created_at);
  info.append(title,detail,stamp);
  const amount=document.createElement("b");amount.className="wallet-activity-amount "+(item.kind==="credit"?"in":"out");amount.textContent=(item.direction==="credit"?"+":"−")+money(item.amount_kobo);amount.classList.toggle("in",item.direction==="credit");amount.classList.toggle("out",item.direction!=="credit");
  card.append(info,amount);box.append(card);
 }
}
async function load(){
 const {data:{user},error:userError}=await supabase.auth.getUser();
 if(userError)throw userError;if(!user){location.replace("login.html?next="+encodeURIComponent(location.pathname.split("/").pop()));return;}
 const [ledger,funding,sms,services]=await Promise.all([
  supabase.from("wallet_ledger").select("id,entry_type,amount_kobo,reference,description,status,related_entry_id,metadata,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1000),
  supabase.from("funding_transactions").select("id,amount_kobo,gateway,gateway_reference,status,credited_ledger_id,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(500),
  supabase.from("sparkle_sms_orders").select("id,service_name,country_name,phone_number,customer_price_kobo,status,debit_ledger_id,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(500),
  supabase.from("service_orders").select("id,service_code,amount_kobo,status,recipient,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(500)
 ]);
 for(const r of [ledger,funding,sms,services])if(r.error)throw r.error;
 const rows=ledger.data||[],ledgerIds=new Set(rows.map(x=>x.id)),ledgerById=new Map(rows.map(x=>[x.id,x])),combined=[];
 for(const x of rows){
  const reversal=x.entry_type==="reversal",original=reversal?ledgerById.get(x.related_entry_id):null;
  const direction=reversal?(original?.entry_type==="debit"?"credit":"debit"):x.entry_type;
  combined.push({id:x.id,kind:reversal?"reversal":x.entry_type==="credit"?"credit":"debit",direction,title:reversal?"Wallet reversal":x.entry_type==="credit"?"Wallet credit":"Wallet debit",detail:x.description||x.reference||"Wallet ledger entry",reference:x.reference||"",amount_kobo:x.amount_kobo,created_at:x.created_at,status:x.status});
 }
 for(const x of funding.data||[]){
  if(x.credited_ledger_id&&ledgerIds.has(x.credited_ledger_id))continue;
  if(String(x.status||"").toLowerCase()==="success"||String(x.status||"").toLowerCase()==="successful")continue;
  combined.push({id:"fund-"+x.id,kind:"credit",direction:"credit",title:"Wallet funding · "+(x.gateway||"Payment gateway"),detail:""+(x.gateway_reference||x.status||"Funding pending"),reference:x.gateway_reference||"",amount_kobo:x.amount_kobo,created_at:x.created_at,status:x.status});
 }
 for(const x of sms.data||[]){
  if(x.debit_ledger_id&&ledgerIds.has(x.debit_ledger_id))continue;
  combined.push({id:"sms-"+x.id,kind:"debit",direction:"debit",title:(x.service_name||"Virtual number")+" · "+(x.country_name||"SMS number"),detail:(x.phone_number||"Number pending")+" · "+x.status,reference:x.id,amount_kobo:x.customer_price_kobo,created_at:x.created_at});
 }
 for(const x of services.data||[]){
  const hasMatching=rows.some(l=>l.entry_type==="debit"&&(l.reference===x.id||l.metadata?.service_order_id===x.id));
  if(hasMatching)continue;
  const recipient=typeof x.recipient==="string"?x.recipient:JSON.stringify(x.recipient||{});
  combined.push({id:"service-"+x.id,kind:"debit",direction:"debit",title:"Service purchase · "+(x.service_code||"Service"),detail:recipient+" · "+x.status,reference:x.id,amount_kobo:x.amount_kobo,created_at:x.created_at});
 }
 entries=combined.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 paint();
}
search?.addEventListener("input",paint);filter?.addEventListener("change",paint);
const style=document.createElement("style");style.textContent=".wallet-activity-list{display:grid;gap:0}.wallet-activity-item{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:14px 0;border-bottom:1px solid var(--line,#29415d)}.wallet-activity-item strong,.wallet-activity-item small{display:block}.wallet-activity-item strong{font-size:13px}.wallet-activity-item small{font-size:11px;color:var(--muted,#91a6c0);margin-top:4px;overflow-wrap:anywhere}.wallet-activity-amount{white-space:nowrap;font-size:13px}.wallet-activity-amount.in{color:#159b72}.wallet-activity-amount.out{color:#d47777}.wallet-activity-item>div{min-width:0}@media(max-width:520px){.wallet-activity-item{align-items:flex-start}.wallet-activity-amount{font-size:12px}}";document.head.append(style);
load().catch(error=>{console.error("Wallet activity:",error);const box=ledgerBox||transactionBox;if(box){box.className="empty";box.textContent="Wallet activity could not be loaded. Please refresh and try again."; }});
