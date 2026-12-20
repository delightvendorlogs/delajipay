import { createClient } from "https://esm.sh/@supabase/supabase-js@2.81.1";
import { askConfirm, showNotice } from "./dialog.js";
const supabase=createClient("https://fgkkzxfaxgkkcbkwbamx.supabase.co","sb_publishable_ImuiMjql4SAceGSyvvgeww_YPC9X4I_",{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:sessionStorage.getItem("bjverify-admin-impersonation")==="1"?"bjverify-admin-impersonation-auth-token":undefined}});
const menu=document.querySelector(".app-mobile-menu"),nav=document.querySelector(".app-nav"),dashboardMenu=document.querySelector("#dashboardMenu"),menuClose=document.querySelector("#dashboardMenuClose");
const closeDashboardMenu=()=>{dashboardMenu?.classList.remove("show");dashboardMenu?.setAttribute("aria-hidden","true");document.querySelector(".app-mobile-menu")?.setAttribute("aria-expanded","false");};
if(dashboardMenu){
 // Delegated click survives auth.js replacing the header button during header normalization.
 document.addEventListener("click",event=>{
  const button=event.target.closest(".app-mobile-menu");
  if(!button)return;
  const open=!dashboardMenu.classList.contains("show");
  dashboardMenu.classList.toggle("show",open);
  dashboardMenu.setAttribute("aria-hidden",String(!open));
  button.setAttribute("aria-expanded",String(open));
 });
 menuClose?.addEventListener("click",closeDashboardMenu);
 dashboardMenu.addEventListener("click",event=>{if(event.target===dashboardMenu)closeDashboardMenu();});
 document.addEventListener("keydown",event=>{if(event.key==="Escape")closeDashboardMenu();});
 (async()=>{
  const adminLink=document.querySelector("#dashboardAdminLink");
  const adminDivider=document.querySelector("#dashboardAdminDivider");
  const showAdminLink=()=>{
    if(adminLink){adminLink.hidden=false;adminLink.style.display="flex";adminLink.setAttribute("aria-hidden","false");adminLink.setAttribute("data-role-verified","admin");}
    if(adminDivider){adminDivider.hidden=false;adminDivider.style.display="block";}
  };
  try{
    let {data:{session}}=await supabase.auth.getSession();
    if(session){
      const refreshed=await supabase.auth.refreshSession();
      if(!refreshed.error&&refreshed.data?.session)session=refreshed.data.session;
    }
    const user=session?.user;
    if(!user)return;
    const name=user.user_metadata?.full_name?.trim()||user.email||"Customer";
    const nameNode=document.querySelector("#dashboardMenuName");
    const emailNode=document.querySelector("#dashboardMenuEmail");
    if(nameNode)nameNode.textContent=name;
    if(emailNode)emailNode.textContent=user.email||"—";
    let admin=String(user.app_metadata?.role||"").trim().toLowerCase()==="admin";
    if(!admin){
      const {data:adminRow,error}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
      if(!error&&adminRow?.user_id===user.id)admin=true;
    }
    if(admin)showAdminLink();
  }catch(error){
    console.warn("Dashboard administrator menu check failed:",error);
  }
 })();
}else{
 menu?.addEventListener("click",()=>{const open=nav?.classList.toggle("open")||false;menu.setAttribute("aria-expanded",String(open));menu.textContent=open?"×":"☰";});
 nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("open");menu?.setAttribute("aria-expanded","false");if(menu)menu.textContent="☰";}));
}
const countrySelect=document.querySelector("#country-select"),serviceSelect=document.querySelector("#service-select"),providersBox=document.querySelector("#provider-options"),heading=document.querySelector("#provider-heading"),description=document.querySelector("#provider-description");
let countries=[],serviceResults=[],selectedCountry="US",selectedCountryName="United States",activeCatalog="usa",catalogRequest=0,selectedService=null;
let activeEngine="1";


const money=kobo=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(kobo||0)/100);
const shownCodePopupOrders=new Set();
const shownPurchasePopupOrders=new Set();
const shownCancelPopupOrders=new Set();
function showNumberPopup(order,mode="purchase"){
 if(!order)return;
 document.getElementById("bjverify-number-popup")?.remove();
 if(!document.getElementById("bjverify-number-popup-style")){
  const style=document.createElement("style");style.id="bjverify-number-popup-style";
  style.textContent="#bjverify-number-popup{position:fixed;inset:0;z-index:1200;display:grid;place-items:center;padding:18px;background:#020916c9;backdrop-filter:blur(7px)}#bjverify-number-popup .number-popup-card{width:min(100%,460px);max-height:min(88vh,760px);overflow:auto;padding:22px;border:1px solid #3c6585;border-radius:20px;background:linear-gradient(145deg,#142b49,#09182d);color:#edf7ff;box-shadow:0 24px 80px #000a}#bjverify-number-popup .number-popup-top{display:flex;align-items:center;justify-content:space-between;gap:12px}#bjverify-number-popup .number-popup-eyebrow{font-size:9px;letter-spacing:1.6px;font-weight:850;color:#7fe2f5}#bjverify-number-popup h2{margin:7px 0 15px;font:800 23px Manrope,sans-serif}#bjverify-number-popup .number-popup-meta{color:#a9bfd5;font-size:12px;line-height:1.6}#bjverify-number-popup .number-popup-number{margin-top:15px;padding:15px;border:1px solid #3d6b8a;border-radius:13px;background:#0b1b30}#bjverify-number-popup small{display:block;color:#8bdff2;font-size:9px;font-weight:850;letter-spacing:1px}#bjverify-number-popup .number-popup-number strong{display:block;margin-top:6px;font:800 24px Manrope;overflow-wrap:anywhere}#bjverify-number-popup .number-popup-code{margin-top:12px;padding:14px;border:1px dashed #6bcde1;border-radius:12px;background:#103247}#bjverify-number-popup .number-popup-code strong{display:block;margin-top:6px;font:850 27px Manrope;letter-spacing:2px;color:#a5f1ff;overflow-wrap:anywhere}#bjverify-number-popup .number-popup-sms{margin-top:12px;padding:13px;border:1px solid #304c69;border-radius:12px;background:#0b1a2d}#bjverify-number-popup .number-popup-sms p{margin:7px 0 0;font-size:12px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}#bjverify-number-popup .number-popup-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:16px}#bjverify-number-popup .number-popup-actions button{flex:1;min-width:120px}";
  document.head.append(style);
 }
 const overlay=document.createElement("div");overlay.id="bjverify-number-popup";overlay.setAttribute("role","presentation");
 const card=document.createElement("section");card.className="number-popup-card";card.setAttribute("role","dialog");card.setAttribute("aria-modal","true");card.setAttribute("aria-labelledby","bjverify-number-popup-title");
 const top=document.createElement("div");top.className="number-popup-top";const eyebrow=document.createElement("span");eyebrow.className="number-popup-eyebrow";eyebrow.textContent="BojexSim · VIRTUAL NUMBER";
 const status=document.createElement("span");status.className="activity-status";status.textContent=mode==="cancel"?"CANCELLED · REFUNDED":["received","completed"].includes(String(order.status||"").toLowerCase())?"VERIFICATION SUCCESSFUL":String(order.status||"waiting").toUpperCase();top.append(eyebrow,status);
 const title=document.createElement("h2");title.id="bjverify-number-popup-title";title.textContent=mode==="cancel"?"Number cancelled successfully":mode==="code"?(order.otp_code?"Verification successful":"New SMS received"):"Number purchased successfully";
 const meta=document.createElement("p");meta.className="number-popup-meta";const identity=document.createElement("strong");appendServiceIcon(identity,{name:order.service_name,icon:order.service_icon});identity.append(document.createTextNode(order.service_name||"Virtual number"));meta.append(identity,document.createElement("br"),document.createTextNode(countryFlag(order.country_iso)+" "+(order.country_name||"Destination")));
 const number=document.createElement("div");number.className="number-popup-number";const numberLabel=document.createElement("small");numberLabel.textContent=mode==="cancel"?"CANCELLATION CONFIRMED":"YOUR PURCHASED NUMBER";const numberValue=document.createElement("strong");numberValue.textContent=mode==="cancel"?"Your number was cancelled and your wallet was refunded.":order.phone_number||"Your number is being confirmed…";number.append(numberLabel,numberValue);
 card.append(top,title,meta,number);
 if(order.otp_code){const code=document.createElement("div");code.className="number-popup-code";const label=document.createElement("small");label.textContent="VERIFICATION CODE";const value=document.createElement("strong");value.textContent=order.otp_code;code.append(label,value);card.append(code);}
 if(order.sms_text){const sms=document.createElement("div");sms.className="number-popup-sms";const label=document.createElement("small");label.textContent="FULL SMS MESSAGE";const message=document.createElement("p");message.textContent=order.sms_text;sms.append(label,message);card.append(sms);}
 const actions=document.createElement("div");actions.className="number-popup-actions";
 if(order.otp_code){const copy=document.createElement("button");copy.type="button";copy.className="app-button secondary";copy.textContent="Copy code";copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(order.otp_code);copy.textContent="Copied";}catch{copy.textContent="Copy unavailable";}});actions.append(copy);}
 const inbox=document.createElement("button");inbox.type="button";inbox.className="app-button";inbox.textContent="Open SMS inbox";inbox.addEventListener("click",()=>location.href="inbox.html");
 const close=document.createElement("button");close.type="button";close.className="app-button secondary";close.textContent="Close";close.addEventListener("click",()=>overlay.remove());
 actions.append(inbox,close);card.append(actions);overlay.append(card);overlay.addEventListener("click",event=>{if(event.target===overlay)overlay.remove();});document.body.append(overlay);close.focus();
}

