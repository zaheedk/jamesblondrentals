import { customerAccess, AccessError } from "../_shared/customer-access.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SAVO_SUPABASE_URL = "https://kmapvntjwhhtfgvjzsof.supabase.co";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const access = await customerAccess(req);
    const CROSS_APP_SECRET = Deno.env.get("CROSS_APP_SECRET");
    if (!CROSS_APP_SECRET) {
      console.error("CROSS_APP_SECRET not configured");
      return new Response(
        JSON.stringify({ error: "Cross-app secret not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const email = access.user.email;
    if (!email || !access.user.email_confirmed_at) throw new AccessError('Verified account required',403);
    let result = await access.admin.from('bookings').select('customer_first_name,customer_last_name,vehicle_rego,payment_status,booking_status').eq('user_id',access.user.id).in('payment_status',['paid','deposit_paid']).order('created_at',{ascending:false}).limit(1).maybeSingle();
    if (!result.data && !result.error) result = await access.admin.from('bookings').select('customer_first_name,customer_last_name,vehicle_rego,payment_status,booking_status').eq('customer_email',email).in('payment_status',['paid','deposit_paid']).order('created_at',{ascending:false}).limit(1).maybeSingle();
    if (result.error || !result.data || !['confirmed','accepted','hired','returned','completed'].includes(result.data.booking_status ?? '')) throw new AccessError('Verified paid booking required',403);
    const fullName = [result.data.customer_first_name,result.data.customer_last_name].filter(Boolean).join(' ');
    const regoNumber = result.data.vehicle_rego;

    if (!email) {
      return new Response(
        JSON.stringify({ error: "email is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Generate a random password for the Savo account
    const password = crypto.randomUUID();



    const response = await fetch(
      `${SAVO_SUPABASE_URL}/functions/v1/create-external-user`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-cross-app-secret": CROSS_APP_SECRET,
        },
        body: JSON.stringify({
          email,
          password,
          full_name: fullName || "Customer",
          rego_number: regoNumber || "TBC",
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Savo account creation failed:", data);
      return new Response(
        JSON.stringify({ error: data.error || "Failed to create Savo account" }),
        { status: response.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }



    // Return the login_url so the frontend can store/display it
    return new Response(
      JSON.stringify({
        success: true,
        login_url: data.login_url,
        user_id: data.user_id,
        expires_at: data.expires_at,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error in sync-to-savo:", error);
    return new Response(
      JSON.stringify({ error: error instanceof AccessError ? error.message : "Internal server error" }),
      { status: error instanceof AccessError ? error.status : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
