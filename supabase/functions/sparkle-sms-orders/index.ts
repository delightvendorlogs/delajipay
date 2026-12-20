import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCountryCallingCode, parsePhoneNumberFromString } from "npm:libphonenumber-js@1.11.20/max";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const VIRTUALSMS_API_KEY = Deno.env.get("VIRTUALSMS_API_KEY") ?? "";
const FETCHSMS_API_KEY = Deno.env.get("FETCHSMS_API_KEY") ?? "";
const TEXTVERIFIED_API_USERNAME = Deno.env.get("TEXTVERIFIED_API_USERNAME") ?? "";
const TEXTVERIFIED_API_KEY = Deno.env.get("TEXTVERIFIED_API_KEY") ?? "";
const SMSBOWER_API_KEY = Deno.env.get("SMSBOWER_API_KEY") ?? "";
const SMSBOWER_URL = "https://smsbower.page/stubs/handler_api.php";
async function smsBowerRequest(params:Record<string,string|number>){if(!SMSBOWER_API_KEY)throw new Error("SMSBower access is not configured.");const url=new URL(SMSBOWER_URL);url.searchParams.set("api_key",SMSBOWER_API_KEY);for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));let response:Response;try{response=await fetch(url.toString(),{headers:{Accept:"application/json,text/plain,*/*"}});}catch{throw new Error("SMSBower connection could not be confirmed.");}const raw=await response.text();if(!response.ok){const e=new Error("SMSBower request failed.");(e as any).status=response.status;throw e;}try{return JSON.parse(raw);}catch{return raw.trim();}}
function smsPrices(raw:any){const found:any[]=[];const visit=(node:any,key="")=>{if(!node||typeof node!=="object")return;if(Array.isArray(node)){node.forEach(x=>visit(x));return;}const cost=num(node.price??node.cost??node.activationCost),stock=num(node.count??node.stock),id=str(node.provider_id,node.providerId,node.provider,node.id,key);if(id&&id!=="0"&&cost>0&&stock>0)found.push({id,cost,stock:Math.floor(stock)});for(const [k,v] of Object.entries(node))if(!["price","cost","count","stock","provider_id","providerId","provider","id","activationCost"].includes(k))visit(v,k);};visit(raw);const map=new Map();for(const p of found){const old=map.get(p.id);if(!old||p.cost<old.cost)map.set(p.id,p);}return [...map.values()].sort((a,b)=>a.cost-b.cost||b.stock-a.stock);}


const VIRTUALSMS_BASE = "https://virtualsms.io/api/v1";
const FETCHSMS_BASE = "https://api.fetchsms.com/v1";
const TEXTVERIFIED_BASE = "https://www.textverified.com/api/pub/v2";
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
function json(data: unknown, status = 200) { return new Response(JSON.stringify(data), { status, headers: corsHeaders }); }
function str(...values: unknown[]): string {
  for (const v of values) if (typeof v === "string" && v.trim()) return v.trim();
  for (const v of values) if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}
