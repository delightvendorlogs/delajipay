import {createClient} from "https://esm.sh/@supabase/supabase-js@2.81.1";
const supabase=createClient("https://fgkkzxfaxgkkcbkwbamx.supabase.co","sb_publishable_ImuiMjql4SAceGSyvvgeww_YPC9X4I_",{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id);
const money=k=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",minimumFractionDigits:2}).format(Number(k||0)/100);
let config={servers:{server1:{enabled:true},server2:{enabled:true,max_pools:100}},services:{},pools:{},server_pricing:{},pool_pricing:{}};
const countryCache=new Map(),serviceCache=new Map();
const serviceManagementSelect=document.createElement("select");serviceManagementSelect.id="service-management-internal";
function note(message,kind="info"){const n=$("board-message");n.hidden=false;n.textContent=message;n.dataset.kind=kind;}
async function invoke(name,body){
 const {data,error}=await supabase.functions.invoke(name,{body});
 if(error){let message=error.message;try{message=(await error.context.clone().json())?.error||message;}catch{}throw new Error(message);}
 if(data?.success===false)throw new Error(data.error||"The request could not be completed.");
 return data||{};
}
async function adminCheck(){
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session){location.replace("login.html?next=admin-sms-board.html");throw new Error("Authentication required");}
 let isAdmin=session.user.app_metadata?.role==="admin";
if(!isAdmin){try{const {data}=await supabase.rpc("is_admin");isAdmin=data===true||data==="true"||(Array.isArray(data)&&data.some(x=>x===true));}catch{}}
if(!isAdmin){try{const {data:row}=await supabase.from("admin_users").select("user_id").eq("user_id",session.user.id).maybeSingle();isAdmin=!!row;}catch{}}
if(!isAdmin){location.replace("dashboard.html");throw new Error("Administrator access required");}
}
function options(select,items,placeholder,value,label){
 select.replaceChildren(new Option(placeholder,""));
 for(const item of items)select.add(new Option(label(item),value(item)));
}

function searchableSelect(select){
 if(!select||select.dataset.searchableReady==="true")return;
 select.dataset.searchableReady="true";
 const wrap=document.createElement("div");wrap.className="board-search-select";
 const input=document.createElement("input");input.type="search";input.autocomplete="off";input.placeholder="Search country or service…";input.setAttribute("aria-label","Search "+(select.id.includes("country")?"countries":"services"));input.setAttribute("aria-expanded","false");
 const list=document.createElement("div");list.className="board-search-options";list.hidden=true;list.setAttribute("role","listbox");
 wrap.append(input,list);select.insertAdjacentElement("beforebegin",wrap);select.hidden=true;select.setAttribute("aria-hidden","true");
 const close=()=>{list.hidden=true;input.setAttribute("aria-expanded","false");};
 const choose=option=>{if(!option)return;select.value=option.value;input.value=option.textContent.trim();close();select.dispatchEvent(new Event("change",{bubbles:true}));};
 const render=()=>{
  const q=input.value.trim().toLocaleLowerCase();
  list.replaceChildren();
  const matches=[...select.options].filter(o=>o.value&&o.textContent.toLocaleLowerCase().includes(q)).slice(0,80);
  if(!matches.length){const empty=document.createElement("div");empty.className="board-search-empty";empty.textContent="No matching results";list.append(empty);}
  else matches.forEach(option=>{const button=document.createElement("button");button.type="button";button.className="board-search-option";button.setAttribute("role","option");button.textContent=option.textContent.trim();button.addEventListener("click",()=>choose(option));list.append(button);});
  list.hidden=false;input.setAttribute("aria-expanded","true");
 };
 const sync=()=>{const option=select.selectedOptions?.[0];input.value=option&&option.value?option.textContent.trim():"";};
 input.addEventListener("focus",render);input.addEventListener("input",render);
 input.addEventListener("keydown",event=>{if(event.key==="Escape"){close();sync();}else if(event.key==="Enter"){event.preventDefault();const first=list.querySelector(".board-search-option");if(first){const option=[...select.options].find(o=>o.textContent.trim()===first.textContent);choose(option);}}else if(event.key==="ArrowDown"&&list.hidden){render();}});
 input.addEventListener("blur",()=>{window.setTimeout(close,140);});
 select.addEventListener("change",sync);
 new MutationObserver(()=>{sync();if(!list.hidden)render();}).observe(select,{childList:true,subtree:true,characterData:true});
 sync();
}
function addBoardSearchStyles(){
 if(document.getElementById("board-search-select-styles"))return;
 const style=document.createElement("style");style.id="board-search-select-styles";
 style.textContent=".board-search-select{position:relative;width:100%;min-width:0}.board-search-select input{width:100%;min-height:43px;padding:10px 12px;border:1px solid #38516f;border-radius:9px;background:#0a1830;color:#eef6ff;font:inherit;outline:none}.board-search-select input:focus{border-color:#60c7e6;box-shadow:0 0 0 3px #35b8e51c}.board-search-options{position:absolute;z-index:200;top:calc(100% + 5px);left:0;right:0;max-height:260px;overflow:auto;padding:5px;border:1px solid #38516f;border-radius:10px;background:#0b192b;box-shadow:0 14px 35px #0009}.board-search-options[hidden]{display:none}.board-search-option{display:block;width:100%;padding:10px;border:0;border-radius:7px;background:transparent;color:#eaf3ff;text-align:left;font:inherit;cursor:pointer}.board-search-option:hover,.board-search-option:focus{background:#183654;outline:none}.board-search-empty{padding:12px;color:#9aabc4;font-size:12px}";
 document.head.append(style);
}