function safeCustomerError(error){const message=String(error?.message||"");if(/insufficient funds/i.test(message))return "Insufficient funds. Please contact support.";if(/selected pool is unavailable|pool.{0,30}(unavailable|not available)/i.test(message))return "Selected pool is unavailable. Please try another pool.";if(/number (?:is )?currently out of stock|out of stock|no numbers? available|sold out/i.test(message))return "Number is currently out of stock. Please try again.";if(/order cannot be served|temporarily unavailable|temporarily unable to process purchases|fetchsms|textverified|virtualsms|smsbower|provider|api key|credential|service code|country id|http\s*\d{3}/i.test(message))return "Purchase could not be completed. Please try again.";return message||"Purchase could not be completed. Please try again."; }
function note(parent,message){if(!parent)return;const p=document.createElement("div");p.className="app-empty";p.textContent=message;parent.replaceChildren(p);}
function fillSelect(select,items,placeholder,valueOf,labelOf,disabled=false){
 if(!select)return;select.replaceChildren();const first=document.createElement("option");first.value="";first.textContent=placeholder;select.append(first);
 for(const item of items){const option=document.createElement("option");option.value=valueOf(item);option.textContent=labelOf(item);select.append(option);}
 select.disabled=disabled||!items.length;select.value="";
}

function mountSearchPicker(inputId,listId,getItems,getValue,getLabel,onPick,getIcon=null){
 const input=document.getElementById(inputId),list=document.getElementById(listId),wrap=input?.closest(".search-picker");if(!input||!list||!wrap)return;
 let open=false,selectedLabel="";
 const show=()=>{open=true;list.hidden=false;list.style.display="block";input.setAttribute("aria-expanded","true");};
 const close=()=>{open=false;list.hidden=true;list.style.display="none";input.setAttribute("aria-expanded","false");if(selectedLabel)input.value=selectedLabel;};
 const render=()=>{
  const q=input.value.trim().toLocaleLowerCase();
  const items=(getItems()||[]).map(item=>({item,label:String(getLabel(item)||""),value:String(getValue(item)||"")}));
  const filtered=items.filter(x=>!q||x.label.toLocaleLowerCase().includes(q)||x.value.toLocaleLowerCase().includes(q));
  filtered.sort((a,b)=>{if(!q)return 0;const aa=a.label.toLocaleLowerCase(),bb=b.label.toLocaleLowerCase();return Number(!aa.startsWith(q))-Number(!bb.startsWith(q))||aa.localeCompare(bb);});
  list.replaceChildren();
  if(!filtered.length){const empty=document.createElement("div");empty.className="search-picker-empty";empty.textContent=items.length?"No matching options":"No options available";list.append(empty);}
  for(const entry of filtered){
   const option=document.createElement("button");option.type="button";option.className="search-picker-option";option.setAttribute("role","option");
   if(getIcon){appendServiceIcon(option,getIcon(entry.item));const label=document.createElement("span");label.textContent=entry.label;option.append(label);}else option.textContent=entry.label;
   
   option.addEventListener("click",()=>{input.value=entry.label;selectedLabel=entry.label;close();onPick(entry.item);});
   list.append(option);
  }
  if(open)show();else close();
 };
 input.addEventListener("focus",()=>{if(selectedLabel&&input.value===selectedLabel)input.value="";show();render();});
 input.addEventListener("click",()=>{show();render();});
 input.addEventListener("input",()=>{show();render();});
 input.addEventListener("keydown",event=>{if(event.key==="Escape")close();if(event.key==="ArrowDown"){show();render();list.querySelector("button")?.focus();}});
 document.addEventListener("pointerdown",event=>{if(!wrap.contains(event.target))close();});
 list.hidden=true;list.style.display="none";input.setAttribute("aria-expanded","false");
 return {render,close,setValue(value){input.value=value||"";selectedLabel=input.value;},clear(){input.value="";selectedLabel="";close();}};
}
function countryFlag(code){const value=String(code||"").toUpperCase();return /^[A-Z]{2}$/.test(value)?String.fromCodePoint(...[...value].map(char=>127397+char.charCodeAt(0))):"🌍";}
function serviceIconUrl(service){
 const name=String(service?.name||"").toLowerCase(),supplied=String(service?.icon||"").trim();
 if(/^https:\/\//i.test(supplied))return supplied;
 const brands=[[/whatsapp/,"whatsapp"],[/telegram/,"telegram"],[/instagram/,"instagram"],[/facebook|meta/,"facebook"],[/tiktok/,"tiktok"],[/youtube/,"youtube"],[/google|gmail/,"google"],[/discord/,"discord"],[/microsoft|outlook|hotmail/,"microsoft"],[/uber/,"uber"],[/amazon/,"amazon"],[/apple|icloud/,"apple"],[/snapchat/,"snapchat"],[/reddit/,"reddit"],[/binance/,"binance"],[/steam/,"steam"],[/linkedin/,"linkedin"],[/paypal/,"paypal"],[/tinder/,"tinder"],[/cash app|cashapp/,"cashapp"],[/viber/,"viber"],[/signal/,"signal"],[/netflix/,"netflix"],[/twitter|^x$/,"x"]];
 const slug=brands.find(([pattern])=>pattern.test(name))?.[1];
 return slug?"https://cdn.simpleicons.org/"+slug:"";
}
function appendServiceIcon(parent,service){
 const src=serviceIconUrl(service);
 if(src){const img=document.createElement("img");img.className="service-brand-icon";img.src=src;img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";img.onerror=()=>img.remove();parent.append(img);return;}
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("class","service-brand-icon service-brand-icon-fallback");svg.setAttribute("aria-hidden","true");
 const rect=document.createElementNS("http://www.w3.org/2000/svg","rect");rect.setAttribute("x","6");rect.setAttribute("y","2.5");rect.setAttribute("width","12");rect.setAttribute("height","19");rect.setAttribute("rx","2.5");rect.setAttribute("fill","none");rect.setAttribute("stroke","currentColor");rect.setAttribute("stroke-width","1.8");
 const line=document.createElementNS("http://www.w3.org/2000/svg","path");line.setAttribute("d","M10 18h4");line.setAttribute("stroke","currentColor");line.setAttribute("stroke-width","1.6");line.setAttribute("stroke-linecap","round");svg.append(rect,line);parent.append(svg);
}
function countryAliases(country){
 const code=String(country.code||"").toUpperCase(),name=String(country.name||"");
 return [name,code,...(country.aliases||[]),...(code==="GB"?["UK","United Kingdom","Britain","Great Britain"]:[]),...(code==="US"?["USA","US","United States","United States of America"]:[])].join(" ").toLowerCase();
}

let countryPicker,servicePicker;
function setEngine(engine){
 let requested=engine==="2"?"2":"1";
 const availability=window.__bjverifyServerAvailability;
 if(availability&&!availability["server"+requested]){
  if(availability.server1)requested="1";else if(availability.server2)requested="2";
  else {activeEngine=requested;document.querySelectorAll("[data-engine-tab]").forEach(button=>{button.hidden=true;button.disabled=true;});fillSelect(countrySelect,[],"Both servers are currently unavailable",x=>x.code,x=>x.name,true);note(providersBox,"All-country number services are temporarily unavailable. Please check back later.");return;}
 }
 activeEngine=requested;
 const server2Warning=document.querySelector("#server2-warning");if(server2Warning)server2Warning.hidden=activeEngine!=="2";
 document.querySelectorAll("[data-engine-tab]").forEach(button=>button.setAttribute("aria-selected",String(button.dataset.engineTab===activeEngine)));
 catalogRequest++;selectedService=null;servicePicker?.clear();countryPicker?.clear();
 selectedCountry="";selectedCountryName="";
 if(countrySelect)countrySelect.value="";
 const countrySearch=document.querySelector("#country-search");if(countrySearch)countrySearch.value="";
 if(heading)heading.textContent="Choose a country first";
 if(description)description.textContent="Select a country to browse its available services.";
 fillSelect(serviceSelect,[],"Choose a country first",x=>x.ref,x=>x.name,true);
 note(providersBox,"Select a country to see available services.");
 void loadCountries();
}
function setCatalog(mode){
 const requested=mode==="all"?"all":"usa";
 activeCatalog=requested;
 document.querySelectorAll("[data-catalog-tab]").forEach(button=>button.setAttribute("aria-selected",String(button.dataset.catalogTab===requested)));
 const picker=document.querySelector("#all-country-picker"),usaIntro=document.querySelector("#usa-intro"),engines=document.querySelector("#all-country-engines");
 if(picker){picker.hidden=requested!=="all";picker.style.display=requested==="all"?"block":"none";}
 if(usaIntro){usaIntro.hidden=requested!=="usa";usaIntro.style.display=requested==="usa"?"block":"none";}
 if(engines){engines.hidden=requested!=="all";engines.style.display=requested==="all"?"flex":"none";}
 const search=document.querySelector("#service-search");if(search)search.value="";
 catalogRequest++;selectedService=null;servicePicker?.clear();countryPicker?.clear();
 if(requested==="usa"){
  activeEngine="1";const server2Warning=document.querySelector("#server2-warning");if(server2Warning)server2Warning.hidden=true;document.querySelectorAll("[data-engine-tab]").forEach(button=>button.setAttribute("aria-selected",String(button.dataset.engineTab==="1")));
  selectedCountry="US";selectedCountryName="United States";
  if(heading)heading.textContent="USA services";if(description)description.textContent="Choose a service to see its customer price.";
  void loadServices("US","United States","usa");
 }else{
  setEngine("1");
 }
}
function renderCountries(){
 if(!countrySelect)return;
 const q=(document.querySelector("#country-search")?.value||"").trim().toLowerCase();
 const filtered=countries.filter(c=>countryAliases(c).includes(q));
 const current=countrySelect.value;
 fillSelect(countrySelect,filtered,"Select a country",c=>c.key||c.code,c=>countryFlag(c.code)+" "+c.name,!countries.length);
 if(filtered.some(c=>(c.key||c.code)===current))countrySelect.value=current;
 if(!filtered.length){countrySelect.disabled=true;const option=document.createElement("option");option.textContent="No matching countries";option.value="";countrySelect.append(option);}
 countryPicker?.render();
}
async function invokeOrder(body,headers={}){const {data,error}=await supabase.functions.invoke("sparkle-sms-orders",{body,headers});if(error){let detail="";try{const response=error.context;if(response&&typeof response.clone==="function"){const payload=await response.clone().json();detail=payload?.error||payload?.message||"";}}catch{}throw new Error(detail||safeCustomerError(error));}if(data?.success===false)throw new Error(data.error||"The request could not be completed.");return data;}
const POPULAR_SERVICE_ORDER=["whatsapp","telegram","signal","instagram","facebook","tinder","cash app","google","tiktok","snapchat","x","discord"];
function popularServiceRank(service){
 const name=String(service?.name||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const compact=name.replace(/\s+/g,"");
 const aliases=[
  ["whatsapp",["whatsapp"]],
  ["telegram",["telegram"]],
  ["signal",["signal"]],
  ["instagram",["instagram"]],
  ["facebook",["facebook","meta"]],
  ["tinder",["tinder"]],
  ["cash app",["cashapp","cash app"]],
  ["google",["google","gmail"]],
  ["tiktok",["tiktok"]],
  ["snapchat",["snapchat"]],
  ["x",["twitter","x"]],
  ["discord",["discord"]]
 ];
 for(let rank=0;rank<aliases.length;rank++){
  const [key,terms]=aliases[rank];
  if(terms.some(term=>term==="x"?name==="x"||name.startsWith("x "):compact.includes(term.replace(/\s+/g,""))))return rank;
 }
 return POPULAR_SERVICE_ORDER.length;
}
function customerPoolLabel(value,fallback){return String(value||fallback||"").replace(/\beconomy\b/gi,"Cheapest");}
function sortServicesPopularFirst(services){
 return (services||[]).map((service,index)=>({service,index,rank:popularServiceRank(service)}))
  .sort((a,b)=>a.rank-b.rank||a.index-b.index).map(entry=>entry.service);
}
function renderServices(data){
 if(!providersBox)return;serviceResults=sortServicesPopularFirst(data.services||[]);
 const q=(document.querySelector("#service-search")?.value||"").trim().toLowerCase();
 if(description)description.textContent=serviceResults.length+" services available. Choose one to view its price and continue.";
 const services=serviceResults.filter(s=>!q||String(s.name).toLowerCase().includes(q));
 const previous=serviceSelect?.value||"";
 fillSelect(serviceSelect,services,"Select a service",s=>s.ref,s=>s.name+(s.available===false?" · Out of stock":s.available_count!==null&&s.available_count!==undefined?" · "+s.available_count+" available":""),!services.length);
 if(services.some(s=>s.ref===previous))serviceSelect.value=previous;
 servicePicker?.render();
 if(!services.length){selectedService=null;note(providersBox,q?"No services match that search.":"No services are currently available for this destination.");return;}
 if(serviceSelect.value){selectedService=services.find(s=>s.ref===serviceSelect.value)||null;renderSelectedService();}
 else {selectedService=null;note(providersBox,"Choose a service from the dropdown above to view its price and availability.");}
}
function renderSelectedService(){
 if(!providersBox||!selectedService)return;
 const service=selectedService;providersBox.replaceChildren();
 const card=document.createElement("div");card.className="catalogue-selected-service";
 const details=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small");
 appendServiceIcon(title,service);title.append(document.createTextNode(service.name));
 meta.textContent=service.available===false?"Currently unavailable":service.available_count!==null&&service.available_count!==undefined?service.available_count+" numbers currently available":"Check the current price before purchase";
 details.append(title,meta);
 const actions=document.createElement("div");actions.className="catalogue-service-actions";
 const quoteButton=document.createElement("button");quoteButton.type="button";quoteButton.className="app-button secondary";quoteButton.textContent="View price";quoteButton.disabled=activeCatalog!=="usa"&&service.available===false;
 const result=document.createElement("div");result.className="service-price-result";
 quoteButton.addEventListener("click",async()=>{
  quoteButton.disabled=true;quoteButton.textContent="Checking…";result.textContent="";
  try{
   let selectedPoolId="";
   let quote=await invokeOrder({action:"quote",catalogue:activeCatalog,country_iso:selectedCountry,service_ref:service.ref,engine:activeEngine});
   result.textContent="Price "+money(quote.customer_price_kobo);
   let poolPicker=actions.querySelector("[data-pool-picker]");if(poolPicker)poolPicker.remove();
   if(activeEngine==="2"&&Array.isArray(quote.pools)&&quote.pools.length){
    poolPicker=document.createElement("section");poolPicker.dataset.poolPicker="true";poolPicker.className="sms-pool-options";poolPicker.setAttribute("aria-label","Choose an SMSBower number pool");
    selectedPoolId=quote.selected_pool_id||quote.pools[0].id;
    const poolHeading=document.createElement("div");poolHeading.className="sms-pool-heading";
    const poolTitle=document.createElement("strong");poolTitle.textContent="Choose a number pool";
    const poolHint=document.createElement("small");poolHint.textContent="Compare the price and available numbers, then select the option you prefer.";
    poolHeading.append(poolTitle,poolHint);
    const poolGrid=document.createElement("div");poolGrid.className="sms-pool-grid";
    const poolButtons=[];
    let showAllPools=false;
    const poolToggle=document.createElement("button");poolToggle.type="button";poolToggle.className="app-button secondary sms-pool-toggle";
    const updatePoolVisibility=()=>{
     const total=poolButtons.length;
     const visibleLimit=showAllPools?total:5;
     poolButtons.forEach((button,index)=>{button.hidden=index>=visibleLimit;});
     poolToggle.hidden=total<=5;
     poolToggle.textContent=showAllPools?"Show less ↑":"Show all pools ("+total+") ↓";
     poolToggle.setAttribute("aria-expanded",String(showAllPools));
    };
    const selectedSummary=document.createElement("div");selectedSummary.className="sms-pool-current";selectedSummary.hidden=true;
    const selectedInfo=document.createElement("div");selectedInfo.className="sms-pool-current-info";
    const selectedName=document.createElement("strong");const selectedMeta=document.createElement("small");
    selectedInfo.append(selectedName,selectedMeta);
    const changePool=document.createElement("button");changePool.type="button";changePool.className="app-button secondary sms-pool-change";changePool.textContent="Change pool";
    selectedSummary.append(selectedInfo,changePool);
    const renderChosenPool=()=>{
     const chosen=quote.pools.find(item=>String(item.id)===String(selectedPoolId));
     if(!chosen)return;
     selectedName.textContent=customerPoolLabel(chosen.label,"Selected pool");
     selectedMeta.textContent=money(chosen.customerPriceKobo)+" · "+Number(chosen.stock).toLocaleString()+" numbers available";
     selectedSummary.hidden=false;poolGrid.hidden=true;poolToggle.hidden=true;
     poolTitle.textContent="Selected pool";
     poolHint.textContent="Your selected option is ready. You can change it at any time.";
     changePool.hidden=false;
    };
    quote.pools.forEach((pool,index)=>{
     const option=document.createElement("button");option.type="button";option.className="sms-pool-option";option.setAttribute("aria-pressed",String(String(pool.id)===String(selectedPoolId)));
     const top=document.createElement("span");top.className="sms-pool-option-top";
     const name=document.createElement("strong");name.textContent=customerPoolLabel(pool.label,"Pool "+(index+1));
     const selected=document.createElement("span");selected.className="sms-pool-selected";selected.textContent=String(pool.id)===String(selectedPoolId)?"Selected":"Select";
     top.append(name,selected);
     const price=document.createElement("strong");price.className="sms-pool-price";price.textContent=money(pool.customerPriceKobo);
     const stock=document.createElement("small");stock.className="sms-pool-stock";stock.textContent=Number(pool.stock).toLocaleString()+" numbers available";
     option.append(top,price,stock);
     option.addEventListener("click",async()=>{
      if(option.disabled)return;
      if(String(pool.id)===String(selectedPoolId)){
       renderChosenPool();return;
      }
      poolButtons.forEach(button=>button.disabled=true);
      try{
       const nextQuote=await invokeOrder({action:"quote",catalogue:activeCatalog,country_iso:selectedCountry,service_ref:service.ref,pool_id:pool.id,engine:activeEngine});
       quote=nextQuote;selectedPoolId=nextQuote.selected_pool_id||pool.id;
       poolButtons.forEach(button=>{
        const active=String(button.dataset.poolId)===String(selectedPoolId);
        button.setAttribute("aria-pressed",String(active));
        const tag=button.querySelector(".sms-pool-selected");if(tag)tag.textContent=active?"Selected":"Select";
       });
       result.textContent="Price "+money(quote.customer_price_kobo);
       renderChosenPool();
      }catch(error){result.textContent=safeCustomerError(error);}
      finally{poolButtons.forEach(button=>button.disabled=false);}
     });
     option.dataset.poolId=String(pool.id);poolButtons.push(option);poolGrid.append(option);
    });
    poolToggle.addEventListener("click",()=>{
     showAllPools=!showAllPools;
     updatePoolVisibility();
    });
    updatePoolVisibility();
    changePool.addEventListener("click",()=>{
     selectedSummary.hidden=true;poolGrid.hidden=false;
     showAllPools=poolButtons.findIndex(button=>button.dataset.poolId===String(selectedPoolId))>=5;
     updatePoolVisibility();
     poolTitle.textContent="Choose a number pool";
     poolHint.textContent="Compare the price and available numbers, then select the option you prefer.";
    });
    poolPicker.append(poolHeading,selectedSummary,poolGrid,poolToggle);actions.insertBefore(poolPicker,result);result.textContent="Price "+money(quote.customer_price_kobo);
   }
   let buy=actions.querySelector("[data-buy-service]");
   if(!buy){buy=document.createElement("button");buy.type="button";buy.className="app-button";buy.dataset.buyService="true";buy.textContent="Get this number";actions.append(buy);}
   buy.onclick=async()=>{
    if(!await askConfirm({title:"Confirm number purchase",message:"Get a "+selectedCountryName+" number for "+service.name+" at "+money(quote.customer_price_kobo)+"?",note:"Your wallet will only be charged if the provider confirms the order.",confirmText:"Continue to buy"}))return;
    buy.disabled=true;buy.textContent="Processing…";
    try{const purchase=await invokeOrder({action:"purchase",catalogue:activeCatalog,country_iso:selectedCountry,country_name:selectedCountryName,service_ref:service.ref,pool_id:selectedPoolId,engine:activeEngine},{"Idempotency-Key":crypto.randomUUID()});result.textContent=purchase.order?.phone_number?"Your number: "+purchase.order.phone_number:"Your number request is being confirmed.";const purchasedOrder=purchase.order||{country_iso:selectedCountry,country_name:selectedCountryName,service_name:service.name,service_icon:service.icon,status:"waiting",phone_number:null};if(purchasedOrder.id)shownPurchasePopupOrders.add(purchasedOrder.id);if(purchasedOrder.otp_code||purchasedOrder.sms_text)shownCodePopupOrders.add(purchasedOrder.id);showNumberPopup(purchasedOrder);buy.textContent="Open SMS inbox";buy.disabled=false;buy.onclick=()=>location.href="inbox.html";}
    catch(error){result.textContent=safeCustomerError(error);buy.disabled=false;buy.textContent="Try again";}
   };
  }catch(error){result.textContent=safeCustomerError(error);}
  finally{quoteButton.textContent="Refresh price";quoteButton.disabled=false;}
 });
 if(activeEngine==="2"){quoteButton.hidden=true;queueMicrotask(()=>quoteButton.click());}actions.append(quoteButton,result);card.append(details,actions);providersBox.append(card);
}
async function loadCountries(){
 if(!countrySelect)return;fillSelect(countrySelect,[],"Loading countries…",x=>x.code,x=>x.name,true);
 try{const {data,error}=await supabase.functions.invoke("sparkle-sms-catalog",{body:{action:"countries",engine:activeEngine}});if(error)throw error;countries=data?.countries||[];renderCountries();const status=document.querySelector("#country-catalogue-status");if(status){status.hidden=false;status.textContent=data?.warnings?.length?data.warnings.join(" "):countries.length<=1?"Only one destination is currently being returned by the provider. More countries will appear when its live country inventory is available.":countries.length+" destinations available.";}}
 catch(error){fillSelect(countrySelect,[],"Country list unavailable",x=>x.code,x=>x.name,true);console.warn("Country catalogue:",error);}
}
async function loadServices(country,name,mode=activeCatalog,countryId=""){
 if(!providersBox)return;const request=++catalogRequest;selectedCountry=country;selectedCountryName=name||country;selectedService=null;servicePicker?.clear();
 if(heading)heading.textContent=mode==="usa"?"USA services":selectedCountryName+" services";if(description)description.textContent="Choose a service to see its customer price.";
 fillSelect(serviceSelect,[],"Loading services…",x=>x.ref,x=>x.name,true);note(providersBox,"Loading available services…");
 try{const {data,error}=await supabase.functions.invoke("sparkle-sms-catalog",{body:{action:"services",country,mode,engine:activeEngine,country_id:countryId}});if(error)throw error;if(request!==catalogRequest)return;renderServices(data||{services:[]});}
 catch(error){if(request===catalogRequest){fillSelect(serviceSelect,[],"Services unavailable",x=>x.ref,x=>x.name,true);note(providersBox,error instanceof Error?error.message:"We couldn't load services. Please try again shortly.");}console.warn("Service catalogue:",error);}
}
window.addEventListener("bjverify:catalog-request",event=>setCatalog(event.detail==="all"?"all":"usa"));
window.addEventListener("bjverify:engine-request",event=>setEngine(event.detail==="2"?"2":"1"));
countryPicker=mountSearchPicker("country-search","country-picker-list",()=>countries,c=>(c.key||c.code)+" "+countryAliases(c),c=>countryFlag(c.code)+" "+c.name,c=>{if(countrySelect){countrySelect.value=c.key||c.code;countrySelect.dispatchEvent(new Event("change"));}});
countrySelect?.addEventListener("change",()=>{const country=countries.find(c=>(c.key||c.code)===countrySelect.value);if(country)loadServices(country.code,country.name,"all",country.id||"");});
servicePicker=mountSearchPicker("service-search","service-picker-list",()=>serviceResults,s=>s.ref,s=>s.name+(s.available===false?" · Out of stock":s.available_count!==null&&s.available_count!==undefined?" · "+s.available_count+" available":""),s=>{if(serviceSelect){serviceSelect.value=s.ref;serviceSelect.dispatchEvent(new Event("change"));}},s=>s);
serviceSelect?.addEventListener("change",()=>{const service=serviceResults.find(s=>s.ref===serviceSelect.value);selectedService=service||null;if(service)renderSelectedService();else note(providersBox,"Choose a service from the dropdown above.");});
const dashboardSearch=document.querySelector("#dashboard-number-search");dashboardSearch?.addEventListener("keydown",event=>{if(event.key==="Enter")location.href="numbers.html?tab=all&q="+encodeURIComponent(dashboardSearch.value);});
if(countrySelect){const params=new URLSearchParams(location.search);setCatalog(params.get("tab")==="all"?"all":"usa");if(params.get("tab")==="all"){const q=params.get("q")||"",search=document.querySelector("#country-search");if(search){search.value=q;renderCountries();countryPicker?.render();}}}
async function syncAdminServerVisibility(){
 const tabs=[...document.querySelectorAll("[data-engine-tab]")];if(!tabs.length)return;
 try{
  const {data,error}=await supabase.functions.invoke("sparkle-sms-catalog",{body:{action:"board-status"}});
  if(error||!data?.servers)return;
  const enabled1=data.servers.server1!==false,enabled2=data.servers.server2!==false;
  window.__bjverifyServerAvailability={server1:enabled1,server2:enabled2};
  tabs.forEach(button=>{const enabled=button.dataset.engineTab==="2"?enabled2:enabled1;button.hidden=!enabled;button.disabled=!enabled;});
  if(activeCatalog==="all"&&((activeEngine==="1"&&!enabled1)||(activeEngine==="2"&&!enabled2))){
   if(enabled1||enabled2)setEngine(enabled1?"1":"2");
   else {fillSelect(countrySelect,[],"Both servers are currently unavailable",x=>x.code,x=>x.name,true);note(providersBox,"All-country number services are temporarily unavailable. Please check back later.");}
  }
 }catch(error){console.warn("SMS server availability could not be checked:",error);}
}
void syncAdminServerVisibility();
let inboxPollTimer=null,inboxPolling=false;

function ensureSmsOrderDisplayStyles(){
 if(document.getElementById("bjverify-sms-order-display-styles"))return;
 const style=document.createElement("style");style.id="bjverify-sms-order-display-styles";
 style.textContent=".sms-order-card{display:grid;gap:12px}.sms-order-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.sms-order-card-identity h2{margin:0 0 4px}.sms-order-card-identity .app-panel-intro{margin:0}.sms-order-state-badge{display:inline-flex;align-items:center;padding:6px 10px;border-radius:30px;font-size:10px;font-weight:850;background:#493b20;color:#f5d98e}.sms-order-state-received .sms-order-state-badge{background:#123d36;color:#8ef0c5}.sms-order-state-cancelled .sms-order-state-badge,.sms-order-state-ended .sms-order-state-badge{background:#482b35;color:#ffb5c0}.sms-order-state-note{margin:0;color:#a9bfd5;font-size:12px;line-height:1.55}.sms-order-code-panel{padding:14px;border:1px solid #347a72;border-radius:12px;background:#0e302e}.sms-order-code-panel>small{font-size:9px;font-weight:850;letter-spacing:1px;color:#8ef0c5}.sms-order-code-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:7px;flex-wrap:wrap}.sms-order-code-row strong{font:850 25px Manrope;letter-spacing:2px;color:#c2ffe8}.sms-order-actions{display:flex;gap:9px;flex-wrap:wrap}.sms-order-actions button{flex:1;min-width:125px}.sms-order-cancel{background:#482b35!important;border:1px solid #79404b!important;color:#ffc0c8!important}.sms-order-meta{color:#8ea5c0}.sms-order-number-card{display:grid;gap:5px;margin-top:13px;padding:14px;border:1px solid #3b6b89;border-radius:12px;background:linear-gradient(130deg,#102e4c,#0d2038)}.sms-order-number-card small,.sms-order-full-message small,.message-code small{font-size:9px;font-weight:850;letter-spacing:1px;color:#86dff2}.sms-order-number-card strong{font:800 21px Manrope,sans-serif;letter-spacing:.4px;color:#f1fbff;overflow-wrap:anywhere}.sms-order-full-message{margin-top:12px;padding:13px;border:1px solid #2d4967;border-radius:11px;background:#0b1a2d}.sms-order-full-message p{margin:7px 0 0;color:#e6f2ff;font-size:12px;line-height:1.65;overflow-wrap:anywhere}.message-code{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.message-code small{flex-basis:100%}.message-code strong{font-size:20px;letter-spacing:1px}";
 document.head.append(style);
}

async function loadSmsOrders(){
 ensureSmsOrderDisplayStyles();
 const box=document.querySelector("#sms-orders");if(!box)return;
 note(box,"Loading your SMS orders…");
 try{
  const data=await invokeOrder({action:"orders"});const orders=data.orders||[];box.replaceChildren();
  const latestCodeOrder=orders.find(order=>order.otp_code||order.sms_text);
  if(latestCodeOrder&&!shownCodePopupOrders.has(latestCodeOrder.id)){
   const receivedAt=new Date(latestCodeOrder.code_received_at||latestCodeOrder.created_at).getTime();
   if(Number.isFinite(receivedAt)&&Date.now()-receivedAt<10*60*1000){shownCodePopupOrders.add(latestCodeOrder.id);showNumberPopup(latestCodeOrder,"code");}
  }
  if(!orders.length){note(box,"No number purchases yet. Choose a supported country to get started.");return;}
  box.className="app-list";
  const pendingOrders=orders.filter(order=>["waiting","unknown","creating"].includes(String(order.status||"").toLowerCase())).slice(0,5);
  if(inboxPollTimer){clearTimeout(inboxPollTimer);inboxPollTimer=null;}
  if(pendingOrders.length){
   inboxPollTimer=setTimeout(async()=>{
    if(document.visibilityState!=="visible"||inboxPolling)return;
    inboxPolling=true;
    try{for(const pending of pendingOrders)await invokeOrder({action:"status",order_id:pending.id});}
    catch(error){console.warn("BojexSim background status check:",error);}
    finally{inboxPolling=false;void loadSmsOrders();}
   },12000);
  }
  for(const order of orders){
   const state=String(order.status||"waiting").toLowerCase();
   const pending=["waiting","unknown","creating"].includes(state);
   const received=state==="received"||state==="completed";
   const cancelled=state==="cancelled";
   const card=document.createElement("article");card.className="app-panel sms-order-card sms-order-state-"+(pending?"pending":received?"received":cancelled?"cancelled":"ended");card.style.marginTop="0";
   const head=document.createElement("div");head.className="sms-order-card-head";
   const identity=document.createElement("div");identity.className="sms-order-card-identity";
   const title=document.createElement("h2");appendServiceIcon(title,{name:order.service_name,icon:order.service_icon});title.append(document.createTextNode(order.service_name||"Virtual number"));
   const country=document.createElement("p");country.className="app-panel-intro";country.textContent=countryFlag(order.country_iso)+" "+(order.country_name||"Destination");
   identity.append(title,country);
   const status=document.createElement("span");status.className="sms-order-state-badge";
   status.textContent=pending?(state==="creating"?"Preparing number":"Waiting for code"):received?"Verification successful":cancelled?"Cancelled":state==="expired"?"Expired":state==="refunded"?"Refunded":state==="failed"?"Failed":"Order ended";
   head.append(identity,status);
   const number=document.createElement("div");number.className="sms-order-number-card";
   const numberLabel=document.createElement("small");numberLabel.textContent="PURCHASED NUMBER";
   const numberValue=document.createElement("strong");numberValue.textContent=order.phone_number||"Number confirmation pending";
   number.append(numberLabel,numberValue);
   card.append(head,number);
   if(pending){
    const waiting=document.createElement("p");waiting.className="sms-order-state-note";waiting.textContent="Your number is active. We're checking for the verification SMS automatically.";
    card.append(waiting);
   }
   if(received&&order.otp_code){
    const code=document.createElement("div");code.className="sms-order-code-panel";
    const codeLabel=document.createElement("small");codeLabel.textContent="VERIFICATION CODE";
    const codeRow=document.createElement("div");codeRow.className="sms-order-code-row";
    const value=document.createElement("strong");value.textContent=order.otp_code;
    const copy=document.createElement("button");copy.type="button";copy.className="app-button secondary";copy.textContent="Copy code";
    copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(order.otp_code);copy.textContent="Copied";}catch{copy.textContent="Select code to copy";}});
    codeRow.append(value,copy);code.append(codeLabel,codeRow);card.append(code);
   }
   if(order.sms_text){
    const message=document.createElement("div");message.className="sms-order-full-message";
    const messageLabel=document.createElement("small");messageLabel.textContent="FULL SMS MESSAGE";
    const messageText=document.createElement("p");messageText.textContent=order.sms_text;
    message.append(messageLabel,messageText);card.append(message);
   }else if(received&&!order.otp_code){
    const waitingMessage=document.createElement("p");waitingMessage.className="sms-order-state-note";waitingMessage.textContent="The SMS arrived, but a separate verification code was not detected. Check the full message when it becomes available.";
    card.append(waitingMessage);
   }
   if(cancelled||["expired","failed","refunded"].includes(state)){
    const ended=document.createElement("p");ended.className="sms-order-state-note";ended.textContent=cancelled?"This number was cancelled and your wallet was refunded.":state==="expired"?"This number order has expired.":"This number order is no longer active.";
    card.append(ended);
   }
   const meta=document.createElement("small");meta.className="sms-order-meta";meta.textContent=new Date(order.created_at).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"})+" · "+money(order.customer_price_kobo);card.append(meta);
   if(pending){
    const actions=document.createElement("div");actions.className="sms-order-actions";
    const copyNumber=document.createElement("button");copyNumber.type="button";copyNumber.className="app-button secondary";copyNumber.textContent="Copy number";
    copyNumber.disabled=!order.phone_number;
    copyNumber.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(order.phone_number);copyNumber.textContent="Copied";}catch{copyNumber.textContent="Copy unavailable";}});
    const cancel=document.createElement("button");cancel.type="button";cancel.className="app-button sms-order-cancel";cancel.textContent="Cancel number";
    cancel.addEventListener("click",async()=>{if(!await askConfirm({title:"Cancel this number?",message:"Do you want to cancel this verification number?",note:"A received verification message cannot be refunded.",confirmText:"Cancel number"}))return;cancel.disabled=true;cancel.textContent="Cancelling…";try{const result=await invokeOrder({action:"cancel",order_id:order.id});if(result?.pending&&result?.error){cancel.disabled=false;cancel.textContent="Try again";void showNotice({title:"Cancellation pending",message:result.error});await loadSmsOrders();return;}if(result?.success===false)throw new Error(result.error||"Cancellation could not be confirmed.");if(result?.order&&["cancelled","refunded"].includes(String(result.order.status||"").toLowerCase())&&!shownCancelPopupOrders.has(order.id)){shownPurchasePopupOrders.add(order.id);shownCancelPopupOrders.add(order.id);showNumberPopup(result.order,"cancel");}await loadSmsOrders();}catch(error){cancel.disabled=false;cancel.textContent="Try again";void showNotice({title:"Cancellation failed",message:error.message||"Cancellation could not be confirmed."});}});
    actions.append(copyNumber,cancel);card.append(actions);
   }else if(received){
    const copyNumber=document.createElement("button");copyNumber.type="button";copyNumber.className="app-button secondary";copyNumber.textContent="Copy number";copyNumber.disabled=!order.phone_number;
    copyNumber.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(order.phone_number);copyNumber.textContent="Copied";}catch{copyNumber.textContent="Copy unavailable";}});
    const actions=document.createElement("div");actions.className="sms-order-actions";actions.append(copyNumber);card.append(actions);
   }
   box.append(card);
  }
 }catch(error){note(box,"Your SMS orders could not be loaded. Please refresh and try again.");console.warn("BojexSim orders:",error);}
}
const initialParams=new URLSearchParams(location.search);
if(document.querySelector("#all-country-picker")&&!countrySelect){setCatalog("usa");}
if(document.querySelector("#sms-orders")){
 void loadSmsOrders();
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")void loadSmsOrders();});
}

