import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Sola Recurring API base URL
const SOLA_RECURRING_API = 'https://api.cardknox.com/v2';

/**
 * Map frequency to Sola IntervalType and IntervalCount
 */
function mapFrequencyToSola(frequency: string): { intervalType: string; intervalCount: number; calendarCulture: string } {
  switch (frequency) {
    case 'daily':
      return { intervalType: 'day', intervalCount: 1, calendarCulture: 'Gregorian' };
    case 'weekly':
      return { intervalType: 'week', intervalCount: 1, calendarCulture: 'Gregorian' };
    case 'monthly':
      return { intervalType: 'month', intervalCount: 1, calendarCulture: 'Gregorian' };
    case 'monthly_hebrew':
      return { intervalType: 'month', intervalCount: 1, calendarCulture: 'Hebrew' };
    case 'quarterly':
      return { intervalType: 'month', intervalCount: 3, calendarCulture: 'Gregorian' };
    case 'annual':
      return { intervalType: 'year', intervalCount: 1, calendarCulture: 'Gregorian' };
    default:
      return { intervalType: 'month', intervalCount: 1, calendarCulture: 'Gregorian' };
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      throw new Error('Unauthorized');
    }

    const { 
      action,
      processor_account_id,
      customer_data,
      payment_method_data,
      schedule_data,
      subscription_id,
      frequency // For mapping to Sola params
    } = await req.json();

    if (!action || !processor_account_id) {
      throw new Error('Missing required fields: action and processor_account_id');
    }

    console.log(`Processing Sola recurring action: ${action}`);

    // Get user's shul_id
    const { data: userData } = await supabase
      .from('users')
      .select('shul_id')
      .eq('id', user.id)
      .single();

    if (!userData) {
      throw new Error('User not found');
    }

    // Decrypt processor credentials
    const { data: credentials, error: decryptError } = await supabase
      .rpc('decrypt_processor_credentials', {
        p_processor_account_id: processor_account_id
      });

    if (decryptError || !credentials) {
      throw new Error('Failed to retrieve payment processor credentials');
    }

    // Use the Transaction Key (xKey) for API calls - this is the secret key
    const apiKey = credentials.xKey;
    if (!apiKey) {
      throw new Error('Cardknox API key not configured');
    }

    let endpoint = '';
    let requestBody: any = {};

    // Handle different actions
    switch (action) {
      case 'create_customer': {
        endpoint = '/CreateCustomer';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          CustomerNumber: customer_data?.CustomerNumber || `CUST-${Date.now()}`,
          FirstName: customer_data?.FirstName,
          LastName: customer_data?.LastName,
          Email: customer_data?.Email,
          Phone: customer_data?.Phone,
          BillStreetAddress: customer_data?.BillStreetAddress,
          BillCity: customer_data?.BillCity,
          BillState: customer_data?.BillState,
          BillZip: customer_data?.BillZip,
          CustomField1: customer_data?.CustomField1, // Can store person_id
        };
        break;
      }

      case 'create_payment_method': {
        endpoint = '/CreatePaymentMethod';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          CustomerId: payment_method_data?.CustomerId,
          Token: payment_method_data?.Token, // iFields token
          TokenType: payment_method_data?.TokenType || 'cc',
          Cvv: payment_method_data?.Cvv, // CVV token
          Exp: payment_method_data?.Exp, // MMYY format
          Name: payment_method_data?.Name,
          Zip: payment_method_data?.Zip,
        };
        break;
      }

      case 'create_schedule': {
        endpoint = '/CreateSchedule';
        
        // Map frequency to Sola parameters
        const solaParams = frequency ? mapFrequencyToSola(frequency) : { 
          intervalType: 'month', 
          intervalCount: 1, 
          calendarCulture: 'Gregorian' 
        };

        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          CustomerId: schedule_data?.CustomerId,
          PaymentMethodId: schedule_data?.PaymentMethodId,
          Amount: schedule_data?.Amount,
          IntervalType: schedule_data?.IntervalType || solaParams.intervalType,
          IntervalCount: schedule_data?.IntervalCount || solaParams.intervalCount,
          CalendarCulture: schedule_data?.CalendarCulture || solaParams.calendarCulture,
          StartDate: schedule_data?.StartDate, // YYYY-MM-DD format
          TotalPayments: schedule_data?.TotalPayments || null, // null = indefinite
          Description: schedule_data?.Description,
          SkipSaturdayAndHolidays: schedule_data?.SkipSaturdayAndHolidays ?? true,
          Invoice: schedule_data?.Invoice,
        };
        break;
      }

      case 'update_schedule': {
        endpoint = '/UpdateSchedule';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          ScheduleId: schedule_data?.ScheduleId,
          Amount: schedule_data?.Amount,
          IntervalType: schedule_data?.IntervalType,
          IntervalCount: schedule_data?.IntervalCount,
          TotalPayments: schedule_data?.TotalPayments,
        };
        break;
      }

      case 'disable_schedule': {
        endpoint = '/DisableSchedule';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          ScheduleId: schedule_data?.ScheduleId,
        };
        break;
      }

      case 'enable_schedule': {
        endpoint = '/EnableSchedule';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          ScheduleId: schedule_data?.ScheduleId,
        };
        break;
      }

      case 'delete_schedule': {
        endpoint = '/DeleteSchedule';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          ScheduleId: schedule_data?.ScheduleId,
        };
        break;
      }

      case 'update_payment_method': {
        endpoint = '/UpdatePaymentMethod';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          PaymentMethodId: payment_method_data?.PaymentMethodId,
          Token: payment_method_data?.Token,
          Cvv: payment_method_data?.Cvv,
          Exp: payment_method_data?.Exp,
          Name: payment_method_data?.Name,
          Zip: payment_method_data?.Zip,
        };
        break;
      }

      case 'get_customer': {
        endpoint = '/GetCustomer';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          CustomerId: customer_data?.CustomerId,
        };
        break;
      }

      case 'get_schedules': {
        endpoint = '/GetSchedules';
        requestBody = {
          SoftwareName: credentials.xSoftwareName || 'ShulGenius',
          SoftwareVersion: credentials.xSoftwareVersion || '1.0',
          CustomerId: customer_data?.CustomerId,
        };
        break;
      }

      default:
        throw new Error(`Unsupported action: ${action}`);
    }

    console.log(`Calling Sola Recurring API: ${endpoint}`);
    console.log('Request body (sanitized):', { ...requestBody, Token: requestBody.Token ? '[REDACTED]' : undefined });

    const response = await fetch(`${SOLA_RECURRING_API}${endpoint}`, {
      method: 'POST',
      headers: {
        'Authorization': apiKey,
        'Content-Type': 'application/json',
        'X-Recurring-Api-Version': '2.1',
      },
      body: JSON.stringify(requestBody),
    });

    const result = await response.json();
    
    console.log('Sola Recurring API response:', { 
      Result: result.Result, 
      Error: result.Error,
      CustomerId: result.CustomerId,
      PaymentMethodId: result.PaymentMethodId,
      ScheduleId: result.ScheduleId,
    });

    if (result.Result !== 'S') {
      throw new Error(result.Error || `Recurring API request failed: ${result.Result}`);
    }

    // Update subscription record with Sola IDs if needed
    if (subscription_id && (action === 'create_schedule' || action === 'create_payment_method')) {
      const updateData: any = {};
      
      if (action === 'create_schedule' && result.ScheduleId) {
        updateData.processor_subscription_id = result.ScheduleId;
      }
      
      if (result.CustomerId || result.PaymentMethodId) {
        updateData.metadata = {
          sola_customer_id: schedule_data?.CustomerId || result.CustomerId,
          sola_payment_method_id: schedule_data?.PaymentMethodId || result.PaymentMethodId,
          sola_schedule_id: result.ScheduleId,
        };
      }

      if (Object.keys(updateData).length > 0) {
        await supabase
          .from('subscriptions')
          .update(updateData)
          .eq('id', subscription_id);
      }
    }

    console.log('Recurring action processed successfully');

    return new Response(
      JSON.stringify({ 
        success: true,
        result: {
          CustomerId: result.CustomerId,
          PaymentMethodId: result.PaymentMethodId,
          ScheduleId: result.ScheduleId,
          ...result,
        },
        action
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('Error in cardknox-recurring:', error);
    const errorMessage = error instanceof Error ? error.message : 'Recurring action failed';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
