import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface InviteRequest {
  memberEmail: string;
  memberName: string;
  shulName: string;
  signupUrl: string;
  customMessage?: string;
}

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { memberEmail, memberName, shulName, signupUrl, customMessage }: InviteRequest = await req.json();

    if (!memberEmail || !memberName || !shulName || !signupUrl) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("Sending member invite email to:", memberEmail);

    const emailSubject = `${shulName} - You're invited to the Member Portal`;
    const emailHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Welcome to ${shulName}!</h2>
        <p>Dear ${memberName},</p>
        <p>You've been invited to create your account on the ${shulName} member portal!</p>
        
        <p>With your member portal account, you can:</p>
        <ul>
          <li>View your balance and payment history</li>
          <li>Pay invoices online</li>
          <li>See your subscriptions and payment plans</li>
          <li>Access your profile information</li>
        </ul>
        
        ${customMessage ? `<p><strong>Message from ${shulName}:</strong><br>${customMessage}</p>` : ''}
        
        <p style="margin: 24px 0;">
          <a href="${signupUrl}" style="background-color: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Create Your Account
          </a>
        </p>
        
        <p style="color: #666; font-size: 14px;">
          Simply use your email address (${memberEmail}) to verify your membership and set up your password.
        </p>
        
        <p style="color: #666; font-size: 14px;">
          If you have any questions, please contact the shul office.
        </p>
        
        <p>Best regards,<br>${shulName}</p>
      </div>
    `;

    const emailResponse = await resend.emails.send({
      from: `${shulName} <noreply@notifications.primeairupstate.com>`,
      to: [memberEmail],
      subject: emailSubject,
      html: emailHtml,
    });

    console.log("Email sent successfully:", emailResponse);

    return new Response(
      JSON.stringify({ 
        success: true,
        message: "Invite sent successfully",
        signupUrl,
        emailResponse
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      }
    );
  } catch (error: unknown) {
    console.error("Error processing invite:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
};

serve(handler);
