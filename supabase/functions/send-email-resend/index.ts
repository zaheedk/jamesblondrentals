import { privilegedAccess } from "../_shared/privileged-access.ts";
import { AccessError } from "../_shared/customer-access.ts";
import { looksLikeSpam, publicEnquiry } from "../_shared/public-enquiry-policy.ts";
import { verifyContactCaptcha } from "../_shared/contact-captcha.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface EmailRequest {
  to: string;
  subject: string;
  html: string;
  from?: string;
  replyTo?: string;
  attachments?: Array<{ filename: string; content: string; content_type?: string }>;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
  if (!RESEND_API_KEY) {
    console.error("RESEND_API_KEY not configured");
    return new Response(
      JSON.stringify({ error: "Server configuration error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    const text = await req.text();
    if (text.length > 1100000) throw new AccessError('Request too large', 400);
    const raw = JSON.parse(text);
    const enquiry = publicEnquiry(raw);
    if (enquiry) {
      const age = await verifyContactCaptcha(raw);
      if (looksLikeSpam(raw, age)) {
        console.log("Dropped likely spam enquiry");
        return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    if (!enquiry) await privilegedAccess(req);
    const { to, subject, html, from, replyTo, attachments }: EmailRequest = enquiry ?? raw;
    if (typeof to !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || typeof subject !== 'string' || subject.length > 254 || typeof html !== 'string' || html.length > 1000000) throw new AccessError('Invalid email',400);

    if (!to || !subject || !html) {
      return new Response(
        JSON.stringify({ error: "to, subject, and html are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const emailPayload: Record<string, unknown> = {
      from: "James Blond Rentals <info@jamesblond.co.nz>",
      to: [to],
      subject,
      html,
    };

    if (replyTo) {
      emailPayload.reply_to = [replyTo];
    }

    if (attachments && attachments.length > 0) {
      emailPayload.attachments = attachments;
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
        ...(enquiry ? { "Idempotency-Key": `enquiry-${enquiry.requestId}` } : {}),
      },
      body: JSON.stringify(emailPayload),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error("Resend API error:", data);
      return new Response(
        JSON.stringify({ error: "Failed to send email", details: data }),
        { status: res.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, id: data.id }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error sending email:", error);
    return new Response(
      JSON.stringify({ error: error instanceof AccessError ? error.message : "Internal server error" }),
      { status: error instanceof AccessError ? error.status : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
