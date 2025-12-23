import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface InvoiceEmailRequest {
  invoiceId: string;
  emailType: "new" | "reminder" | "receipt";
  customMessage?: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { invoiceId, emailType, customMessage }: InvoiceEmailRequest = await req.json();

    if (!invoiceId || !emailType) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: invoiceId and emailType" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch invoice with related data including shul slug for payment URL
    const { data: invoice, error: invoiceError } = await supabase
      .from("invoices")
      .select(`
        *,
        people:person_id (
          first_name,
          last_name,
          email
        ),
        shuls:shul_id (
          name,
          slug,
          email,
          phone,
          address,
          city,
          state,
          zip
        ),
        invoice_items (
          description,
          quantity,
          unit_price,
          total_amount
        )
      `)
      .eq("id", invoiceId)
      .single();

    if (invoiceError || !invoice) {
      console.error("Error fetching invoice:", invoiceError);
      return new Response(
        JSON.stringify({ error: "Invoice not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const memberEmail = invoice.people?.email;
    if (!memberEmail) {
      return new Response(
        JSON.stringify({ error: "Member has no email address" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const memberName = `${invoice.people?.first_name || ""} ${invoice.people?.last_name || ""}`.trim();
    const shulName = invoice.shuls?.name || "Organization";
    const shulSlug = invoice.shuls?.slug || "";
    const invoiceNumber = invoice.invoice_number;
    const totalAmount = invoice.total_amount || 0;
    const balanceDue = invoice.balance_due || 0;
    const dueDate = invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : "Upon Receipt";

    // Build payment URL - requires PROJECT_URL to be set in secrets
    const projectUrl = Deno.env.get("PROJECT_URL");
    if (!projectUrl) {
      console.error("PROJECT_URL environment variable is not set");
      return new Response(
        JSON.stringify({ error: "Payment URL configuration missing. Please set PROJECT_URL in secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    // Check if subdomain routing is enabled
    const isSubdomainEnabled = Deno.env.get("USE_SUBDOMAIN_ROUTING") === 'true';
    let paymentUrl: string;
    
    if (isSubdomainEnabled) {
      // Subdomain routing: {slug}.{baseUrl}/pay/{invoiceId}
      const baseUrl = projectUrl.replace(/^https?:\/\//, '');
      paymentUrl = `https://${shulSlug}.${baseUrl}/pay/${invoiceId}`;
    } else {
      // Path-based routing: {projectUrl}/s/{slug}/pay/{invoiceId}
      paymentUrl = `${projectUrl}/s/${shulSlug}/pay/${invoiceId}`;
    }

    // Build line items HTML
    const lineItemsHtml = invoice.invoice_items?.map((item: any) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #eee;">${item.description}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${item.quantity || 1}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">$${(item.unit_price || 0).toFixed(2)}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">$${(item.total_amount || 0).toFixed(2)}</td>
      </tr>
    `).join("") || "";

    // Pay Now button HTML
    const payNowButton = balanceDue > 0 ? `
      <div style="text-align: center; margin: 30px 0;">
        <a href="${paymentUrl}" 
           style="display: inline-block; background-color: #4F46E5; color: white; padding: 14px 32px; 
                  text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px;">
          Pay Now - $${balanceDue.toFixed(2)}
        </a>
      </div>
      <p style="text-align: center; color: #666; font-size: 12px; margin-top: 10px;">
        Click the button above to pay securely online. No login required.
      </p>
    ` : "";

    let emailSubject: string;
    let emailHtml: string;

    if (emailType === "new") {
      emailSubject = `Invoice #${invoiceNumber} from ${shulName}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Invoice #${invoiceNumber}</h2>
          <p>Dear ${memberName},</p>
          <p>Please find your invoice from ${shulName} below.</p>
          
          ${customMessage ? `<p style="background: #f5f5f5; padding: 12px; border-radius: 6px;">${customMessage}</p>` : ""}
          
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <thead>
              <tr style="background: #f5f5f5;">
                <th style="padding: 10px; text-align: left;">Description</th>
                <th style="padding: 10px; text-align: center;">Qty</th>
                <th style="padding: 10px; text-align: right;">Price</th>
                <th style="padding: 10px; text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${lineItemsHtml}
            </tbody>
          </table>
          
          <div style="text-align: right; margin-top: 20px;">
            <p style="margin: 5px 0;"><strong>Total:</strong> $${totalAmount.toFixed(2)}</p>
            <p style="margin: 5px 0; font-size: 18px; color: #4F46E5;"><strong>Balance Due:</strong> $${balanceDue.toFixed(2)}</p>
            <p style="margin: 5px 0; color: #666;">Due Date: ${dueDate}</p>
          </div>
          
          ${payNowButton}
          
          <p style="color: #666; font-size: 14px; margin-top: 30px;">
            If you have any questions about this invoice, please contact us.
          </p>
          
          <p>Thank you,<br>${shulName}</p>
        </div>
      `;
    } else if (emailType === "reminder") {
      emailSubject = `Reminder: Invoice #${invoiceNumber} from ${shulName}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #dc2626;">Payment Reminder</h2>
          <p>Dear ${memberName},</p>
          <p>This is a friendly reminder that you have an outstanding balance with ${shulName}.</p>
          
          ${customMessage ? `<p style="background: #f5f5f5; padding: 12px; border-radius: 6px;">${customMessage}</p>` : ""}
          
          <div style="background: #fff3cd; padding: 15px; border-radius: 6px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Invoice #:</strong> ${invoiceNumber}</p>
            <p style="margin: 5px 0; font-size: 18px;"><strong>Balance Due:</strong> $${balanceDue.toFixed(2)}</p>
            <p style="margin: 5px 0;"><strong>Due Date:</strong> ${dueDate}</p>
          </div>
          
          ${payNowButton}
          
          <p style="color: #666; font-size: 14px; margin-top: 30px;">
            If you have already made this payment, please disregard this reminder.
          </p>
          
          <p>Thank you,<br>${shulName}</p>
        </div>
      `;
    } else {
      // Receipt
      emailSubject = `Payment Receipt for Invoice #${invoiceNumber} from ${shulName}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #22c55e;">Payment Received</h2>
          <p>Dear ${memberName},</p>
          <p>Thank you for your payment! This email confirms that we have received your payment.</p>
          
          <div style="background: #f0fdf4; padding: 15px; border-radius: 6px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Invoice #:</strong> ${invoiceNumber}</p>
            <p style="margin: 5px 0;"><strong>Amount Paid:</strong> $${(totalAmount - balanceDue).toFixed(2)}</p>
            <p style="margin: 5px 0;"><strong>Remaining Balance:</strong> $${balanceDue.toFixed(2)}</p>
          </div>
          
          ${customMessage ? `<p>${customMessage}</p>` : ""}
          
          <p>Thank you for your support!</p>
          
          <p>Best regards,<br>${shulName}</p>
        </div>
      `;
    }

    console.log(`Sending ${emailType} email for invoice ${invoiceNumber} to:`, memberEmail);

    const emailResponse = await resend.emails.send({
      from: `${shulName} <noreply@notifications.primeairupstate.com>`,
      to: [memberEmail],
      subject: emailSubject,
      html: emailHtml,
    });

    console.log("Email sent successfully:", emailResponse);

    // Log the activity
    try {
      await supabase.from("activity_logs").insert({
        shul_id: invoice.shul_id,
        type: "email",
        status: "sent",
        to_name: memberName,
        to_email: memberEmail,
        subject: emailSubject,
        entity_type: "invoice",
        entity_id: invoiceId,
        person_id: invoice.person_id,
        metadata: {
          email_type: emailType,
          invoice_number: invoiceNumber,
          amount: balanceDue,
          resend_id: emailResponse?.data?.id
        }
      });
    } catch (logError) {
      console.error("Error logging activity:", logError);
      // Don't fail the request if logging fails
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        message: `${emailType} email sent successfully`,
        emailResponse
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      }
    );
  } catch (error: unknown) {
    console.error("Error sending invoice email:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
};

serve(handler);
