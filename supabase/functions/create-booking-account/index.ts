import { privilegedAccess } from "../_shared/privileged-access.ts";
import { AccessError } from "../_shared/customer-access.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.0";
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { ACTIVATION_BOOKING_STATUSES, normalizeAccountEmail, hasActualBooking, accountWasActivated, findAccountByEmail } from '../_shared/activation-eligibility.ts';

const SITE_URL = "https://www.jamesblond.co.nz";
const LOGO_URL = "https://www.jamesblond.co.nz/lovable-uploads/900107e8-dbcb-44ce-96a9-0588959abf24.png";

function buildInviteEmailHtml(activateUrl: string): string {
  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background-color:#f4f7f6;font-family:'Segoe UI',Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f7f6;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#ffffff;border-radius:8px;overflow:hidden;">
        <!-- Header -->
        <tr>
          <td style="background-color:#002147;padding:24px 30px;text-align:center;">
            <img src="${LOGO_URL}" width="160" height="auto" alt="James Blond Rentals" style="margin:0 auto;" />
          </td>
        </tr>
        <tr><td style="border-top:1px solid #e2e8f0;"></td></tr>
        <!-- Body -->
        <tr><td style="padding:24px 30px 0;">
          <h1 style="font-size:22px;font-weight:bold;color:#002147;margin:0 0 16px;">Thank You for Your Booking!</h1>
          <p style="font-size:15px;color:#334155;line-height:1.6;margin:0 0 16px;">
            We appreciate you choosing James Blond Rentals for your vehicle hire. To make your experience even better, we've created an account for you on our website.
          </p>
          <p style="font-size:15px;color:#334155;line-height:1.6;margin:0 0 16px;">
            By activating your account, you'll be able to:
          </p>
          <p style="font-size:15px;color:#0d6b3d;line-height:1.6;margin:4px 0 4px 10px;font-weight:600;">✓ View and manage your bookings</p>
          <p style="font-size:15px;color:#0d6b3d;line-height:1.6;margin:4px 0 4px 10px;font-weight:600;">✓ Upload your licence for a faster pick-up</p>
          <p style="font-size:15px;color:#0d6b3d;line-height:1.6;margin:4px 0 4px 10px;font-weight:600;">✓ Add additional drivers and your payment card securely</p>
          <p style="font-size:15px;color:#0d6b3d;line-height:1.6;margin:4px 0 4px 10px;font-weight:600;">✓ Access your rental history anytime</p>
        </td></tr>
        <!-- Button -->
        <tr><td style="text-align:center;padding:24px 30px;">
          <a href="${activateUrl}" style="display:inline-block;background-color:#0d6b3d;color:#ffffff;font-size:16px;font-weight:bold;border-radius:8px;padding:14px 32px;text-decoration:none;">
            Activate My Account
          </a>
        </td></tr>
        <tr><td style="padding:0 30px 24px;text-align:center;">
          <p style="font-size:13px;color:#64748b;line-height:1.5;margin:0;">
            You can also sign in with Google if your email is linked to a Google account.
          </p>
        </td></tr>
        <tr><td style="border-top:1px solid #e2e8f0;"></td></tr>
        <!-- Footer -->
        <tr><td style="padding:16px 30px;text-align:center;">
          <p style="font-size:12px;color:#94a3b8;margin:0 0 4px;">If you didn't make a booking with us, you can safely ignore this email.</p>
          <p style="font-size:12px;color:#94a3b8;margin:0 0 4px;">James Blond Rentals · 0800 525 663 · info@jamesblond.co.nz</p>
          <p style="font-size:12px;color:#94a3b8;margin:0;">129 Andrew Baxter Drive, Māngere, Auckland 2022</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    await privilegedAccess(req);
    const parsed = z.object({ email: z.string().trim().email().max(254), firstName: z.string().max(100).optional(), lastName: z.string().max(100).optional() }).strict().safeParse(await req.json());
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: "Valid email and customer details are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { firstName, lastName } = parsed.data;
    const email = normalizeAccountEmail(parsed.data.email);
    const emailLower = email;
    const emailPattern = email.replace(/[\\%_]/g, '\\$&');
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) throw new Error('Account service not configured');
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // A quote reference or browser payment claim is not an actual booking.
    // Check persisted booking status before creating accounts or sending emails.
    const { data: bookings, error: bookingError } = await supabase.from('bookings')
      .select('customer_email, booking_status').ilike('customer_email', emailPattern)
      .in('booking_status', ACTIVATION_BOOKING_STATUSES).limit(1);
    if (bookingError) throw new Error('Unable to verify booking eligibility');
    if (!hasActualBooking(bookings ?? [], email)) {
      return new Response(JSON.stringify({ skipped: true, message: 'No eligible booking' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (!resendApiKey) {
      console.error("RESEND_API_KEY not configured");
      return new Response(
        JSON.stringify({ error: "Email service not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Link any bookings made with this email to the user's account
    const linkBookings = async (userId: string) => {
      const { error: linkError, count } = await supabase
        .from("bookings")
        .update({ user_id: userId })
        .is("user_id", null)
        .is("date_closed", null)
        .neq("payment_status", "paid")
        .not("booking_status", "in", "(returned,completed,closed,cancelled)")
        .ilike("customer_email", emailPattern);
      if (linkError) {
        console.error("Error linking bookings:", linkError);
      } else if (count) {
        console.log(`Linked ${count} bookings to user ${userId}`);
      }
    };

    // Check if user already exists
    const existingUser = await findAccountByEmail(emailLower, async page => {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error('Unable to verify account activation');
      return data.users;
    });
    if (existingUser) await linkBookings(existingUser.id);
    if (existingUser && accountWasActivated(existingUser, emailLower)) {
      return new Response(
        JSON.stringify({ skipped: true, message: "Account already activated" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create user with a random password (they'll reset via the link)
    const tempPassword = crypto.randomUUID();
    const fullName = `${firstName || ""} ${lastName || ""}`.trim();

    const { data, error } = existingUser ? { data: { user: existingUser }, error: null } : await supabase.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
      },
    });

    if (error) {
      console.error("Error creating user account:", error);
      return new Response(
        JSON.stringify({ error: error.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`User account created for ${email}, userId: ${data.user?.id}`);

    // Link any existing bookings made with this email
    if (data.user?.id) {
      await linkBookings(data.user.id);
    }

    // Generate a password recovery link so they can set their own password
    const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
      type: "recovery",
      email,
      options: {
        redirectTo: `${SITE_URL}/reset-password`,
      },
    });

    if (linkError) {
      console.error("Error generating recovery link:", linkError);
      return new Response(
        JSON.stringify({ error: "Account created but failed to generate activation link" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build the activation URL from the generated link properties
    const tokenHash = linkData?.properties?.hashed_token;
    if (!tokenHash) throw new Error('Unable to generate activation link');
    const activateUrl = `${SITE_URL}/reset-password?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`;
    console.log(`Recovery link generated for ${email}`);

    // Send the invite email to every new customer
    let emailId: string | null = null;
    const emailHtml = buildInviteEmailHtml(activateUrl);

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: "James Blond Rentals <info@jamesblond.co.nz>",
        to: [email],
        subject: "Activate Your James Blond Rentals Account",
        html: emailHtml,
      }),
    });

    const resendData = await resendRes.json();

    if (!resendRes.ok) {
      console.error("Resend API error:", resendData);
      return new Response(
        JSON.stringify({ error: "Account created but failed to send email", details: resendData }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    emailId = resendData.id;
    console.log(`Branded invite email sent to ${email} via Resend, id: ${emailId}`);

    // Note: Savo sync is now triggered only after successful payment (PaymentSuccess page)

    return new Response(
      JSON.stringify({ success: true, emailId }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error in create-booking-account:", error);
    return new Response(
      JSON.stringify({ error: error instanceof AccessError ? error.message : "Internal server error" }),
      { status: error instanceof AccessError ? error.status : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