const pricingForm=document.querySelector("#pricing-form"),pricingList=document.querySelector("#pricing-rules"),pricingMessage=document.querySelector("#pricing-message"),pricingMode=document.querySelector("#pricing-mode");
function showPricingMessage(message,kind="info"){if(!pricingMessage)return;pricingMessage.hidden=false;pricingMessage.textContent=message;pricingMessage.dataset.kind=kind;}
function syncPricingMode(){const fixed=pricingMode?.value==="fixed";const markup=document.querySelector("#pricing-markup"),price=document.querySelector("#pricing-fixed");if(markup)markup.disabled=fixed;if(price)price.disabled=!fixed;}
pricingMode?.addEventListener("change",syncPricingMode);syncPricingMode();

let adminCountries=[{code:"*",name:"All countries (*)"}],adminServices=[{code:"*",name:"All services (*)"}],pricingCountryPicker,pricingServicePicker;
async function loadAdminPricingCatalog(){
 const countryInput=document.querySelector("#pricing-country-search"),serviceInput=document.querySelector("#pricing-service-search");
 if(!countryInput||!serviceInput)return;
 try{
  const {data,error}=await supabase.functions.invoke("sparkle-sms-catalog",{body:{action:"countries",engine:document.querySelector("#pricing-provider")?.value==="smsbower"?"2":"1"}});
  if(error)throw error;
  adminCountries=[{code:"*",name:"All countries (*)"},...(data?.countries||[])];
 }catch(error){console.warn("Admin country catalogue:",error);}
 pricingCountryPicker=mountSearchPicker("pricing-country-search","pricing-country-list",()=>adminCountries.filter(c=>c.code==="*"||(document.querySelector("#pricing-provider")?.value==="virtualsms"?c.code!=="US":document.querySelector("#pricing-provider")?.value==="smsbower"?true:c.code==="US")),c=>c.code+" "+countryAliases(c),c=>countryFlag(c.code)+" "+c.name,c=>{
  document.querySelector("#pricing-country").value=c.code;
  void loadAdminPricingServices();
 });
 pricingServicePicker=mountSearchPicker("pricing-service-search","pricing-service-list",()=>adminServices,s=>s.code,s=>s.name,s=>{
  document.querySelector("#pricing-service").value=s.code;
 },s=>s.code==="*"?null:s);
 const countryValue=document.querySelector("#pricing-country").value||"*";
 const initial=adminCountries.find(c=>c.code===countryValue)||adminCountries[0];
 document.querySelector("#pricing-country").value=initial.code;
 pricingCountryPicker.setValue(initial.code==="*"?"🌍 "+initial.name:countryFlag(initial.code)+" "+initial.name);
 await loadAdminPricingServices();
}
async function loadAdminPricingServices(){
 const provider=document.querySelector("#pricing-provider")?.value||"fetchsms";
 const country=document.querySelector("#pricing-country")?.value||"*";
 const input=document.querySelector("#pricing-service-search");if(!input)return;
 if(country==="*"){adminServices=[{code:"*",name:"All services (*)"}];pricingServicePicker?.render();document.querySelector("#pricing-service").value="*";pricingServicePicker?.setValue("All services (*)");return;}
 if((provider==="virtualsms"&&country==="US")||(provider!=="virtualsms"&&provider!=="smsbower"&&country!=="US")){
  adminServices=[{code:"*",name:"All services (*)"}];pricingServicePicker?.render();document.querySelector("#pricing-service").value="*";pricingServicePicker?.setValue("All services (*)");return;
 }
 const mode=provider==="textverified"?"usa":"all";const engine=provider==="smsbower"?"2":"1";
 input.placeholder="Loading available services…";
 try{
  const {data,error}=await supabase.functions.invoke("sparkle-sms-catalog",{body:{action:"admin-services",country,mode,engine}});
  if(error){let detail="";try{detail=(await error.context.clone().json())?.error||"";}catch{}throw new Error(detail||error.message);}
  adminServices=[{code:"*",name:"All services (*)"},...(data?.services||[]).map(s=>({code:String(s.code),name:s.name,icon:s.icon}))];
 }catch(error){adminServices=[{code:"*",name:"All services (*)"}];console.warn("Admin service catalogue:",error);}
 input.placeholder="Choose or search service…";
 pricingServicePicker?.render();
 const current=document.querySelector("#pricing-service").value||"*";
 const selected=adminServices.find(s=>s.code===current)||adminServices[0];
 document.querySelector("#pricing-service").value=selected.code;pricingServicePicker?.setValue(selected.name);
}
document.querySelector("#pricing-provider")?.addEventListener("change",()=>{
 const provider=document.querySelector("#pricing-provider").value;
 if(provider==="smsbower"){document.querySelector("#pricing-country").value="*";pricingCountryPicker?.setValue("All countries (*)");void loadAdminPricingCatalog();return;}
 if(provider==="virtualsms"&&document.querySelector("#pricing-country").value==="US"){document.querySelector("#pricing-country").value="*";pricingCountryPicker?.setValue("All countries (*)");}
 if(provider!=="virtualsms"&&document.querySelector("#pricing-country").value!=="US"){document.querySelector("#pricing-country").value="US";pricingCountryPicker?.setValue("🇺🇸 United States");}
 void loadAdminPricingServices();
});