function num(v: unknown, fallback = 0): number { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
function customerProviderError(error: unknown): "insufficient_funds" | "out_of_stock" | "pool_unavailable" | "" {
  const value = error as any;
  const detail = [value?.message, value?.data?.message, value?.data?.error, value?.data?.detail, value?.data?.code, JSON.stringify(value?.data ?? {})].filter(Boolean).join(" ").toLowerCase();
  if (/(insufficient|not enough|low)\s+(funds?|balance|credits?)|\b(balance|credit)\s+(is\s+)?(too\s+low|insufficient)|\binsufficient_funds?\b|\bno[ _-]?balance\b|\bno credits?\b|\baccount balance too low\b/.test(detail)) return "insufficient_funds";
  if (/(no[_ -]?numbers?|no[_ -]?number|out of stock|no stock|sold out|no inventory|no available numbers?|\bempty stock\b)/.test(detail)) return "out_of_stock";
  if (/(pool.{0,30}(unavailable|not available|busy|empty)|(?:server|provider|service).{0,35}(unavailable|not available|temporarily down|maintenance|overloaded)|(?:unavailable|not available|temporarily down|maintenance|overloaded).{0,35}(server|provider|service)|gateway timeout|bad gateway|service unavailable|max_price_exceeded|rate limit|too many requests)/.test(detail)) return "pool_unavailable";
  if ([429, 500, 502, 503, 504].includes(num(value?.status))) return "pool_unavailable";
  return "";
}
function customerProviderErrorMessage(kind: "insufficient_funds" | "out_of_stock" | "pool_unavailable") {
  if (kind === "insufficient_funds") return "Insufficient funds. Please contact support.";
  if (kind === "out_of_stock") return "Number currently out of stock. Please try again later.";
  return "Selected pool is unavailable. Please try another pool.";
}
function rows(data: any): any[] {
  if (Array.isArray(data)) return data;
  for (const key of ["data","results","services","orders","messages","sms"]) if (Array.isArray(data?.[key])) return data[key];
  return [];
}
async function hasAdminAccess(user:any):Promise<boolean>{
 if(user?.app_metadata?.role==="admin")return true;
 const {data,error}=await admin.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
 return !error&&!!data;
}
async function getUser(req: Request) {
  const authorization = req.headers.get("Authorization");
  if (!authorization) throw new Error("Please sign in to continue.");
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authorization } }, auth: { persistSession:false, autoRefreshToken:false } });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Your session has expired. Please sign in again.");
  return data.user;
}
async function requestJson(url: string, headers: Record<string,string> = {}, options: RequestInit = {}) {
  let response: Response;
  try { const hasBody=options.body!==undefined&&options.body!==null; response = await fetch(url, { ...options, headers: { Accept:"application/json", ...(hasBody?{"Content-Type":"application/json"}:{}), ...headers, ...((options.headers || {}) as Record<string,string>) } }); }
  catch (e) { const error = new Error("Provider connection could not be confirmed."); (error as any).status = 0; throw error; }
  const raw = await response.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }
  if (!response.ok || data?.success === false) { const status=response.status>=400?response.status:400; const error = new Error(str(data?.detail,data?.message,data?.error,"Provider request failed ("+status+").")); (error as any).status=status; (error as any).data=data; (error as any).retryAfterSeconds=num(response.headers.get("retry-after"),0); throw error; }
  return data;
}
async function virtualRequest(path: string, options: RequestInit = {}) {
  if (!VIRTUALSMS_API_KEY) throw new Error("VirtualSMS API key is not configured.");
  return requestJson(VIRTUALSMS_BASE+path,{ "X-API-Key":VIRTUALSMS_API_KEY, ...(options.headers as Record<string,string>||{}) },options);
}
async function fetchRequest(path: string, options: RequestInit = {}, authenticated = true) {
  if (authenticated && !FETCHSMS_API_KEY) throw new Error("Fetch SMS API key is not configured.");
  return requestJson(FETCHSMS_BASE+path,authenticated?{Authorization:"Bearer "+FETCHSMS_API_KEY}: {},options);
}
let tvToken="",tvTokenExpires=0;
async function getTvToken(force=false) {
  if (!TEXTVERIFIED_API_USERNAME || !TEXTVERIFIED_API_KEY) throw new Error("TextVerified credentials are not configured.");
  if (!force && tvToken && Date.now()<tvTokenExpires) return tvToken;
  const data=await requestJson(TEXTVERIFIED_BASE+"/auth",{"X-API-KEY":TEXTVERIFIED_API_KEY,"X-API-USERNAME":TEXTVERIFIED_API_USERNAME},{method:"POST"});
  tvToken=str(data?.token,data?.access_token,data?.data?.token);
  if(!tvToken)throw new Error("TextVerified did not return an access token.");
  tvTokenExpires=Date.now()+50*60*1000;return tvToken;
}
async function tvRequest(path:string,options:RequestInit={}) {
  let token=await getTvToken();
  try { return await requestJson(TEXTVERIFIED_BASE+path,{Authorization:"Bearer "+token},options); }
  catch(error) {
    if(num((error as any)?.status)!==401)throw error;
    token=await getTvToken(true);
    return await requestJson(TEXTVERIFIED_BASE+path,{Authorization:"Bearer "+token},options);
  }
}
async function fxRate():Promise<number>{
  for(const url of ["https://open.er-api.com/v6/latest/USD","https://api.frankfurter.dev/v1/latest?base=USD&symbols=NGN"]){
    try{const r=await fetch(url);if(!r.ok)continue;const d=await r.json();const rate=num(d?.rates?.NGN);if(rate>0)return rate;}catch{}
  }
  throw new Error("The current USD to NGN exchange rate is unavailable.");
}
async function pricingRule(provider:string,country:string,service:string){
  const {data,error}=await admin.from("sparkle_sms_pricing_rules").select("country_iso,service_code,pricing_mode,markup_percent,fixed_price_kobo").eq("provider_key",provider).eq("is_active",true);
  if(error)throw new Error("Unable to load the current number pricing rules.");
  const rules=data||[];
  const serverKey=provider==="smsbower"?"server2":provider==="textverified"?"usa-tab":"server1";
  const board=await loadSmsBoardConfig();
  const boardRule=board.server_pricing?.[serverKey+"|"+country+"|"+service]
    ||board.server_pricing?.[serverKey+"|"+country+"|*"]
    ||board.server_pricing?.[serverKey+"|*|"+service]
    ||board.server_pricing?.[serverKey+"|*|*"];
  return boardRule||rules.find((r:any)=>r.country_iso===country&&r.service_code===service)
    ||rules.find((r:any)=>r.country_iso===country&&r.service_code==="*")
    ||rules.find((r:any)=>r.country_iso==="*"&&r.service_code===service)
    ||rules.find((r:any)=>r.country_iso==="*"&&r.service_code==="*")
    ||null;
}
async function quote(provider:string,country:string,service:string,serviceName:string,poolId=""){
  if(provider==="virtualsms"&&country==="US")throw new Error("USA orders must use Fetch SMS or TextVerified.");
  const board=await loadSmsBoardConfig(),serverKey=provider==="smsbower"?"server2":provider==="textverified"?"usa-tab":"server1";
  if(board.servers?.[serverKey]?.enabled===false)throw new Error("This SMS server is currently disabled.");
  const serviceConfigCode=provider==="smsbower"?service.split("|")[0]:service;
  if(board.services?.[serverKey+"|"+country+"|"+serviceConfigCode]===false)throw new Error("This service is currently disabled.");
  if(provider==="smsbower"){
    const [serviceCode,countryId]=service.split("|");
    if(!serviceCode||!/^\d+$/.test(countryId||""))throw new Error("Refresh the service list and choose again.");
    const raw=await smsBowerRequest({action:"getPricesV3",country:countryId,service:serviceCode});
    if(typeof raw==="string"&&(/^(BAD_KEY|BAD_SERVICE)/.test(raw)))throw new Error("The selected service is temporarily unavailable.");
    const countryBranch=raw?.[String(countryId)]??raw?.[String(countryId).toLowerCase()];
    const serviceBranch=countryBranch?.[String(serviceCode)]??countryBranch?.[String(serviceCode).toLowerCase()];
    const allPools=smsPrices(serviceBranch??(countryBranch?{}:raw));
    if(!allPools.length)throw new Error("Number currently out of stock. Please try again.");
    const max=Math.max(1,Math.min(100,Number(board.servers?.server2?.max_pools)||100));
    const enabledPools=allPools.filter((p:any)=>board.pools?.["server2|"+country+"|"+serviceCode+"|"+p.id]!==false).slice(0,max);
    if(!enabledPools.length)throw new Error("No pools are currently enabled for this service.");
    const pool=enabledPools.find((p:any)=>p.id===poolId)||(!poolId?enabledPools[0]:null);
    if(!pool)throw new Error("This pool is disabled or outside the customer pool limit.");
    const fx=await fxRate(),rule=await pricingRule(provider,country,serviceCode),markup=num(rule?.markup_percent,100);
    const poolsList=enabledPools.map((p:any,i:number)=>{
      const poolRule=board.pool_pricing?.["server2|"+country+"|"+serviceCode+"|"+p.id]||rule;
      const poolMarkup=num(poolRule?.markup_percent,markup);
      const price=poolRule?.pricing_mode==="fixed"&&poolRule.fixed_price_kobo?num(poolRule.fixed_price_kobo):Math.ceil(p.cost*fx*(1+poolMarkup/100)*100);
      return {id:p.id,label:board.pool_tiers?.["server2|"+country+"|"+serviceCode+"|"+p.id]||("Pool "+(i+1)),tier:board.pool_tiers?.["server2|"+country+"|"+serviceCode+"|"+p.id]||"",providerUsd:p.cost,stock:p.stock,customerPriceKobo:price};
    });
    const preferredTier=str(board.preferred_tiers?.["server2|"+country+"|"+serviceCode]);
    if(preferredTier)poolsList.sort((a:any,b:any)=>a.tier===preferredTier?-1:b.tier===preferredTier?1:0);
    const providerCostNgn=pool.cost*fx,poolRule=board.pool_pricing?.["server2|"+country+"|"+serviceCode+"|"+pool.id]||rule,poolMarkup=num(poolRule?.markup_percent,markup);
    const customerPriceKobo=poolRule?.pricing_mode==="fixed"&&poolRule.fixed_price_kobo?num(poolRule.fixed_price_kobo):Math.ceil(providerCostNgn*(1+poolMarkup/100)*100);
    return {provider,providerUsd:pool.cost,fx,providerCostKobo:Math.ceil(providerCostNgn*100),customerPriceKobo,markupPercent:poolMarkup,available:true,availabilityCount:pool.stock,serviceName:serviceName||serviceCode,providerId:pool.id,countryId,pools:poolsList};
  }
  if(["fetchsms","textverified"].includes(provider)&&country!=="US")throw new Error("This provider only supplies United States numbers.");
  let providerUsd=0,available=true,availabilityCount:number|null=null;
  if(provider==="fetchsms"){
    if(!/^[A-Za-z0-9_-]+$/.test(service))throw new Error("Please refresh the service list and choose a service again.");
    // Catalogue stock counts can lag. The live purchase endpoint is the stock authority.
    const [q,fx]=await Promise.all([
      fetchRequest("/services/quote?service="+encodeURIComponent(service)+"&mode=short",{},false),
      fxRate()
    ]);
    providerUsd=num(q?.total_cents,-1)/100;
    if(providerUsd<0)throw new Error("The selected service price is temporarily unavailable.");
    const rule=await pricingRule(provider,country,service);
    const providerCostNgn=providerUsd*fx;
    const customerPriceKobo=rule?.pricing_mode==="fixed"&&rule.fixed_price_kobo?num(rule.fixed_price_kobo):Math.ceil(providerCostNgn*(1+num(rule?.markup_percent,100)/100)*100);
    return {provider,providerUsd,fx,providerCostKobo:Math.ceil(providerCostNgn*100),customerPriceKobo,markupPercent:num(rule?.markup_percent,100),available:true,availabilityCount:null,serviceName:serviceName||service};
  }
  if(provider==="textverified"){
    const result=await tvRequest("/pricing/verifications",{method:"POST",body:JSON.stringify({serviceName:serviceName||service,areaCode:false,carrier:false,numberType:"mobile",capability:"sms"})});
    providerUsd=num(result?.price??result?.cost??result?.data?.price??result?.data?.cost,-1);
    if(providerUsd<0)throw new Error("TextVerified did not return a valid price.");
    const fx=await fxRate(),rule=await pricingRule(provider,country,service.toLowerCase());
    const providerCostNgn=providerUsd*fx;
    const customerPriceKobo=rule?.pricing_mode==="fixed"&&rule.fixed_price_kobo?num(rule.fixed_price_kobo):Math.ceil(providerCostNgn*(1+num(rule?.markup_percent,100)/100)*100);
    return {provider,providerUsd,fx,providerCostKobo:Math.ceil(providerCostNgn*100),customerPriceKobo,markupPercent:num(rule?.markup_percent,100),available:true,availabilityCount:null,serviceName:serviceName||service};
  }
  if(provider==="virtualsms"){
    const result=await virtualRequest("/price?service="+encodeURIComponent(service)+"&country="+encodeURIComponent(country));
    providerUsd=num(result?.price??result?.data?.price,-1);
    if(providerUsd<0)throw new Error("VirtualSMS did not return a valid price.");
    available=result?.available!==false&&result?.data?.available!==false;
    const fx=await fxRate(),rule=await pricingRule(provider,country,service);
    const providerCostNgn=providerUsd*fx;
    const customerPriceKobo=rule?.pricing_mode==="fixed"&&rule.fixed_price_kobo?num(rule.fixed_price_kobo):Math.ceil(providerCostNgn*(1+num(rule?.markup_percent,100)/100)*100);
    return {provider,providerUsd,fx,providerCostKobo:Math.ceil(providerCostNgn*100),customerPriceKobo,markupPercent:num(rule?.markup_percent,100),available,availabilityCount:null,serviceName:serviceName||service};
  }
  throw new Error("Unknown provider.");
}
function findNestedValue(root:any,keys:RegExp):string{
 const seen=new Set<object>(),stack=[root];
 while(stack.length){const v=stack.pop();if(!v||typeof v!=="object"||seen.has(v))continue;seen.add(v);
  for(const [k,x] of Object.entries(v)){if(keys.test(k)&&(typeof x==="string"||typeof x==="number")&&String(x).trim())return String(x).trim();if(x&&typeof x==="object")stack.push(x);}
 }return "";
}
function getProviderId(data:any,provider:string){
 if(provider==="smsbower")return str(data?.activationId,data?.activation_id,data?.id);
 if(provider==="textverified")return str(data?.id,data?.verificationId,data?.verification_id,data?.reservationId,data?.reservation_id,findNestedValue(data,/^(id|verificationId|verification_id|reservationId|reservation_id)$/i));
 return str(data?.id,data?.order_id,data?.verification_id,data?.data?.id,data?.data?.order_id,findNestedValue(data,/^(orderId|order_id|verificationId|verification_id)$/i));
}
function getPhone(data:any){return str(data?.phoneNumber,data?.phone_number,data?.number,data?.phone,data?.formattedNumber,data?.formatted_number,data?.data?.number,data?.data?.phoneNumber,data?.data?.phone_number,findNestedValue(data,/^(number|phone|phoneNumber|phone_number|formattedNumber|formatted_number)$/i));}
function normalizePhone(value:unknown,country:string):string{
 const raw=str(value);if(!raw)return "";
 const digits=raw.replace(/\D/g,"");
 if(raw.trim().startsWith("+"))return "+"+digits;
 if(raw.trim().startsWith("00"))return "+"+digits.slice(2);
 const region=str(country).toUpperCase();if(!digits||!region)return raw;
 try{
  const callingCode=getCountryCallingCode(region as any);
  if(digits.startsWith(callingCode)&&digits.length>callingCode.length+5)return "+"+digits;
  const parsed=parsePhoneNumberFromString(digits,region as any);
  if(parsed&&parsed.isPossible())return parsed.number;
 }catch{}
 return raw;
}
function getExpiry(data:any){const raw=str(data?.expires_at,data?.expiresAt,data?.endsAt,data?.expiry,data?.expires,data?.data?.expires_at,data?.data?.endsAt,findNestedValue(data,/^(expiresAt|expires_at|endsAt|ends_at)$/i));if(!raw)return null;const d=new Date(raw);return Number.isFinite(d.getTime())?d.toISOString():null;}
function findCode(root:any):string{
  const seen=new Set<object>(),stack=[root];
  while(stack.length){const v=stack.pop();if(!v||typeof v!=="object"||seen.has(v))continue;seen.add(v);
    for(const [k,x] of Object.entries(v)){if(/^(code|otp|verificationcode|verification_code|smscode|sms_code)$/i.test(k)&&(typeof x==="string"||typeof x==="number")&&String(x).trim())return String(x).trim();if(x&&typeof x==="object")stack.push(x);}
  }return "";
}
function extractCodeFromSms(message:string):string{
 const text=String(message||"");
 const labelled=text.match(/(?:verification|security|one[- ]time|login|confirmation)?\s*(?:code|otp|pin)\s*(?:is|:|=|-)?\s*(\d{4,8})/i);
 if(labelled?.[1])return labelled[1];
 const matches=[...text.matchAll(/\b\d{4,8}\b/g)].map(x=>x[0]);
 return matches.length===1?matches[0]:"";
}
function findSms(root:any):string{
  const seen=new Set<object>(),stack=[root];
  while(stack.length){const v=stack.pop();if(!v||typeof v!=="object"||seen.has(v))continue;seen.add(v);
    for(const [k,x] of Object.entries(v)){if(/^(sms|message|body|text|content|message_body|sms_text)$/i.test(k)&&typeof x==="string"&&x.trim())return x.trim();if(x&&typeof x==="object")stack.push(x);}
  }return "";
}
function findState(data:any){return str(data?.status,data?.state,data?.order_status,data?.verification_status,data?.data?.status,data?.data?.state,data?.data?.order_status,data?.order?.status,data?.order?.state,data?.verification?.status).toLowerCase();}
async function ownOrder(orderId:string,userId:string){
  const {data,error}=await admin.from("sparkle_sms_orders").select("*").eq("id",orderId).eq("user_id",userId).maybeSingle();
  if(error||!data)throw new Error("Order not found.");
  return data;
}
async function updateOrder(orderId:string,updates:Record<string,unknown>){
  const {data,error}=await admin.from("sparkle_sms_orders").update({...updates,updated_at:new Date().toISOString()}).eq("id",orderId).select().single();
  if(error||!data)throw new Error("The order update could not be saved. Please refresh or contact support.");
  return data;
}
async function saveMessage(order:any,code:string,sms:string,sender:string){
  const {error}=await admin.from("sparkle_sms_messages").insert({order_id:order.id,user_id:order.user_id,otp_code:code||null,message_text:sms||null,sender:sender||null,received_at:new Date().toISOString()});
  if(error&&error.code!=="23505")console.error("BojexSim message save failed:",error.message);
}
async function refund(orderId:string,finalStatus:string,reason:string){
  const {data,error}=await admin.rpc("sparkle_refund_sms_order",{p_order_id:orderId,p_final_status:finalStatus,p_reason:reason});
  if(error)throw new Error("The provider order ended, but its wallet refund needs review.");
  return data;
}
async function discardUnfulfilledOrder(orderId:string,reason:string){
  const {data,error}=await admin.rpc("sparkle_discard_unfulfilled_sms_order",{p_order_id:orderId,p_reason:reason});
  if(error)throw new Error("The provider rejected this purchase, but the temporary reservation could not be cleared automatically. Please contact support.");
  return data;
}
async function recoverTextVerifiedOrder(order:any){
 if(order.provider_key!=="textverified"||order.provider_order_id)return order;
 const listed=await tvRequest("/verifications");
 const candidates:any[]=[];const seen=new Set<object>(),stack=[listed];
 while(stack.length){const item=stack.pop();if(!item||typeof item!=="object"||seen.has(item))continue;seen.add(item);
  const id=getProviderId(item,"textverified"),phone=getPhone(item),service=str(item?.serviceName,item?.service_name,item?.service,item?.name).toLowerCase();
  if(id&&phone&&service===str(order.service_name).toLowerCase())candidates.push(item);
  for(const value of Object.values(item))if(value&&typeof value==="object")stack.push(value);
 }
 const created=new Date(order.created_at).getTime();
 const expectedCost=Number(order.provider_cost_usd||0);
 const recent=candidates.filter(item=>{const stamp=Date.parse(str(item?.createdAt,item?.created_at));const cost=Number(item?.totalCost??item?.total_cost??item?.cost??NaN);return Number.isFinite(stamp)&&Math.abs(stamp-created)<=24*60*60*1000&&(!Number.isFinite(cost)||!expectedCost||Math.abs(cost-expectedCost)<=0.02);});
 recent.sort((a,b)=>Math.abs(Date.parse(str(a?.createdAt,a?.created_at))-created)-Math.abs(Date.parse(str(b?.createdAt,b?.created_at))-created));
 if(!recent.length)return order;
 const nearest=recent.filter(item=>Math.abs(Date.parse(str(item?.createdAt,item?.created_at))-created)<=5*60*1000);
 if(nearest.length!==1)return order;
 const match=nearest[0],id=getProviderId(match,"textverified");
 const details=await tvRequest("/verifications/"+encodeURIComponent(id));
 const resolvedId=getProviderId(details,"textverified")||id,phone=getPhone(details)||getPhone(match);
 if(!resolvedId||!phone)return order;
 return await updateOrder(order.id,{provider_order_id:resolvedId,phone_number:normalizePhone(phone,order.country_iso),expires_at:getExpiry(details)||getExpiry(match)||order.expires_at,status:"waiting",provider_state:str(details?.state,details?.status,match?.state,match?.status,"waiting"),provider_payload:{response_received:true,recovered_from_provider_list:true}});
}
async function providerStatus(order:any){
  const id=encodeURIComponent(str(order.provider_order_id));
  if(order.provider_key==="fetchsms")return await fetchRequest("/verifications/"+id);
  if(order.provider_key==="textverified"){
    const result=await tvRequest("/verifications/"+id);
    if(!findCode(result)&&!findSms(result)){
      try{return { ...result, sms_result: await tvRequest("/sms?reservationId="+id) };}catch{}
    }
    return result;
  }
  if(order.provider_key==="smsbower"){const raw=await smsBowerRequest({action:"getStatus",id:order.provider_order_id});const value=typeof raw==="string"?raw.trim():"";if(value.startsWith("STATUS_OK:")||value.startsWith("STATUS_WAIT_RETRY:")){const code=value.split(":").slice(1).join(":").trim();return {status:"received",code,sms_text:code?("Verification code: "+code):""};}if(value==="STATUS_CANCEL"||value==="ACCESS_CANCEL")return {status:"cancelled"};if(value==="STATUS_FINISH"||value==="STATUS_OK"||value==="FINISH")return {status:"completed"};if(value==="STATUS_WAIT_CODE"||value==="STATUS_WAIT_RESEND"||value==="STATUS_WAIT_RETRY")return {status:"waiting"};return {status:"waiting",provider_response:value||null};}
  return await virtualRequest("/customer/order/"+id);
}
function base64Url(bytes: Uint8Array) { let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte); return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
function fromBase64Url(value: string) { const normalized=value.replace(/-/g,"+").replace(/_/g,"/"); const binary=atob(normalized+"=".repeat((4-normalized.length%4)%4)); return Uint8Array.from(binary,ch=>ch.charCodeAt(0)); }
async function resolveServiceRef(token:string,catalogue:string,country:string){
 const secret=SUPABASE_SERVICE_ROLE_KEY;if(!secret||!token.includes("."))throw new Error("Choose a valid service.");
 const [ivPart,encryptedPart]=token.split(".");
 let data:any;
 try{
  const keyBytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret));
  const key=await crypto.subtle.importKey("raw",keyBytes,{name:"AES-GCM"},false,["decrypt"]);
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:fromBase64Url(ivPart)},key,fromBase64Url(encryptedPart));
  data=JSON.parse(new TextDecoder().decode(plain));
 }catch{throw new Error("Choose a valid service.");}
 // Service references are AES-GCM encrypted and only accepted after the signed-in user is verified.
 // Do not expire them on a short timer: a customer may keep the number page open while choosing a service.
 if(!data||data.country!==country||!data.code||!data.name||!Number.isFinite(Number(data.issued)))throw new Error("Please refresh the service list and choose again.");
 const expected=catalogue==="usa"&&country==="US"?"textverified":catalogue==="all"&&data.provider==="smsbower"?"smsbower":catalogue==="all"&&country==="US"?"fetchsms":catalogue==="all"?"virtualsms":"";
 if(!expected||data.provider!==expected)throw new Error("That service is not available in this destination.");
 return {provider:expected,code:String(data.code),name:String(data.name),icon:String(data.icon||"")};
}
function customerOrder(order:any){return {id:order.id,country_iso:order.country_iso,country_name:order.country_name,service_name:order.service_name,service_icon:order.service_icon||null,phone_number:normalizePhone(order.phone_number,order.country_iso),customer_price_kobo:order.customer_price_kobo,status:order.status,otp_code:order.otp_code,sms_text:order.sms_text,expires_at:order.expires_at,code_received_at:order.code_received_at,created_at:order.created_at};}

