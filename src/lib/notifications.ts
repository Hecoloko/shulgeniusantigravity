import { supabase } from "@/integrations/supabase/client";

export type NotificationType = 'email' | 'sms' | 'system';

interface SendNotificationParams {
    shul_id: string;
    type: NotificationType;
    to_name?: string;
    to_email?: string;
    to_phone?: string;
    subject: string;
    message?: string;
    entity_type?: string;
    entity_id?: string;
    person_id?: string;
}

/**
 * Logs a notification to the activity_logs table.
 * Currently simulates sending by marking status as 'sent' immediately.
 * In the future, this could trigger an Edge Function to actually send via Postmark/Twilio.
 */
export const sendNotification = async (params: SendNotificationParams) => {
    try {
        const { error } = await supabase
            .from('activity_logs')
            .insert({
                shul_id: params.shul_id,
                type: params.type,
                status: 'sent', // Simulating successful send
                to_name: params.to_name,
                to_email: params.to_email,
                to_phone: params.to_phone,
                subject: params.subject,
                message: params.message,
                entity_type: params.entity_type,
                entity_id: params.entity_id,
                person_id: params.person_id,
                created_at: new Date().toISOString(),
            });

        if (error) {
            console.error('Failed to log notification:', error);
            return { success: false, error };
        }

        return { success: true };
    } catch (err) {
        console.error('Exception logging notification:', err);
        return { success: false, error: err };
    }
};