async function loadPricingRules(){
 if(!pricingList)return;
 note(pricingList,"Loading pricing rules…");
 try{
  const data=await invokeOrder({action:"pricing-list"});const rules=data.rules||[];pricingList.replaceChildren();
  if(!rules.length){note(pricingList,"No pricing rules are configured.");return;}
  for(const rule of rules){
   const row=document.createElement("article");row.className="app-list-row";
   const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small");
   title.textContent=rule.provider_key+" · "+rule.country_iso+" · "+rule.service_code;
   meta.textContent=rule.pricing_mode==="fixed"?"Fixed price: "+money(rule.fixed_price_kobo):"Markup: "+Number(rule.markup_percent).toLocaleString("en-NG")+"%";
   info.append(title,meta);
   const edit=document.createElement("button");edit.type="button";edit.className="app-button secondary";edit.textContent="Edit";
   edit.addEventListener("click",()=>{document.querySelector("#pricing-provider").value=rule.provider_key;document.querySelector("#pricing-country").value=rule.country_iso;document.querySelector("#pricing-service").value=rule.service_code;document.querySelector("#pricing-mode").value=rule.pricing_mode;document.querySelector("#pricing-markup").value=rule.markup_percent;document.querySelector("#pricing-fixed").value=rule.fixed_price_kobo?Number(rule.fixed_price_kobo)/100:"";syncPricingMode();pricingForm.scrollIntoView({behavior:"smooth",block:"start"});});
   row.append(info,edit);pricingList.append(row);
  }
 }catch(error){note(pricingList,error.message||"Pricing rules could not be loaded.");}
}
pricingForm?.addEventListener("submit",async event=>{
 event.preventDefault();const button=document.querySelector("#pricing-save");button.disabled=true;button.textContent="Saving…";
 try{
  await invokeOrder({action:"pricing-save",provider_key:document.querySelector("#pricing-provider").value,country_iso:document.querySelector("#pricing-country").value.trim(),service_code:document.querySelector("#pricing-service").value.trim()||"*",pricing_mode:document.querySelector("#pricing-mode").value,markup_percent:Number(document.querySelector("#pricing-markup").value),fixed_price_ngn:Number(document.querySelector("#pricing-fixed").value)});
  showPricingMessage("Pricing rule saved.", "success");await loadPricingRules();
 }catch(error){showPricingMessage(error.message||"Pricing rule could not be saved.","error");}
 finally{button.disabled=false;button.textContent="Save pricing rule";}
});
if(pricingList){void loadPricingRules();void loadAdminPricingCatalog();}

