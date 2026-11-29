import { createClient } from "https://esm.sh/@supabase/supabase-js@2.81.1";
const supabase=createClient("https://fgkkzxfaxgkkcbkwbamx.supabase.co","sb_publishable_ImuiMjql4SAceGSyvvgeww_YPC9X4I_",{auth:{persistSession:true,autoRefreshToken:true}});
const $=s=>document.querySelector(s), feed=$("#admin-notification-feed"), feedback=$("#notify-feedback");
const {data:{session}}=await supabase.auth.getSession();
if(!session||session.user.app_metadata?.role!=="admin"){location.replace("login.html?next=admin-notifications.html");throw new Error("Admin access required");}
const date=v=>new Date(v).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"});
function message(text,bad=false){feedback.hidden=false;feedback.textContent=text;feedback.dataset.kind=bad?"error":"success";}
async function loadFeed(){
 const {data,error}=await supabase.from("notifications").select("id,title,body,category,read_at,created_at").order("created_at",{ascending:false}).limit(100);
 feed.replaceChildren();if(error){feed.className="empty";feed.textContent="Could not load platform notifications.";return;}
 const events=(data||[]).filter(n=>["new_customer","service_order"].includes(n.category));
 if(!events.length){feed.className="empty";feed.textContent="No new platform activity yet.";return;}
 feed.className="";for(const n of events){const card=document.createElement("article");card.className="notify-item"+(n.read_at?"":" unread");const h=document.createElement("strong");h.textContent=n.title;const p=document.createElement("p");p.textContent=n.body;const small=document.createElement("small");small.textContent=date(n.created_at);card.append(h,p,small);feed.append(card);}
}
$("#broadcast-form").addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget;const button=form.querySelector("button");button.disabled=true;button.textContent="Sending…";
 const title=$("#broadcast-title").value.trim(),body=$("#broadcast-body").value.trim(),category=$("#broadcast-category").value;
 const {data,error}=await supabase.functions.invoke("admin-customer-actions",{body:{action:"broadcast-notification",title,body,category}});
 if(error||!data?.success){message(error?.message||data?.error||"The announcement could not be sent.",true);}
 else{message("Announcement sent to "+Number(data.sent||0)+" customer account(s).");form.reset();}
 button.disabled=false;button.textContent="Send to all customers";
});
await loadFeed();
supabase.channel("admin-notification-feed").on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications"},loadFeed).subscribe();