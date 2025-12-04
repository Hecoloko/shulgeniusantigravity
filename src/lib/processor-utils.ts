import { supabase } from "@/integrations/supabase/client";

interface ProcessorResult {
  processorAccountId: string | null;
  processorType: string | null;
  accountName: string | null;
  source: 'campaign' | 'default' | 'none';
  campaignName?: string;
}

/**
 * Get the appropriate payment processor for an invoice based on hierarchy:
 * 1. Invoice item's campaign → campaign's primary processor
 * 2. Shul's default processor setting
 * 3. null (no processor found)
 */
export async function getProcessorForInvoice(invoiceId: string, shulId: string): Promise<ProcessorResult> {
  try {
    // Step 1: Get invoice items and their campaigns
    const { data: invoiceItems, error: itemsError } = await supabase
      .from('invoice_items')
      .select('campaign_id')
      .eq('invoice_id', invoiceId)
      .not('campaign_id', 'is', null);

    if (itemsError) throw itemsError;

    // Step 2: If invoice items have campaigns, find the primary processor
    if (invoiceItems && invoiceItems.length > 0) {
      const campaignId = invoiceItems[0].campaign_id;
      
      // Get campaign's primary processor
      const { data: campaignProcessor, error: cpError } = await supabase
        .from('campaign_processors')
        .select(`
          processor_account_id,
          processor_accounts (
            id,
            account_name,
            is_active,
            payment_processors (
              processor_type
            )
          ),
          campaigns (
            name
          )
        `)
        .eq('campaign_id', campaignId)
        .eq('is_primary', true)
        .maybeSingle();

      if (cpError) throw cpError;

      if (campaignProcessor?.processor_accounts?.is_active) {
        return {
          processorAccountId: campaignProcessor.processor_account_id,
          processorType: (campaignProcessor.processor_accounts as any)?.payment_processors?.processor_type || null,
          accountName: (campaignProcessor.processor_accounts as any)?.account_name || null,
          source: 'campaign',
          campaignName: (campaignProcessor.campaigns as any)?.name
        };
      }
    }

    // Step 3: Fall back to shul's default processor
    const { data: defaultSetting, error: settingError } = await supabase
      .from('settings')
      .select('setting_value')
      .eq('shul_id', shulId)
      .eq('setting_key', 'default_processor_account_id')
      .maybeSingle();

    if (settingError) throw settingError;

    if (defaultSetting?.setting_value) {
      const defaultProcessorId = typeof defaultSetting.setting_value === 'string' 
        ? defaultSetting.setting_value 
        : (defaultSetting.setting_value as any)?.id;

      if (defaultProcessorId) {
        const { data: processor, error: procError } = await supabase
          .from('processor_accounts')
          .select(`
            id,
            account_name,
            is_active,
            payment_processors (
              processor_type
            )
          `)
          .eq('id', defaultProcessorId)
          .eq('is_active', true)
          .maybeSingle();

        if (procError) throw procError;

        if (processor) {
          return {
            processorAccountId: processor.id,
            processorType: (processor.payment_processors as any)?.processor_type || null,
            accountName: processor.account_name,
            source: 'default'
          };
        }
      }
    }

    // No processor found
    return {
      processorAccountId: null,
      processorType: null,
      accountName: null,
      source: 'none'
    };
  } catch (error) {
    console.error('Error getting processor for invoice:', error);
    return {
      processorAccountId: null,
      processorType: null,
      accountName: null,
      source: 'none'
    };
  }
}

/**
 * Get the default processor for a shul
 */
export async function getDefaultProcessor(shulId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('settings')
      .select('setting_value')
      .eq('shul_id', shulId)
      .eq('setting_key', 'default_processor_account_id')
      .maybeSingle();

    if (error) throw error;

    if (data?.setting_value) {
      return typeof data.setting_value === 'string' 
        ? data.setting_value 
        : (data.setting_value as any)?.id || null;
    }
    return null;
  } catch (error) {
    console.error('Error getting default processor:', error);
    return null;
  }
}

/**
 * Set the default processor for a shul
 */
export async function setDefaultProcessor(shulId: string, processorAccountId: string | null): Promise<boolean> {
  try {
    // Check if setting exists
    const { data: existing } = await supabase
      .from('settings')
      .select('id')
      .eq('shul_id', shulId)
      .eq('setting_key', 'default_processor_account_id')
      .maybeSingle();

    if (existing) {
      // Update existing
      const { error } = await supabase
        .from('settings')
        .update({ setting_value: processorAccountId || '' })
        .eq('id', existing.id);

      if (error) throw error;
    } else if (processorAccountId) {
      // Insert new
      const { error } = await supabase
        .from('settings')
        .insert({
          shul_id: shulId,
          setting_key: 'default_processor_account_id',
          setting_value: processorAccountId
        });

      if (error) throw error;
    }

    return true;
  } catch (error) {
    console.error('Error setting default processor:', error);
    return false;
  }
}