async function loadAdminSmsOrders(){
 const box=document.querySelector("#admin-sms-orders");if(!box)return;
 note(box,"Loading SMS orders…");
 try{
  const data=await invokeOrder({action:"admin-orders"}),orders=data.orders||[];box.replaceChildren();
  if(!orders.length){note(box,"No BojexSim SMS orders have been placed yet.");return;}
  box.className="app-list";
  for(const order of orders){
   const row=document.createElement("article");row.className="app-panel";row.style.marginTop="0";
   const title=document.createElement("h2");title.textContent=order.service_name+" · "+order.country_name;
   const meta=document.createElement("p");meta.className="app-panel-intro";meta.textContent=[order.provider_key,order.phone_number||"Number pending","User "+String(order.user_id).slice(0,8),new Date(order.created_at).toLocaleString("en-NG")].join(" · ");
   const status=document.createElement("div");status.className="provider-region";status.textContent=String(order.status).toUpperCase()+" · "+money(order.customer_price_kobo);
   row.append(title,meta,status);
   if(order.otp_code){const code=document.createElement("p");code.style.color="#8de5f4";code.textContent="SMS code: "+order.otp_code;row.append(code);}
   if(order.sms_text){const sms=document.createElement("p");sms.style.fontSize="10px";sms.textContent=order.sms_text;row.append(sms);}
   if(order.provider_order_id&&["waiting","unknown","creating"].includes(order.status)){
    const refresh=document.createElement("button");refresh.type="button";refresh.className="app-button secondary";refresh.textContent="Check provider status";
    refresh.addEventListener("click",async()=>{refresh.disabled=true;refresh.textContent="Checking…";try{await invokeOrder({action:"status",order_id:order.id});await loadAdminSmsOrders();}catch(error){refresh.disabled=false;refresh.textContent="Try again";void showNotice({title:"Status check failed",message:error.message||"Status check failed."});}});
    row.append(refresh);
   }
   box.append(row);
  }
 }catch(error){note(box,error.message||"SMS order records could not be loaded.");}
}
if(document.querySelector("#admin-sms-orders"))void loadAdminSmsOrders();

