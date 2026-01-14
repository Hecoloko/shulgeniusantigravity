import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";



const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface WelcomeEmailRequest {
  shulId: string;
  userId: string;
  userEmail: string;
  userName: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      console.error("[send-welcome-email] RESEND_API_KEY not configured");
      return new Response(
        JSON.stringify({ error: "RESEND_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const resend = new Resend(resendApiKey);

    const { shulId, userId, userEmail, userName }: WelcomeEmailRequest = await req.json();

    console.log("[send-welcome-email] Request received:", { shulId, userId, userEmail, userName });

    if (!shulId || !userId || !userEmail) {
      console.error("[send-welcome-email] Missing required fields");
      return new Response(
        JSON.stringify({ error: "Missing required fields: shulId, userId, and userEmail" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    let projectUrl = Deno.env.get("PROJECT_URL");

    // Fallback logic for production URL
    if (!projectUrl || projectUrl.includes("localhost") || projectUrl.includes("127.0.0.1")) {
      projectUrl = "https://shulgenius2.vercel.app";
      console.log("[send-welcome-email] PROJECT_URL not set or localhost, using fallback:", projectUrl);
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch shul details
    const { data: shul, error: shulError } = await supabase
      .from("shuls")
      .select("id, name, slug")
      .eq("id", shulId)
      .single();

    if (shulError || !shul) {
      console.error("[send-welcome-email] Shul not found:", shulError);
      return new Response(
        JSON.stringify({ error: "Shul not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("[send-welcome-email] Shul found:", { shulName: shul.name, slug: shul.slug });

    // Build URLs - using subdomain pattern for production
    // The PROJECT_URL should be the base domain (e.g., shulgenius.primeairupstate.com)
    // We'll construct tenant URLs using subdomain pattern
    const baseUrl = projectUrl.replace(/^https?:\/\//, '');
    const isSubdomainEnabled = Deno.env.get("USE_SUBDOMAIN_ROUTING") === 'true';

    let memberPortalUrl: string;
    let adminPortalUrl: string;

    if (isSubdomainEnabled) {
      // Subdomain routing: {slug}.{baseUrl}
      memberPortalUrl = `https://${shul.slug}.${baseUrl}`;
      adminPortalUrl = `https://${shul.slug}.${baseUrl}/dashboard`;
    } else {
      // Path-based routing: {baseUrl}/s/{slug}
      memberPortalUrl = `${projectUrl}/s/${shul.slug}`;
      adminPortalUrl = `${projectUrl}/dashboard`;
    }

    const emailSubject = `Welcome to ShulGenius - ${shul.name} is ready!`;

    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f9fafb;">
          <div style="background-color: #0f172a; padding: 40px 30px; border-radius: 12px 12px 0 0; text-align: center; border-bottom: 4px solid #d97706;">
          <h1 style="color: white; margin: 0; font-family: Georgia, serif; font-size: 32px;">Welcome to ShulGenius!</h1>
          <p style="color: #94a3b8; margin-top: 10px; font-size: 16px; font-style: italic;">Your community platform is ready</p>
        </div>
        
        <div style="background: white; padding: 30px; border-radius: 0 0 12px 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
          <p style="font-size: 16px; color: #334155;">Dear ${userName || 'Admin'},</p>
          
          <p style="font-size: 16px; color: #334155; line-height: 1.6;">
            Congratulations! <strong style="color: #0f172a;">${shul.name}</strong> has been successfully created. 
            You now have a powerful digital home for your congregation.
          </p>
          
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 25px; margin: 25px 0;">
            <h3 style="color: #0f172a; margin-top: 0; margin-bottom: 20px; font-family: Georgia, serif; border-bottom: 1px solid #cbd5e1; padding-bottom: 10px;">Your New Portal</h3>
            
            <div style="margin-bottom: 20px;">
              <p style="margin: 0 0 5px 0; font-weight: 700; color: #0f172a; text-transform: uppercase; font-size: 12px; letter-spacing: 0.05em;">Member Portal</p>
              <a href="${memberPortalUrl}" style="color: #2563eb; text-decoration: none; font-weight: 500; font-size: 16px;">${memberPortalUrl}</a>
              <p style="margin: 5px 0 0 0; font-size: 13px; color: #64748b;">Share this link with your members</p>
            </div>
            
            <div>
              <p style="margin: 0 0 5px 0; font-weight: 700; color: #0f172a; text-transform: uppercase; font-size: 12px; letter-spacing: 0.05em;">Admin Dashboard</p>
              <a href="${adminPortalUrl}" style="color: #2563eb; text-decoration: none; font-weight: 500; font-size: 16px;">${adminPortalUrl}</a>
              <p style="margin: 5px 0 0 0; font-size: 13px; color: #64748b;">Log in here to manage everything</p>
            </div>
          </div>
          
          <h3 style="color: #0f172a; margin-bottom: 15px; font-family: Georgia, serif;">Getting Started Checklist</h3>
          
          <ol style="color: #334155; padding-left: 20px; line-height: 1.8;">
            <li><strong>Add Members:</strong> Import your congregation roster.</li>
            <li><strong>Invite Admins:</strong> Add your team to help manage the shul.</li>
            <li><strong>Configure Payments:</strong> Connect Cardknox/Stripe to accept donations.</li>
            <li><strong>Create Campaigns:</strong> Launch your first fundraising appeal.</li>
            <li><strong>Customize:</strong> Upload your logo and set your schedule.</li>
          </ol>
          
          <div style="text-align: center; margin: 35px 0;">
            <a href="${adminPortalUrl}" 
               style="display: inline-block; background-color: #0f172a; 
                      color: white; padding: 16px 36px; text-decoration: none; border-radius: 6px; 
                      font-weight: 600; font-size: 16px; border: 1px solid #0f172a; transition: all 0.2s;">
              Access Admin Dashboard &rarr;
            </a>
          </div>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
            Need help? Reply to this email or visit our documentation. We're here to help you succeed!
          </p>
          
          <p style="color: #374151; margin-top: 20px;">
            Best regards,<br>
            <strong>The ShulGenius Team</strong>
          </p>
        </div>
        
        <div style="text-align: center; padding: 20px; color: #9ca3af; font-size: 12px;">
          <p>Powered by ShulGenius • Smart Synagogue Management</p>
        </div>
      </body>
      </html>
    `;

    console.log("[send-welcome-email] Sending email to:", userEmail);

    const emailResponse = await resend.emails.send({
      from: "ShulGenius <notifications@notifications.shulgenius.com>",
      to: [userEmail],
      subject: emailSubject,
      html: emailHtml,
    });

    console.log("[send-welcome-email] Email sent successfully:", emailResponse);

    // Log the activity
    try {
      await supabase.from("activity_logs").insert({
        shul_id: shulId,
        type: "email",
        status: "sent",
        to_name: userName,
        to_email: userEmail,
        subject: emailSubject,
        entity_type: "shul",
        entity_id: shulId,
        created_by: userId,
        metadata: {
          email_type: "welcome",
          resend_id: emailResponse?.data?.id
        }
      });
    } catch (logError) {
      console.error("[send-welcome-email] Error logging activity:", logError);
      // Don't fail if logging fails
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Welcome email sent successfully",
        emailResponse
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );
  } catch (error: unknown) {
    console.error("[send-welcome-email] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
};

serve(handler);
