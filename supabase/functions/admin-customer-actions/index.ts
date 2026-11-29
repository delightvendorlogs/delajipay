import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization || !SERVICE || !URL || !ANON) return json({ success: false, error: "Sign in as an administrator." }, 401);
    const caller = createClient(URL, ANON, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await caller.auth.getUser();
    const adminUser = authData?.user;
    if (authError || !adminUser || adminUser.app_metadata?.role !== "admin") return json({ success: false, error: "Administrator access is required." }, 403);

    const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim().toLowerCase();
    const userId = String(body?.user_id || "").trim();
    if (action !== "broadcast-notification" && !userId) return json({ success: false, error: "Customer account was not specified." }, 400);
    if (userId === adminUser.id) return json({ success: false, error: "You cannot perform this action on your own administrator account." }, 400);

    if (action === "broadcast-notification") {
      const title = String(body?.title || "").trim().slice(0, 140);
      const message = String(body?.body || "").trim().slice(0, 1200);
      const category = String(body?.category || "announcement").trim().slice(0, 40);
      if (!title || !message) return json({ success: false, error: "Enter a notification title and message." }, 400);
      const recipients: string[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data: profiles, error: profilesError } = await admin.from("profiles")
          .select("id").is("deleted_at", null).order("id", { ascending: true }).range(offset, offset + 999);
        if (profilesError) throw profilesError;
        const page = (profiles || []).map((row: { id: string }) => row.id).filter((id: string) => id !== adminUser.id);
        recipients.push(...page);
        if (!profiles || profiles.length < 1000) break;
      }
      let sent = 0;
      for (let i = 0; i < recipients.length; i += 300) {
        const batch = recipients.slice(i, i + 300).map((id: string) => ({ user_id: id, title, body: message, category }));
        const { error } = await admin.from("notifications").insert(batch);
        if (error) throw error;
        sent += batch.length;
      }
      await admin.from("admin_audit_logs").insert({ admin_user_id: adminUser.id, action: "notification_broadcast", target_type: "platform", target_id: null, details: { title, category, recipient_count: sent } });
      return json({ success: true, sent });
    }

    const { data: targetResult, error: targetError } = await admin.auth.admin.getUserById(userId);
    const target = targetResult?.user;
    if (targetError || !target) return json({ success: false, error: "Customer account could not be found." }, 404);

    if (action === "login-as-customer") {
      if (!target.email) return json({ success: false, error: "This customer has no email address for a secure passwordless sign-in." }, 400);
      const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: target.email });
      if (error) throw error;
      const tokenHash = data?.properties?.hashed_token;
      if (!tokenHash) throw new Error("Supabase did not return a one-time sign-in token.");
      await admin.from("admin_audit_logs").insert({
        admin_user_id: adminUser.id, action: "login_as_customer", target_type: "customer", target_id: userId,
        details: { email: target.email, method: "one_time_magic_link" },
      });
      return json({ success: true, token_hash: tokenHash, customer_name: target.user_metadata?.full_name || target.email });
    }

    if (action === "send-notification") {
      const title = String(body?.title || "").trim().slice(0, 140);
      const message = String(body?.body || "").trim().slice(0, 1200);
      const category = String(body?.category || "announcement").trim().slice(0, 40);
      if (!title || !message) return json({ success: false, error: "Enter a notification title and message." }, 400);
      const { error } = await admin.from("notifications").insert({ user_id: userId, title, body: message, category });
      if (error) throw error;
      await admin.from("admin_audit_logs").insert({ admin_user_id: adminUser.id, action: "customer_notification_sent", target_type: "customer", target_id: userId, details: { title, category } });
      return json({ success: true, sent: 1 });
    }

    if (action === "delete-customer") {
      const { data: profile } = await admin.from("profiles").select("full_name,phone,referral_code,referred_by").eq("id", userId).maybeSingle();
      const now = new Date().toISOString();
      const { error: profileError } = await admin.from("profiles").update({
        full_name: "Deleted customer", phone: null, referral_code: null, referred_by: null,
        deleted_at: now, updated_at: now,
      }).eq("id", userId);
      if (profileError) throw profileError;

      const replacementEmail = "deleted+" + userId + "@deleted.invalid";
      const { error: banError } = await admin.auth.admin.updateUserById(userId, {
        email: replacementEmail, email_confirm: true, phone: null, ban_duration: "876000h",
        user_metadata: { ...(target.user_metadata || {}), account_deleted: true, account_deleted_at: now },
      });
      if (banError) {
        await admin.from("profiles").update({ ...profile, deleted_at: null, updated_at: now }).eq("id", userId);
        throw banError;
      }
      await admin.from("admin_audit_logs").insert({
        admin_user_id: adminUser.id, action: "customer_deleted", target_type: "customer", target_id: userId,
        details: { financial_history_retained: true, profile_scrubbed: true, login_disabled: true },
      });
      return json({ success: true, deleted: true, retained_financial_history: true });
    }

    return json({ success: false, error: "Unsupported customer action." }, 400);
  } catch (error) {
    console.error("BJVERIFY admin customer action failed:", error);
    return json({ success: false, error: error instanceof Error ? error.message : "The customer action could not be completed." }, 400);
  }
});