function orderStatusLabel(value){
 const labels={waiting:"Waiting for SMS",unknown:"Confirming number",creating:"Preparing number",received:"Verification successful",completed:"Verification successful",expired:"Expired",failed:"Failed",cancelled:"Cancelled · Refunded",refunded:"Refunded"};
 return labels[String(value||"").toLowerCase()]||"In progress";
}
async function loadDashboardSmsOrders(){
 const box=document.querySelector("#dashboard-sms-orders");if(!box)return;
 note(box,"Loading your latest number orders…");
 try{
  const data=await invokeOrder({action:"orders"}),orders=(data.orders||[]).slice(0,4);box.replaceChildren();
  if(!orders.length){note(box,"No number orders yet. Your purchases will appear here.");return;}
  box.className="activity-feed";
  for(const order of orders){
   const card=document.createElement("a");card.className="activity-order-card";card.href="inbox.html";
   const top=document.createElement("div");top.className="activity-order-top";
   const identity=document.createElement("div");identity.className="activity-order-identity";
   const service=document.createElement("strong");appendServiceIcon(service,{name:order.service_name,icon:order.service_icon});service.append(document.createTextNode(order.service_name||"Virtual number"));
   const country=document.createElement("span");country.textContent=countryFlag(order.country_iso)+" "+(order.country_name||"Destination");
   identity.append(service,country);
   const status=document.createElement("span");status.className="activity-status status-"+String(order.status||"pending").toLowerCase();status.textContent=orderStatusLabel(order.status);
   top.append(identity,status);
   const bottom=document.createElement("div");bottom.className="activity-order-bottom";
   const number=document.createElement("span");number.className="activity-order-number";number.textContent=order.phone_number||"Number confirmation pending";
   const date=document.createElement("span");date.className="activity-order-date";date.textContent=order.created_at?new Date(order.created_at).toLocaleString("en-NG",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"Recent order";
   const price=document.createElement("strong");price.className="activity-order-price";price.textContent=money(order.customer_price_kobo);
   bottom.append(number,date,price);card.append(top,bottom);box.append(card);
  }
 }catch(error){note(box,"Your number activity could not be loaded. Please refresh to try again.");console.warn("BojexSim dashboard number activity:",error);}
}

if(document.querySelector("#dashboard-sms-orders"))void loadDashboardSmsOrders();
async function watchLiveSmsOrderUpdates(){
 try{
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return;
  supabase.channel("bjverify-live-sms-orders-"+user.id)
   .on("postgres_changes",{event:"UPDATE",schema:"public",table:"sparkle_sms_orders",filter:"user_id=eq."+user.id},payload=>{
    const order=payload.new||{};
    const state=String(order.status||"").toLowerCase();
    if(state==="cancelled"||state==="refunded"){
     shownPurchasePopupOrders.add(order.id);
     if(!order.otp_code&&!order.sms_text&&!shownCancelPopupOrders.has(order.id)){shownCancelPopupOrders.add(order.id);showNumberPopup(order,"cancel");}
    }else if(order.otp_code||order.sms_text){
     if(!shownCodePopupOrders.has(order.id)){shownCodePopupOrders.add(order.id);showNumberPopup(order,"code");}
    }else if(["waiting","unknown","creating"].includes(state)&&order.phone_number&&!shownPurchasePopupOrders.has(order.id)){
     shownPurchasePopupOrders.add(order.id);showNumberPopup(order,"purchase");
    }
   }).subscribe();
 }catch(error){console.warn("BojexSim live SMS updates are unavailable:",error);}
}
void watchLiveSmsOrderUpdates();