async function loadSmsBoardConfig(){
 const {data,error}=await admin.from("platform_settings").select("sms_board_config").eq("singleton",true).single();
 if(error)throw new Error("SMS board settings could not be loaded.");
 return data?.sms_board_config||{servers:{server1:{enabled:true},server2:{enabled:true,max_pools:100}},services:{},pools:{},server_pricing:{},pool_pricing:{},pool_tiers:{},preferred_tiers:{}};
}
async function saveSmsBoardConfig(config:any){
 const {error}=await admin.from("platform_settings").update({sms_board_config:config,updated_at:new Date().toISOString()}).eq("singleton",true);
 if(error)throw new Error("SMS board settings could not be saved.");
}
async function adminBoardAction(action:string,body:any,user:any){
 if(!(await hasAdminAccess(user)))return json({success:false,error:"Administrator access is required."},403);
 const config=await loadSmsBoardConfig();
 if(action==="admin-board-get")return json({success:true,config});
 const server=str(body?.server_key),country=str(body?.country_iso).toUpperCase(),service=str(body?.service_code),poolId=str(body?.pool_id),kind=str(body?.kind);
 if(action==="admin-board-save"){
  if(kind==="server"){
   if(!["server1","server2"].includes(server))return json({success:false,error:"Choose a valid server."},400);
   config.servers=config.servers||{};config.servers[server]={...(config.servers[server]||{}),enabled:body?.enabled===true};
   if(server==="server2"&&body?.max_pools!==undefined){const max=Number(body.max_pools);if(!Number.isInteger(max)||max<1||max>100)return json({success:false,error:"Maximum pools must be between 1 and 100."},400);config.servers.server2.max_pools=max;}
  }else if(kind==="service"){
   if(!["server1","server2","usa-tab"].includes(server)||!/^[A-Z]{2}$/.test(country)||!service)return json({success:false,error:"Choose a valid service, country and server."},400);
   config.services=config.services||{};config.services[server+"|"+country+"|"+service]=body?.enabled===true;
  }else if(kind==="pool"){
   if(server!=="server2"||!/^[A-Z]{2}$/.test(country)||!service||!poolId)return json({success:false,error:"Choose a valid pool."},400);
   config.pools=config.pools||{};config.pools[server+"|"+country+"|"+service+"|"+poolId]=body?.enabled===true;
  }else if(kind==="server-pricing"||kind==="pool-pricing"){
   if(!["server1","server2","usa-tab"].includes(server)||!/^[A-Z]{2}$/.test(country)||!service)return json({success:false,error:"Choose a valid pricing target."},400);
   const mode=str(body?.pricing_mode).toLowerCase(),markup=Number(body?.markup_percent),fixed=Math.round(Number(body?.fixed_price_ngn)*100);
   if(!["markup","fixed"].includes(mode)||(mode==="markup"&&(!Number.isFinite(markup)||markup<0||markup>1000))||(mode==="fixed"&&(!Number.isFinite(fixed)||fixed<=0)))return json({success:false,error:"Enter a valid markup or fixed price."},400);
   const rule={pricing_mode:mode,markup_percent:mode==="markup"?markup:0,fixed_price_kobo:mode==="fixed"?fixed:null};
   if(kind==="server-pricing"){config.server_pricing=config.server_pricing||{};config.server_pricing[server+"|"+country+"|"+service]=rule;}
   else{if(!poolId)return json({success:false,error:"Choose a pool before saving its price."},400);config.pool_pricing=config.pool_pricing||{};config.pool_pricing[server+"|"+country+"|"+service+"|"+poolId]=rule;}
  }else if(kind==="pool-tier"){
   if(!poolId||!service||!/^[A-Z]{2}$/.test(country))return json({success:false,error:"Choose a pool before assigning its tier."},400);
   config.pool_tiers=config.pool_tiers||{};config.pool_tiers["server2|"+country+"|"+service+"|"+poolId]=str(body?.tier).slice(0,40);
  }else if(kind==="preferred-tier"){
   if(!service||!/^[A-Z]{2}$/.test(country))return json({success:false,error:"Choose a country and service first."},400);
   config.preferred_tiers=config.preferred_tiers||{};config.preferred_tiers["server2|"+country+"|"+service]=str(body?.tier).slice(0,40);
  }else return json({success:false,error:"Unknown SMS board setting."},400);
  await saveSmsBoardConfig(config);
  return json({success:true,config});
 }
 if(action==="admin-pools"){
  const countryIso=country,serviceRef=str(body?.service_ref);
  if(!countryIso||!serviceRef)return json({success:false,error:"Choose a country and service first."},400);
  const resolved=await resolveServiceRef(serviceRef,"all",countryIso);
  if(resolved.provider!=="smsbower")return json({success:false,error:"Pools are only available for Server 2."},400);
  const [serviceCode,countryId]=resolved.code.split("|");
  const [rawPrices,fx]=await Promise.all([smsBowerRequest({action:"getPricesV3",country:countryId,service:serviceCode}),fxRate()]);
  const countryBranch=rawPrices?.[String(countryId)]??rawPrices?.[String(countryId).toLowerCase()];
  const serviceBranch=countryBranch?.[String(serviceCode)]??countryBranch?.[String(serviceCode).toLowerCase()];
  const allPools=smsPrices(serviceBranch??(countryBranch?{}:rawPrices));
  const serverRule=await pricingRule("smsbower",countryIso,serviceCode);
  const max=Math.max(1,Math.min(100,Number(config.servers?.server2?.max_pools)||100));
  const pools=allPools.map((pool:any,index:number)=>{
   const key="server2|"+countryIso+"|"+serviceCode+"|"+pool.id;
   const pricing=config.pool_pricing?.[key]||serverRule||config.server_pricing?.["server2|"+countryIso+"|"+serviceCode]||null;
   const base=Math.ceil(num(pool.cost)*fx*100);
   const price=pricing?.pricing_mode==="fixed"&&pricing.fixed_price_kobo?num(pricing.fixed_price_kobo):Math.ceil(base*(1+num(pricing?.markup_percent,100)/100));
   return {id:String(pool.id),label:config.pool_tiers?.[key]||("Pool "+(index+1)),tier:config.pool_tiers?.[key]||"",stock:pool.stock,provider_cost_usd:pool.cost,customer_price_kobo:price,enabled:config.pools?.[key]!==false,within_display_limit:index<max};
  });
  const sorted=[...pools].sort((a:any,b:any)=>{const pref=str(config.preferred_tiers?.["server2|"+countryIso+"|"+serviceCode]);return pref&&a.tier===pref?-1:pref&&b.tier===pref?1:0;});
  return json({success:true,pools:sorted});
 }
 return json({success:false,error:"Unknown SMS board action."},400);
}