function serverKeyFrom(id){return $(id).value;}
function engineFor(server){return server==="server2"?"2":"1";}
async function loadCountries(server,select){
 if(server==="usa-tab"){
  const list=[{code:"US",name:"United States",id:""}];countryCache.set(select.id,list);options(select,list,"Choose country",x=>x.code,x=>x.name);select.value="US";return list;
 }
 select.disabled=true;select.replaceChildren(new Option("Loading countries…",""));
 try{
  const data=await invoke("sparkle-sms-catalog",{action:"admin-countries",engine:engineFor(server)});
  const list=data.countries||[];countryCache.set(select.id,list);options(select,list,"Choose country",x=>x.code,x=>(x.flag?x.flag+" ":"")+x.name);select.disabled=!list.length;
  if(list.length)select.value=list[0].code;
  return list;
 }finally{select.disabled=false;}
}
function selectedCountry(select){return (countryCache.get(select.id)||[]).find(x=>x.code===select.value)||null;}
async function loadServices(server,countrySelect,serviceSelect){
 const country=selectedCountry(countrySelect);if(!country){options(serviceSelect,[],"Choose a country first",x=>x.ref,x=>x.name);return [];}
 serviceSelect.disabled=true;serviceSelect.replaceChildren(new Option("Loading services…",""));
 try{
  const data=await invoke("sparkle-sms-catalog",{action:"admin-services",country:country.code,mode:server==="usa-tab"?"usa":"all",engine:engineFor(server),country_id:country.id||""});
  const list=data.services||[];serviceCache.set(serviceSelect.id,list);
  options(serviceSelect,list,"Choose service",x=>x.ref,x=>x.name+" · "+(x.is_active===false?"Disabled":"Enabled"));
  if(list.length)serviceSelect.value=list[0].ref;
  return list;
 }finally{serviceSelect.disabled=false;}
}
function serviceByRef(select){return (serviceCache.get(select.id)||[]).find(x=>x.ref===select.value)||null;}
async function saveBoard(payload){const data=await invoke("sparkle-sms-orders",{action:"admin-board-save",...payload});config=data.config||config;renderServerConfig();return data;}
function renderServerConfig(){
 $("server1-enabled").checked=config.servers?.server1?.enabled!==false;
 $("server2-enabled").checked=config.servers?.server2?.enabled!==false;
 $("server2-max-pools").value=String(config.servers?.server2?.max_pools??100);
}
async function loadConfig(){const data=await invoke("sparkle-sms-orders",{action:"admin-board-get"});config=data.config||config;renderServerConfig();}
async function loadServiceList(){
 const server=serverKeyFrom("service-server"),countrySelect=$("service-country");
 const services=await loadServices(server,countrySelect,serviceManagementSelect);
 const box=$("service-list");box.replaceChildren();
 if(!services.length){const empty=document.createElement("div");empty.className="app-empty";empty.textContent="No live services were returned for this country. Check provider inventory and credentials.";box.append(empty);return;}
 for(const service of services){
  const row=document.createElement("article");row.className="board-item";row.dataset.search=(String(service.name||"")+" "+String(service.code||"")).toLocaleLowerCase();
  const detail=document.createElement("div"),name=document.createElement("strong"),meta=document.createElement("small"),state=document.createElement("span");
  name.textContent=service.name;meta.textContent="Service code: "+service.code;state.className="board-status "+(service.is_active===false?"off":"on");state.textContent=service.is_active===false?"Disabled":"Enabled";
  detail.append(name,meta);
  const actions=document.createElement("div");actions.className="board-item-actions";
  const toggle=document.createElement("button");toggle.type="button";toggle.className="btn secondary";toggle.textContent=service.is_active===false?"Enable service":"Disable service";
  toggle.addEventListener("click",async()=>{toggle.disabled=true;try{await saveBoard({kind:"service",server_key:server,country_iso:countrySelect.value,service_code:service.code,enabled:service.is_active===false});note(service.name+" availability saved.","success");await loadServiceList();}catch(e){note(e.message,"error");toggle.disabled=false;}});
  actions.append(state.cloneNode(true),toggle);row.append(detail,actions);box.append(row);
 }

}
function fillPriceForm(){
 const server=$("price-server").value,country=$("price-country").value,service=serviceByRef($("price-service"));
 if(!service)return;
 const rule=config.server_pricing?.[server+"|"+country+"|"+service.code];
 $("server-price-mode").value=rule?.pricing_mode||"markup";
 $("server-price-markup").value=String(rule?.markup_percent??100);
 $("server-price-fixed").value=rule?.fixed_price_kobo?String(Number(rule.fixed_price_kobo)/100):"";
}
async function loadPricingServices(){
 const server=$("price-server").value,cs=$("price-country");
 const list=await loadServices(server,cs,$("price-service"));
 fillPriceForm();return list;
}
async function loadPoolServices(){
 const country=$("pool-country"),list=await loadServices("server2",country,$("pool-service"));
 return list;
}
async function loadPools(){
 const country=$("pool-country").value,service=serviceByRef($("pool-service")),box=$("pool-list");
 if(!country||!service){box.innerHTML='<div class="app-empty">Choose a country and service first.</div>';return;}
 box.innerHTML='<div class="app-empty">Loading live pools…</div>';
 try{
  const data=await invoke("sparkle-sms-orders",{action:"admin-pools",catalogue:"all",country_iso:country,service_ref:service.ref});
  $("pool-preferred-tier").value=config.preferred_tiers?.["server2|"+country+"|"+service.code]||"";
  box.replaceChildren();
  if(!data.pools?.length){const e=document.createElement("div");e.className="app-empty";e.textContent="No live pools were returned for this service.";box.append(e);return;}
  for(const pool of data.pools){
   const row=document.createElement("article");row.className="board-item";
   const detail=document.createElement("div"),name=document.createElement("strong"),meta=document.createElement("small"),status=document.createElement("span");
   name.textContent=pool.label+" · "+(pool.stock||0)+" available";
   meta.textContent="Pool ID "+pool.id+" · Provider cost $"+Number(pool.provider_cost_usd||0).toFixed(4)+" · Current price "+money(pool.customer_price_kobo);
   status.className="board-status "+(pool.enabled?"on":"off");status.textContent=pool.enabled?(pool.within_display_limit?"Enabled · Customer-visible":"Enabled · Beyond display limit"):"Disabled";
   detail.append(name,meta,status);
   const actions=document.createElement("div");actions.className="board-item-actions";
   const toggle=document.createElement("button");toggle.type="button";toggle.className="btn secondary";toggle.textContent=pool.enabled?"Hide pool":"Enable pool";
   toggle.addEventListener("click",async()=>{toggle.disabled=true;try{await saveBoard({kind:"pool",server_key:"server2",country_iso:country,service_code:service.code,pool_id:String(pool.id),enabled:!pool.enabled});note("Pool availability saved.","success");await loadPools();}catch(e){note(e.message,"error");toggle.disabled=false;}});
   actions.append(toggle);
   const price=document.createElement("div");price.className="board-price";
   const modeLabel=document.createElement("label");modeLabel.textContent="Price mode";const mode=document.createElement("select");mode.add(new Option("Markup %","markup"));mode.add(new Option("Fixed ₦","fixed"));mode.value=config.pool_pricing?.["server2|"+country+"|"+service.code+"|"+pool.id]?.pricing_mode||"markup";modeLabel.append(mode);
   const markupLabel=document.createElement("label");markupLabel.textContent="Markup %";const markup=document.createElement("input");markup.type="number";markup.min="0";markup.max="1000";markup.step="0.01";markup.value=String(config.pool_pricing?.["server2|"+country+"|"+service.code+"|"+pool.id]?.markup_percent??config.server_pricing?.["server2|"+country+"|"+service.code]?.markup_percent??100);markupLabel.append(markup);
   const fixedLabel=document.createElement("label");fixedLabel.textContent="Fixed price ₦";const fixed=document.createElement("input");fixed.type="number";fixed.min="1";fixed.step="0.01";const saved=config.pool_pricing?.["server2|"+country+"|"+service.code+"|"+pool.id];fixed.value=saved?.fixed_price_kobo?String(Number(saved.fixed_price_kobo)/100):"";fixedLabel.append(fixed);
   const save=document.createElement("button");save.type="button";save.className="btn";save.textContent="Save pool price";
   save.addEventListener("click",async()=>{save.disabled=true;try{await saveBoard({kind:"pool-pricing",country_iso:country,service_code:service.code,pool_id:String(pool.id),pricing_mode:mode.value,markup_percent:Number(markup.value),fixed_price_ngn:Number(fixed.value)});note("Pool-specific price saved.","success");await loadPools();}catch(e){note(e.message,"error");save.disabled=false;}});
   const tierLabel=document.createElement("label");tierLabel.textContent="Admin tier";const tier=document.createElement("input");tier.type="text";tier.maxLength=40;tier.placeholder="e.g. economy";tier.value=pool.tier||"";tierLabel.append(tier);
   const saveTier=document.createElement("button");saveTier.type="button";saveTier.className="btn secondary";saveTier.textContent="Save tier";
   saveTier.addEventListener("click",async()=>{saveTier.disabled=true;try{await saveBoard({kind:"pool-tier",server_key:"server2",country_iso:country,service_code:service.code,pool_id:String(pool.id),tier:tier.value.trim()});note("Pool tier saved.","success");await loadPools();}catch(e){note(e.message,"error");saveTier.disabled=false;}});
   price.append(modeLabel,markupLabel,fixedLabel,save,tierLabel,saveTier);row.append(detail,actions,price);box.append(row);
  }
 }catch(e){box.innerHTML='<div class="app-empty"></div>';box.firstElementChild.textContent=e.message;note(e.message,"error");}
}
async function setupSelects(){
 await loadCountries("server1",$("service-country"));await loadServiceList();
 await loadCountries("server1",$("price-country"));await loadPricingServices();
 await loadCountries("server2",$("pool-country"));await loadPoolServices();
}
$("save-server-settings").addEventListener("click",async()=>{
 const button=$("save-server-settings"),max=Number($("server2-max-pools").value);
 if(!Number.isInteger(max)||max<1||max>100){note("Maximum visible pools must be a whole number from 1 to 100.","error");return;}
 button.disabled=true;
 try{
  await saveBoard({kind:"server",server_key:"server1",enabled:$("server1-enabled").checked});
  await saveBoard({kind:"server",server_key:"server2",enabled:$("server2-enabled").checked,max_pools:max});
  note("Server availability and maximum pool display saved.","success");
 }catch(e){note(e.message,"error");}
 finally{button.disabled=false;}
});
$("service-server").addEventListener("change",async()=>{try{await loadCountries(serverKeyFrom("service-server"),$("service-country"));await loadServiceList();}catch(e){note(e.message,"error");}});
$("service-country").addEventListener("change",()=>loadServiceList().catch(e=>note(e.message,"error")));
$("service-filter").addEventListener("input",()=>{const q=$("service-filter").value.trim().toLocaleLowerCase();$("service-list").querySelectorAll(".board-item").forEach(row=>{row.hidden=!!q&&!row.dataset.search.includes(q);});});
$("load-services").addEventListener("click",()=>loadServiceList().catch(e=>note(e.message,"error")));
$("price-server").addEventListener("change",async()=>{try{await loadCountries(serverKeyFrom("price-server"),$("price-country"));await loadPricingServices();}catch(e){note(e.message,"error");}});
$("price-country").addEventListener("change",()=>loadPricingServices().catch(e=>note(e.message,"error")));
$("price-service").addEventListener("change",fillPriceForm);
$("server-price-mode").addEventListener("change",()=>{const fixed=$("server-price-mode").value==="fixed";$("server-price-markup").disabled=fixed;$("server-price-fixed").disabled=!fixed;});
$("save-server-price").addEventListener("click",async()=>{
 const server=$("price-server").value,country=$("price-country").value,service=serviceByRef($("price-service"));
 if(!service){note("Choose a service before saving its server price.","error");return;}
 const button=$("save-server-price");button.disabled=true;
 try{await saveBoard({kind:"server-pricing",server_key:server,country_iso:country,service_code:service.code,pricing_mode:$("server-price-mode").value,markup_percent:Number($("server-price-markup").value),fixed_price_ngn:Number($("server-price-fixed").value)});note("Server-specific price saved.","success");}
 catch(e){note(e.message,"error");}
 finally{button.disabled=false;}
});
$("pool-country").addEventListener("change",async()=>{try{await loadPoolServices();$("pool-list").innerHTML='<div class="app-empty">Choose a service and load its pools.</div>';}catch(e){note(e.message,"error");}});
$("pool-service").addEventListener("change",()=>{$("pool-list").innerHTML='<div class="app-empty">Press Load pools to view this service inventory.</div>';});
$("load-pools").addEventListener("click",loadPools);
$("save-preferred-tier").addEventListener("click",async()=>{
 const country=$("pool-country").value,service=serviceByRef($("pool-service"));
 if(!service){note("Choose a Server 2 service first.","error");return;}
 const button=$("save-preferred-tier");button.disabled=true;
 try{await saveBoard({kind:"preferred-tier",server_key:"server2",country_iso:country,service_code:service.code,tier:$("pool-preferred-tier").value.trim()});note("Preferred pool tier saved. Matching pools will be prioritised for customers.","success");await loadPools();}
 catch(e){note(e.message,"error");}
 finally{button.disabled=false;}
});
addBoardSearchStyles();
["price-country","price-service","service-country","pool-country","pool-service"].forEach(id=>searchableSelect($(id)));
await adminCheck();
try{await loadConfig();await setupSelects();$("server-price-mode").dispatchEvent(new Event("change"));note("SMS board settings loaded. Server, service, pool and pricing controls are ready.","success");}
catch(e){note(e.message||"The SMS board could not be loaded.","error");}
