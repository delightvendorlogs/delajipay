import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getKey(envName: string, mapName: string): string {
  const raw = Deno.env.get(envName);
  if (raw) {
    try { return JSON.parse(raw)[mapName] || ""; } catch { return raw; }
  }
  return "";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL") || "";
    const anonKey = getKey("SUPABASE_PUBLISHABLE_KEYS", "default")
      || Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
    const serviceKey = getKey("SUPABASE_SECRET_KEYS", "default")
      || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY") || "";
    const authorization = req.headers.get("Authorization") || "";
    if (!url || !anonKey || !serviceKey) return json({ success: false, error: "Secure dashboard service is not configured." }, 500);
    if (!authorization.startsWith("Bearer ")) return json({ success: false, error: "Please sign in again." }, 401);

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = authorization.slice(7);
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    const user = authData.user;
    if (authError || !user) return json({ success: false, error: "Your session has expired. Please sign in again." }, 401);
    if (String(user.app_metadata?.role || "").toLowerCase() !== "admin") {
      return json({ success: false, error: "Administrator access is required." }, 403);
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [profiles, ledger, board] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("wallet_ledger")
        .select("id,user_id,entry_type,amount_kobo,description,status,created_at")
        .order("created_at", { ascending: false }).limit(12),
      admin.from("platform_settings").select("sms_board_config").eq("singleton", true).maybeSingle(),
    ]);
    for (const result of [profiles, ledger, board]) {
      if (result.error) throw new Error("Unable to load one or more live dashboard records.");
    }

    const orders: Record<string, unknown>[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await admin.from("sparkle_sms_orders")
        .select("id,user_id,provider_key,country_iso,country_name,service_name,phone_number,customer_price_kobo,provider_cost_kobo,status,created_at")
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error("Unable to load number-order reporting data.");
      const page = data || [];
      orders.push(...page);
      if (page.length < pageSize) break;
      if (orders.length >= 50000) break;
    }

    return json({
      success: true,
      customers_count: profiles.count || 0,
      ledger: ledger.data || [],
      orders,
      orders_truncated: orders.length >= 50000,
      sms_board_config: board.data?.sms_board_config || {},
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Admin dashboard endpoint failed:", error);
    return json({ success: false, error: error instanceof Error ? error.message : "Unable to load the admin dashboard." }, 500);
  }
});