async function actionQuote(body:any){
 const catalogue=str(body?.catalogue).toLowerCase(),country=str(body?.country_iso).toUpperCase();
 const service=await resolveServiceRef(str(body?.service_ref),catalogue,country);
 const q=await quote(service.provider,country,service.code,service.name,str(body?.pool_id));
 return json({success:true,service_name:q.serviceName,available:q.available,available_count:q.availabilityCount,customer_price_kobo:q.customerPriceKobo,customer_price_ngn:q.customerPriceKobo/100,pools:q.pools||[],selected_pool_id:q.providerId||null,exchange_rate:q.fx||null,markup_percent:q.markupPercent??null});
}
async function actionBuy(body:any,userId:string,req:Request){
 const catalogue=str(body?.catalogue).toLowerCase(),country=str(body?.country_iso).toUpperCase(),countryName=str(body?.country_name,country);
 const service=await resolveServiceRef(str(body?.service_ref),catalogue,country),provider=service.provider,serviceCode=service.code,serviceName=service.name;
 const q=await quote(provider,country,serviceCode,serviceName,str(body?.pool_id));if(!q.available)return json({success:false,error:"Number currently out of stock. Please try again.",available:false},409);
 if(provider==="fetchsms"){const wallet=await fetchRequest("/wallet/balance",{},true);if(num(wallet?.balance_cents,-1)<Math.ceil(q.providerUsd*100))return json({success:false,error:"Insufficient fund. Please contact support."},503);}
 const idempotencyKey=str(req.headers.get("idempotency-key"),body.idempotency_key,body.idempotencyKey)||crypto.randomUUID();
 const reserved=await admin.rpc("sparkle_create_sms_order",{p_user_id:userId,p_provider_key:provider,p_idempotency_key:idempotencyKey,p_country_iso:country,p_country_name:countryName,p_service_code:serviceCode,p_service_name:serviceName,p_customer_price_kobo:q.customerPriceKobo,p_provider_cost_usd:q.providerUsd,p_exchange_rate:q.fx});
 if(reserved.error){const message=reserved.error.message||"Unable to reserve this order.";if(message.includes("INSUFFICIENT_FUNDS"))return json({success:false,error:"Your wallet balance is too low. Please add funds."},402);return json({success:false,error:"Your order could not be reserved. Please try again."},400);}
 const reservation=Array.isArray(reserved.data)?reserved.data[0]:reserved.data,orderId=str(reservation?.order_id);if(!orderId)throw new Error("Order reservation did not return an order ID.");
 if(reservation?.already_exists){const existing=await ownOrder(orderId,userId);return json({success:true,pending:true,order:customerOrder(existing),message:"This request already exists. Open the existing order instead of purchasing again."},202);}
 let providerData:any;
 try{
  if(provider==="fetchsms"){const fetchService=/^\d+$/.test(serviceCode)?Number(serviceCode):serviceCode;providerData=await fetchRequest("/verifications",{method:"POST",headers:{"Idempotency-Key":idempotencyKey},body:JSON.stringify({service:fetchService})},true);}
  else if(provider==="textverified")providerData=await tvRequest("/verifications",{method:"POST",headers:{"Idempotency-Key":idempotencyKey},body:JSON.stringify({serviceName,capability:"sms",numberType:"mobile",areaCodeSelectOption:[],carrierSelectOption:[]})});
  else if(provider==="smsbower"){const [smsService,countryId]=serviceCode.split("|");const raw=await smsBowerRequest({action:"getNumberV2",service:smsService,country:countryId,maxPrice:q.providerUsd,providerIds:q.providerId});if(typeof raw==="string"){const parts=raw.split(":");if(parts[0]!=="ACCESS_NUMBER"||parts.length<3){const code=raw.trim().toUpperCase();const unavailable=/^(NO_NUMBERS|NO_NUMBER|MAX_PRICE_EXCEEDED|NO_BALANCE|BAD_KEY|BAD_SERVICE|BAD_COUNTRY|ACCOUNT_BLOCKED)/.test(code);const failure=new Error(unavailable?code:"SMSBower could not complete this request.");if(unavailable)(failure as any).status=409;throw failure;}providerData={activationId:parts[1],phoneNumber:parts.slice(2).join(":")};}else{if(raw?.success===false||raw?.error)throw new Error(str(raw?.error,raw?.message,raw?.code,"Order cannot be served"));providerData=raw;}}else providerData=await virtualRequest("/customer/purchase",{method:"POST",body:JSON.stringify({service:serviceCode,country})});
 }catch(error){const status=num((error as any)?.status),kind=customerProviderError(error);const providerMessage=error instanceof Error?error.message:"Provider request failed";console.warn("BojexSim SMS provider purchase failed:",{provider,serviceCode,status,message:providerMessage});try{await updateOrder(orderId,{provider_payload:{purchase_error:providerMessage,provider_http_status:status||null}});}catch{}if(kind==="insufficient_funds"){await discardUnfulfilledOrder(orderId,"Provider reported insufficient funds");return json({success:false,error:customerProviderErrorMessage(kind)},409);}if(kind==="out_of_stock"){await refund(orderId,"failed","Provider service is unavailable or out of stock");return json({success:false,error:customerProviderErrorMessage(kind),refunded:true},409);}if(status>=400&&status<500){await refund(orderId,"failed","Provider rejected number purchase");return json({success:false,error:"Purchase could not be completed. Please try again.",refunded:true},409);}await updateOrder(orderId,{status:"unknown",provider_state:"provider_result_unconfirmed"});return json({success:true,pending:true,order_id:orderId,message:"Your number request is being checked. Please do not submit another purchase."},202);}
 let providerOrderId=getProviderId(providerData,provider),phone=normalizePhone(getPhone(providerData),country),expiry=getExpiry(providerData);
 if(provider==="textverified"&&!providerOrderId){const selfLink=str(providerData?.href,providerData?.links?.self?.href,providerData?.data?.href,providerData?.data?.links?.self?.href,providerData?._links?.self?.href,findNestedValue(providerData,/^(href|url)$/i));if(selfLink){try{const linkUrl=new URL(selfLink,TEXTVERIFIED_BASE);if(["www.textverified.com","textverified.com"].includes(linkUrl.hostname)&&linkUrl.pathname.startsWith("/api/pub/v2/")){const details=await tvRequest(linkUrl.pathname+linkUrl.search);providerOrderId=getProviderId(details,provider);phone=phone||normalizePhone(getPhone(details),country);expiry=expiry||getExpiry(details);}}catch(error){console.error("Reservation detail lookup failed:",error instanceof Error?error.message:"unknown error");}}}
 if(provider==="textverified"&&!providerOrderId){try{const recovered=await recoverTextVerifiedOrder(await ownOrder(orderId,userId));providerOrderId=recovered.provider_order_id||"";phone=phone||normalizePhone(recovered.phone_number,country)||"";expiry=expiry||recovered.expires_at||null;}catch(error){console.warn("TextVerified immediate number lookup deferred:",error instanceof Error?error.message:"unknown error");}}
 if(provider==="smsbower"&&providerOrderId){try{await smsBowerRequest({action:"setStatus",status:1,id:providerOrderId});}catch(error){console.warn("SMSBower activation status update deferred:",error instanceof Error?error.message:String(error));}}
 if(!providerOrderId){await updateOrder(orderId,{status:"unknown",provider_state:"provider_order_id_missing",provider_payload:{response_received:true}});return json({success:true,pending:true,order_id:orderId,message:"Your number request is awaiting confirmation. Please do not purchase again."},202);}
 const order=await updateOrder(orderId,{provider_order_id:providerOrderId,phone_number:phone||null,expires_at:expiry,status:phone?"waiting":"unknown",provider_state:phone?"waiting":"number_pending_confirmation",provider_cost_kobo:q.providerCostKobo,service_icon:service.icon||null,provider_payload:{response_received:true}});
 return json({success:true,order:customerOrder(order)});
}
async function actionStatus(orderId:string,userId:string){
  let order=await ownOrder(orderId,userId);
  if(["refunded","failed","expired","cancelled"].includes(order.status))return json({success:true,order:customerOrder(order)});
  if(!order.provider_order_id&&order.provider_key==="textverified"){try{order=await recoverTextVerifiedOrder(order);}catch(error){console.warn("TextVerified order recovery deferred:",error instanceof Error?error.message:"unknown error");}}
  if(!order.provider_order_id)return json({success:true,pending:true,order:customerOrder(order)});
  const result=await providerStatus(order);
  const sms=findSms(result)||findSms(result?.sms_result);
  const code=findCode(result)||findCode(result?.sms_result)||extractCodeFromSms(sms);
  const state=findState(result);
  const expiry=getExpiry(result)||order.expires_at||null;
  const phone=normalizePhone(getPhone(result)||order.phone_number,order.country_iso)||null;
  const now=new Date().toISOString();
  if(code||sms||/^(received|complete|completed|success|successful|verified|finished)$/.test(state)){
    const updated=await updateOrder(order.id,{status:"received",provider_state:state||"received",otp_code:code||order.otp_code,sms_text:sms||order.sms_text,phone_number:phone,code_received_at:order.code_received_at||now,expires_at:expiry});
    if(code||sms)await saveMessage(updated,code,sms,str(result?.sender,result?.from));
    return json({success:true,order:customerOrder(updated),code_received:true});
  }
  if(/expired|timeout|timed.?out/.test(state)){
    await refund(order.id,"expired","Verification expired before an SMS was received");
    const updated=await ownOrder(order.id,userId);
    return json({success:true,order:customerOrder(updated),refunded:true});
  }
  if(/cancelled|canceled/.test(state)){
    await refund(order.id,"cancelled","Provider confirmed cancellation");
    const updated=await ownOrder(order.id,userId);
    return json({success:true,order:customerOrder(updated),refunded:true});
  }
  if(/failed|rejected|declined/.test(state)){
    await refund(order.id,"failed","Provider marked the verification as failed");
    const updated=await ownOrder(order.id,userId);
    return json({success:true,order:customerOrder(updated),refunded:true});
  }
  const updated=await updateOrder(order.id,{status:"waiting",provider_state:state||order.provider_state,phone_number:phone,expires_at:expiry});
  return json({success:true,order:customerOrder(updated),pending:true});
}
async function actionCancel(orderId:string,userId:string){
  let order=await ownOrder(orderId,userId);
  if(order.otp_code||order.status==="received")return json({success:false,error:"A message has already arrived. This order cannot be cancelled or refunded."},409);
  if(order.refunded_at||order.status==="refunded"||order.status==="cancelled")return json({success:true,order:customerOrder(order),refunded:true,cancelled:order.status==="cancelled"});
  if(!order.provider_order_id&&order.provider_key==="textverified"){try{order=await recoverTextVerifiedOrder(order);}catch(error){console.warn("TextVerified cancellation recovery deferred:",error instanceof Error?error.message:"unknown error");}}
  if(!order.provider_order_id)return json({success:false,error:"We are still retrieving the number from TextVerified. Refresh the order in a moment; do not purchase again."},409);
  const id=encodeURIComponent(order.provider_order_id);
  let cancellationResult:any=null;
  try{
    if(order.provider_key==="fetchsms")cancellationResult=await fetchRequest("/verifications/"+id+"/cancel",{method:"POST"},true);
    else if(order.provider_key==="smsbower"){cancellationResult=await smsBowerRequest({action:"setStatus",status:8,id:order.provider_order_id});if(typeof cancellationResult==="string"&&!/ACCESS_CANCEL|STATUS_CANCEL|ACCESS_RETRY|OK/i.test(cancellationResult))throw new Error("Cancellation not confirmed.");}
    else if(order.provider_key==="textverified")cancellationResult=await tvRequest("/verifications/"+id+"/cancel",{method:"POST"});
    else{
      try{cancellationResult=await virtualRequest("/customer/cancel/"+id,{method:"POST"});}
      catch(error){
        if(num((error as any)?.status)!==425)throw error;
        const elapsed=Date.now()-new Date(order.created_at).getTime();
        const holdRemaining=Math.max(0,120000-(Number.isFinite(elapsed)?elapsed:120000));
        const waitMessage=str((error as any)?.message),parsedWait=Number(waitMessage.match(/(\d+)\s*(?:seconds?|secs?)/i)?.[1]||0);
        const providerRemaining=Math.max(num((error as any)?.retryAfterSeconds,0),num((error as any)?.data?.retry_after_seconds??(error as any)?.data?.retryAfterSeconds??(error as any)?.data?.seconds_remaining??(error as any)?.data?.remaining_seconds,0),parsedWait)*1000;
        const waitMs=Math.max(holdRemaining,providerRemaining)+1500;
        if(waitMs>25000)return json({success:true,pending:true,retry_after_seconds:Math.ceil(waitMs/1000),error:"VirtualSMS requires a 2-minute hold before cancellation. No refund has been processed; try cancelling again in about "+Math.ceil(waitMs/1000)+" seconds."},202);
        await new Promise(resolve=>setTimeout(resolve,Math.max(1000,waitMs)+750));
        cancellationResult=await virtualRequest("/customer/cancel/"+id,{method:"POST"});
      }
    }
  }catch(error){
    if(num((error as any)?.status)===409){
      const latest=await actionStatus(order.id,userId);
      return latest;
    }
    return json({success:true,pending:true,error:"Cancellation could not be confirmed. No refund has been processed yet."},202);
  }
  let latest:any;
  try{latest=await providerStatus(order);}
  catch(error){
    if(/cancel/.test(findState(cancellationResult)))latest=cancellationResult;
    else return json({success:true,pending:true,error:"The provider accepted the cancellation request, but its final status could not yet be confirmed. No refund has been processed yet."},202);
  }
  const sms=findSms(latest)||findSms(cancellationResult),code=findCode(latest)||findCode(cancellationResult)||extractCodeFromSms(sms);
  const latestState=findState(latest),cancelState=findState(cancellationResult);
  const state=/cancel/.test(latestState)?latestState:cancelState||latestState;
  if(code||sms||/complete|received|success|verified/.test(state)){
    const updated=await updateOrder(order.id,{status:"received",provider_state:state||"received",otp_code:code||null,sms_text:sms||null,code_received_at:new Date().toISOString()});
    if(code||sms)await saveMessage(updated,code,sms,str(latest?.sender,latest?.from));
    return json({success:false,error:"A message arrived before cancellation completed. This order cannot be refunded.",order:customerOrder(updated)},409);
  }
  if(!/cancel/.test(state)){
    return json({success:true,pending:true,error:"The provider has not confirmed cancellation. No refund has been processed."},202);
  }
  await refund(order.id,"cancelled","Customer cancelled the verification");
  return json({success:true,refunded:true,order:customerOrder(await ownOrder(order.id,userId))});
}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST")return json({success:false,error:"Method not allowed."},405);
  try{
    const user=await getUser(req),body=await req.json().catch(()=>({})),action=str(body?.action).toLowerCase();
    if(action==="admin-board-get"||action==="admin-board-save"||action==="admin-pools")return await adminBoardAction(action,body,user);
    if(action==="admin-dashboard"){
      if(!(await hasAdminAccess(user)))return json({success:false,error:"Administrator access is required."},403);
      const {data,error}=await admin.from("sparkle_sms_orders").select("id,customer_price_kobo,provider_cost_kobo,status,created_at,country_name,service_name,phone_number").order("created_at",{ascending:false}).limit(5000);
      if(error)throw new Error("Unable to load dashboard SMS orders.");
      return json({success:true,orders:data||[]});
    }
    if(action==="admin-orders"){
      if(!(await hasAdminAccess(user)))return json({success:false,error:"Administrator access is required."},403);
      const {data,error}=await admin.from("sparkle_sms_orders").select("id,user_id,provider_key,country_iso,country_name,service_name,service_icon,provider_order_id,phone_number,customer_price_kobo,status,otp_code,sms_text,created_at").order("created_at",{ascending:false}).limit(200);
      if(error)throw new Error("Unable to load SMS orders.");
      return json({success:true,orders:(data||[]).map((order:any)=>({...order,phone_number:normalizePhone(order.phone_number,order.country_iso)}))});
    }
    if(action==="pricing-list"||action==="pricing-save"){
      if(!(await hasAdminAccess(user)))return json({success:false,error:"Administrator access is required."},403);
      if(action==="pricing-list"){
        const {data,error}=await admin.from("sparkle_sms_pricing_rules").select("*").order("provider_key").order("country_iso").order("service_code");
        if(error)throw new Error("Unable to load pricing rules.");
        return json({success:true,rules:data||[]});
      }
      const provider_key=str(body?.provider_key).toLowerCase();
      const country_iso=str(body?.country_iso).toUpperCase();
      const service_code=str(body?.service_code)||"*";
      const pricing_mode=str(body?.pricing_mode).toLowerCase();
      const markup_percent=num(body?.markup_percent,-1);
      const fixed_price_kobo=Math.round(num(body?.fixed_price_ngn,0)*100);
      if(!["fetchsms","textverified","virtualsms","smsbower"].includes(provider_key))return json({success:false,error:"Choose a valid provider."},400);
      if(!(country_iso==="*"||/^[A-Z0-9_-]{2,16}$/.test(country_iso)))return json({success:false,error:"Enter a valid country code or * for all countries."},400);
      if(!["markup","fixed"].includes(pricing_mode))return json({success:false,error:"Choose a valid pricing mode."},400);
      if(pricing_mode==="markup"&&(!Number.isFinite(markup_percent)||markup_percent<0||markup_percent>1000))return json({success:false,error:"Markup must be between 0 and 1000 percent."},400);
      if(pricing_mode==="fixed"&&fixed_price_kobo<=0)return json({success:false,error:"Enter a fixed customer price greater than zero."},400);
      if((provider_key==="virtualsms"&&country_iso==="US")||(provider_key!=="virtualsms"&&provider_key!=="smsbower"&&country_iso!=="US"&&country_iso!=="*"))return json({success:false,error:"That provider cannot be assigned to the selected country."},400);
      const payload={provider_key,country_iso,service_code,pricing_mode,markup_percent:pricing_mode==="markup"?markup_percent:0,fixed_price_kobo:pricing_mode==="fixed"?fixed_price_kobo:null,is_active:true,updated_at:new Date().toISOString()};
      const {data,error}=await admin.from("sparkle_sms_pricing_rules").upsert(payload,{onConflict:"provider_key,country_iso,service_code"}).select().single();
      if(error)throw new Error("The pricing rule could not be saved.");
      return json({success:true,rule:data});
    }
    if(action==="quote")return await actionQuote(body);
    if(action==="purchase"||action==="buy")return await actionBuy(body,user.id,req);
    if(action==="status"||action==="check")return await actionStatus(str(body?.order_id,body?.orderId,body?.id),user.id);
    if(action==="cancel")return await actionCancel(str(body?.order_id,body?.orderId,body?.id),user.id);
    if(action==="orders"){
      const {data,error}=await admin.from("sparkle_sms_orders").select("id,country_iso,country_name,service_name,service_icon,provider_order_id,phone_number,customer_price_kobo,status,otp_code,sms_text,expires_at,code_received_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
      if(error)throw new Error("Unable to load your number orders.");
      return json({success:true,orders:(data||[]).map(customerOrder)});
    }
    return json({success:false,error:"Use quote, purchase, status, cancel or orders."},400);
  }catch(error){
    const message=error instanceof Error?error.message:"Unexpected server error.";
    console.error("BojexSim SMS order function:",message);
    const kind=customerProviderError(error);
    const safeMessage=kind?customerProviderErrorMessage(kind):/smsbower|virtualsms|fetchsms|textverified|provider|api key|credential|http \\d{3}|service code|country id/i.test(message)?"Purchase could not be completed. Please try again.":message;
    return json({success:false,error:safeMessage},400);
  }
});