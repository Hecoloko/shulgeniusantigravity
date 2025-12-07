import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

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

    // For now, we'll just log the invite since email service isn't configured
    // In production, you would integrate with an email service like Resend, SendGrid, etc.
    console.log("=== Member Portal Invite ===");
    console.log(`To: ${memberEmail}`);
    console.log(`Name: ${memberName}`);
    console.log(`Shul: ${shulName}`);
    console.log(`Signup URL: ${signupUrl}`);
    if (customMessage) {
      console.log(`Custom Message: ${customMessage}`);
    }

    // Email template that would be sent
    const emailSubject = `${shulName} - You're invited to the Member Portal`;
    const emailBody = `
Dear ${memberName},

You've been invited to create your account on the ${shulName} member portal!

With your member portal account, you can:
• View your balance and payment history
• Pay invoices online
• See your subscriptions and payment plans
• Access your profile information

${customMessage ? `Message from ${shulName}:\n${customMessage}\n\n` : ''}
Click the link below to create your account:
${signupUrl}

Simply use your email address (${memberEmail}) to verify your membership and set up your password.

If you have any questions, please contact the shul office.

Best regards,
${shulName}
    `.trim();

    console.log("Email Subject:", emailSubject);
    console.log("Email Body:", emailBody);

    // TODO: Integrate with email service
    // Example with Resend:
    // const resend = new Resend(Deno.env.get('RESEND_API_KEY'));
    // await resend.emails.send({
    //   from: `${shulName} <noreply@yourdomain.com>`,
    //   to: memberEmail,
    //   subject: emailSubject,
    //   text: emailBody,
    // });

    return new Response(
      JSON.stringify({ 
        success: true,
        message: "Invite prepared (email service not configured)",
        signupUrl 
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
