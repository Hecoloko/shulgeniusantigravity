export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          created_at: string
          created_by: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          message: string | null
          metadata: Json | null
          person_id: string | null
          shul_id: string
          status: string
          subject: string | null
          to_email: string | null
          to_name: string | null
          to_phone: string | null
          type: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          message?: string | null
          metadata?: Json | null
          person_id?: string | null
          shul_id: string
          status?: string
          subject?: string | null
          to_email?: string | null
          to_name?: string | null
          to_phone?: string | null
          type: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          message?: string | null
          metadata?: Json | null
          person_id?: string | null
          shul_id?: string
          status?: string
          subject?: string | null
          to_email?: string | null
          to_name?: string | null
          to_phone?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_logs_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_logs_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      attachment_links: {
        Row: {
          attachment_id: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
        }
        Insert: {
          attachment_id: string
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
        }
        Update: {
          attachment_id?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachment_links_attachment_id_fkey"
            columns: ["attachment_id"]
            isOneToOne: false
            referencedRelation: "attachments"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          created_at: string
          file_name: string
          file_size: number | null
          file_type: string | null
          id: string
          shul_id: string
          storage_path: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          file_name: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          shul_id: string
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          shul_id?: string
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_processors: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          is_primary: boolean | null
          processor_account_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          is_primary?: boolean | null
          processor_account_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          is_primary?: boolean | null
          processor_account_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_processors_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_processors_processor_account_id_fkey"
            columns: ["processor_account_id"]
            isOneToOne: false
            referencedRelation: "processor_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          campaign_type: string | null
          created_at: string
          description: string | null
          end_date: string | null
          goal_amount: number | null
          id: string
          is_active: boolean | null
          legacy_name: string | null
          name: string
          scope: Database["public"]["Enums"]["campaign_scope"]
          settings: Json | null
          shul_id: string | null
          start_date: string | null
          updated_at: string
        }
        Insert: {
          campaign_type?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          goal_amount?: number | null
          id?: string
          is_active?: boolean | null
          legacy_name?: string | null
          name: string
          scope?: Database["public"]["Enums"]["campaign_scope"]
          settings?: Json | null
          shul_id?: string | null
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          campaign_type?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          goal_amount?: number | null
          id?: string
          is_active?: boolean | null
          legacy_name?: string | null
          name?: string
          scope?: Database["public"]["Enums"]["campaign_scope"]
          settings?: Json | null
          shul_id?: string | null
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      form_fields: {
        Row: {
          created_at: string
          display_order: number
          field_label: string
          field_options: Json | null
          field_type: string
          form_id: string
          id: string
          is_required: boolean | null
        }
        Insert: {
          created_at?: string
          display_order: number
          field_label: string
          field_options?: Json | null
          field_type: string
          form_id: string
          id?: string
          is_required?: boolean | null
        }
        Update: {
          created_at?: string
          display_order?: number
          field_label?: string
          field_options?: Json | null
          field_type?: string
          form_id?: string
          id?: string
          is_required?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "form_fields_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      forms: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          shul_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          shul_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          shul_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "forms_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          campaign_id: string | null
          created_at: string
          description: string
          event_date: string | null
          id: string
          invoice_id: string
          item_id: string | null
          legacy_campaign: string | null
          legacy_first_name: string | null
          legacy_for_invoice: string | null
          legacy_item_name: string | null
          legacy_last_name: string | null
          legacy_mobile: string | null
          legacy_name: string | null
          legacy_phone: string | null
          legacy_tags: string | null
          line_total: number | null
          notes: string | null
          parsha_chodesh: string | null
          quantity: number | null
          tax_rate: number | null
          total_amount: number
          unit_price: number
        }
        Insert: {
          campaign_id?: string | null
          created_at?: string
          description: string
          event_date?: string | null
          id?: string
          invoice_id: string
          item_id?: string | null
          legacy_campaign?: string | null
          legacy_first_name?: string | null
          legacy_for_invoice?: string | null
          legacy_item_name?: string | null
          legacy_last_name?: string | null
          legacy_mobile?: string | null
          legacy_name?: string | null
          legacy_phone?: string | null
          legacy_tags?: string | null
          line_total?: number | null
          notes?: string | null
          parsha_chodesh?: string | null
          quantity?: number | null
          tax_rate?: number | null
          total_amount: number
          unit_price: number
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          description?: string
          event_date?: string | null
          id?: string
          invoice_id?: string
          item_id?: string | null
          legacy_campaign?: string | null
          legacy_first_name?: string | null
          legacy_for_invoice?: string | null
          legacy_item_name?: string | null
          legacy_last_name?: string | null
          legacy_mobile?: string | null
          legacy_name?: string | null
          legacy_phone?: string | null
          legacy_tags?: string | null
          line_total?: number | null
          notes?: string | null
          parsha_chodesh?: string | null
          quantity?: number | null
          tax_rate?: number | null
          total_amount?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number | null
          balance_due: number | null
          created_at: string
          due_date: string | null
          id: string
          invoice_date: string
          invoice_number: string
          legacy_campaign: string | null
          legacy_cell: string | null
          legacy_email: string | null
          legacy_first_name: string | null
          legacy_invoice_number: string | null
          legacy_last_name: string | null
          legacy_name: string | null
          legacy_phone: string | null
          legacy_tags: string | null
          metadata: Json | null
          notes: string | null
          paid: boolean | null
          person_id: string
          shul_id: string
          status: Database["public"]["Enums"]["invoice_status"] | null
          subtotal: number | null
          tax_amount: number | null
          total_amount: number | null
          updated_at: string
        }
        Insert: {
          amount_paid?: number | null
          balance_due?: number | null
          created_at?: string
          due_date?: string | null
          id?: string
          invoice_date?: string
          invoice_number: string
          legacy_campaign?: string | null
          legacy_cell?: string | null
          legacy_email?: string | null
          legacy_first_name?: string | null
          legacy_invoice_number?: string | null
          legacy_last_name?: string | null
          legacy_name?: string | null
          legacy_phone?: string | null
          legacy_tags?: string | null
          metadata?: Json | null
          notes?: string | null
          paid?: boolean | null
          person_id: string
          shul_id: string
          status?: Database["public"]["Enums"]["invoice_status"] | null
          subtotal?: number | null
          tax_amount?: number | null
          total_amount?: number | null
          updated_at?: string
        }
        Update: {
          amount_paid?: number | null
          balance_due?: number | null
          created_at?: string
          due_date?: string | null
          id?: string
          invoice_date?: string
          invoice_number?: string
          legacy_campaign?: string | null
          legacy_cell?: string | null
          legacy_email?: string | null
          legacy_first_name?: string | null
          legacy_invoice_number?: string | null
          legacy_last_name?: string | null
          legacy_name?: string | null
          legacy_phone?: string | null
          legacy_tags?: string | null
          metadata?: Json | null
          notes?: string | null
          paid?: boolean | null
          person_id?: string
          shul_id?: string
          status?: Database["public"]["Enums"]["invoice_status"] | null
          subtotal?: number | null
          tax_amount?: number | null
          total_amount?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          campaign_id: string | null
          created_at: string
          default_campaign_id: string | null
          description: string | null
          hebrew_description: string | null
          id: string
          is_active: boolean | null
          is_kibbud: boolean | null
          is_taxable: boolean | null
          item_type: string | null
          legacy_name: string | null
          metadata: Json | null
          name: string
          price: number | null
          shul_id: string
          updated_at: string
        }
        Insert: {
          campaign_id?: string | null
          created_at?: string
          default_campaign_id?: string | null
          description?: string | null
          hebrew_description?: string | null
          id?: string
          is_active?: boolean | null
          is_kibbud?: boolean | null
          is_taxable?: boolean | null
          item_type?: string | null
          legacy_name?: string | null
          metadata?: Json | null
          name: string
          price?: number | null
          shul_id: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          default_campaign_id?: string | null
          description?: string | null
          hebrew_description?: string | null
          id?: string
          is_active?: boolean | null
          is_kibbud?: boolean | null
          is_taxable?: boolean | null
          item_type?: string | null
          legacy_name?: string | null
          metadata?: Json | null
          name?: string
          price?: number | null
          shul_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_default_campaign_id_fkey"
            columns: ["default_campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      kibbud_types: {
        Row: {
          created_at: string | null
          default_campaign_id: string | null
          default_price: number | null
          id: string
          item_id: string | null
          kibbud_tag: string | null
          name: string
          shul_id: string
        }
        Insert: {
          created_at?: string | null
          default_campaign_id?: string | null
          default_price?: number | null
          id?: string
          item_id?: string | null
          kibbud_tag?: string | null
          name: string
          shul_id: string
        }
        Update: {
          created_at?: string | null
          default_campaign_id?: string | null
          default_price?: number | null
          id?: string
          item_id?: string | null
          kibbud_tag?: string | null
          name?: string
          shul_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kibbud_types_default_campaign_id_fkey"
            columns: ["default_campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kibbud_types_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kibbud_types_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      kibbudim: {
        Row: {
          bought_by_id: string | null
          campaign_id: string | null
          created_at: string | null
          event_date: string | null
          id: string
          invoice_id: string | null
          invoice_line_item_id: string | null
          kibbud_tag: string | null
          kibbud_type_id: string | null
          legacy_bought_by: string | null
          legacy_kibbud: string | null
          legacy_member: string | null
          member_id: string | null
          mi_sheberach: string | null
          parsha_chodesh: string | null
          price: number | null
          reason: string | null
          shul_id: string
          year: number | null
        }
        Insert: {
          bought_by_id?: string | null
          campaign_id?: string | null
          created_at?: string | null
          event_date?: string | null
          id?: string
          invoice_id?: string | null
          invoice_line_item_id?: string | null
          kibbud_tag?: string | null
          kibbud_type_id?: string | null
          legacy_bought_by?: string | null
          legacy_kibbud?: string | null
          legacy_member?: string | null
          member_id?: string | null
          mi_sheberach?: string | null
          parsha_chodesh?: string | null
          price?: number | null
          reason?: string | null
          shul_id: string
          year?: number | null
        }
        Update: {
          bought_by_id?: string | null
          campaign_id?: string | null
          created_at?: string | null
          event_date?: string | null
          id?: string
          invoice_id?: string | null
          invoice_line_item_id?: string | null
          kibbud_tag?: string | null
          kibbud_type_id?: string | null
          legacy_bought_by?: string | null
          legacy_kibbud?: string | null
          legacy_member?: string | null
          member_id?: string | null
          mi_sheberach?: string | null
          parsha_chodesh?: string | null
          price?: number | null
          reason?: string | null
          shul_id?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "kibbudim_bought_by_id_fkey"
            columns: ["bought_by_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kibbudim_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kibbudim_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kibbudim_invoice_line_item_id_fkey"
            columns: ["invoice_line_item_id"]
            isOneToOne: false
            referencedRelation: "invoice_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kibbudim_kibbud_type_id_fkey"
            columns: ["kibbud_type_id"]
            isOneToOne: false
            referencedRelation: "kibbud_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kibbudim_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kibbudim_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      minyan_schedules: {
        Row: {
          created_at: string | null
          day_type: string
          id: string
          is_active: boolean | null
          is_zman: boolean | null
          notes: string | null
          service_type: string
          shul_id: string
          sort_order: number | null
          time: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          day_type: string
          id?: string
          is_active?: boolean | null
          is_zman?: boolean | null
          notes?: string | null
          service_type: string
          shul_id: string
          sort_order?: number | null
          time: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          day_type?: string
          id?: string
          is_active?: boolean | null
          is_zman?: boolean | null
          notes?: string | null
          service_type?: string
          shul_id?: string
          sort_order?: number | null
          time?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "minyan_schedules_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_applications: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          payment_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          payment_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          payment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_applications_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_applications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          brand: string | null
          cardholder_name: string | null
          created_at: string
          exp_month: number | null
          exp_year: number | null
          id: string
          is_default: boolean | null
          last4: string | null
          person_id: string
          processor_account_id: string
          sola_customer_id: string | null
          sola_payment_method_id: string | null
          updated_at: string
        }
        Insert: {
          brand?: string | null
          cardholder_name?: string | null
          created_at?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          is_default?: boolean | null
          last4?: string | null
          person_id: string
          processor_account_id: string
          sola_customer_id?: string | null
          sola_payment_method_id?: string | null
          updated_at?: string
        }
        Update: {
          brand?: string | null
          cardholder_name?: string | null
          created_at?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          is_default?: boolean | null
          last4?: string | null
          person_id?: string
          processor_account_id?: string
          sola_customer_id?: string | null
          sola_payment_method_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_methods_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_methods_processor_account_id_fkey"
            columns: ["processor_account_id"]
            isOneToOne: false
            referencedRelation: "processor_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_processors: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          processor_type: Database["public"]["Enums"]["processor_type"]
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          processor_type: Database["public"]["Enums"]["processor_type"]
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          processor_type?: Database["public"]["Enums"]["processor_type"]
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          campaign_id: string | null
          convenience_fee: number | null
          created_at: string
          id: string
          legacy_campaigns: string | null
          legacy_email: string | null
          legacy_for_invoice: string | null
          legacy_mobile: string | null
          legacy_name: string | null
          legacy_payment_id: string | null
          legacy_phone: string | null
          legacy_processor_account: string | null
          legacy_subscription: string | null
          legacy_tags: string | null
          metadata: Json | null
          notes: string | null
          payment_date: string
          payment_identifier: string | null
          payment_method: string | null
          person_id: string
          person_notes: string | null
          processor_account_id: string | null
          processor_transaction_id: string | null
          reference_number: string | null
          sent_to_quickbooks: boolean | null
          shul_id: string
          status: Database["public"]["Enums"]["payment_status"] | null
          type: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          campaign_id?: string | null
          convenience_fee?: number | null
          created_at?: string
          id?: string
          legacy_campaigns?: string | null
          legacy_email?: string | null
          legacy_for_invoice?: string | null
          legacy_mobile?: string | null
          legacy_name?: string | null
          legacy_payment_id?: string | null
          legacy_phone?: string | null
          legacy_processor_account?: string | null
          legacy_subscription?: string | null
          legacy_tags?: string | null
          metadata?: Json | null
          notes?: string | null
          payment_date?: string
          payment_identifier?: string | null
          payment_method?: string | null
          person_id: string
          person_notes?: string | null
          processor_account_id?: string | null
          processor_transaction_id?: string | null
          reference_number?: string | null
          sent_to_quickbooks?: boolean | null
          shul_id: string
          status?: Database["public"]["Enums"]["payment_status"] | null
          type?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          campaign_id?: string | null
          convenience_fee?: number | null
          created_at?: string
          id?: string
          legacy_campaigns?: string | null
          legacy_email?: string | null
          legacy_for_invoice?: string | null
          legacy_mobile?: string | null
          legacy_name?: string | null
          legacy_payment_id?: string | null
          legacy_phone?: string | null
          legacy_processor_account?: string | null
          legacy_subscription?: string | null
          legacy_tags?: string | null
          metadata?: Json | null
          notes?: string | null
          payment_date?: string
          payment_identifier?: string | null
          payment_method?: string | null
          person_id?: string
          person_notes?: string | null
          processor_account_id?: string | null
          processor_transaction_id?: string | null
          reference_number?: string | null
          sent_to_quickbooks?: boolean | null
          shul_id?: string
          status?: Database["public"]["Enums"]["payment_status"] | null
          type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_processor_account_id_fkey"
            columns: ["processor_account_id"]
            isOneToOne: false
            referencedRelation: "processor_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      people: {
        Row: {
          address: string | null
          address_line_2: string | null
          anniversary_date: string | null
          balance: number | null
          cell: string | null
          city: string | null
          company: string | null
          country: string | null
          created_at: string
          date_of_birth: string | null
          email: string | null
          first_name: string
          gender: string | null
          hebrew_birthday: string | null
          hebrew_last_name: string | null
          hebrew_name: string | null
          id: string
          kohen_levi_yisroel: string | null
          last_donation: number | null
          last_donation_date: string | null
          last_login: string | null
          last_name: string
          legacy_id: string | null
          legacy_name: string | null
          metadata: Json | null
          mobile: string | null
          notes: string | null
          parent_family_id: string | null
          phone: string | null
          shul_id: string
          sms_enabled: boolean | null
          spouse_first_name: string | null
          spouse_id: string | null
          spouse_last_name: string | null
          spouse_title: string | null
          state: string | null
          street_address: string | null
          subscriptions_raw: string | null
          tags_raw: string | null
          title: string | null
          updated_at: string
          yahrzeit_date: string | null
          yahrzeit_hebrew: string | null
          zip: string | null
        }
        Insert: {
          address?: string | null
          address_line_2?: string | null
          anniversary_date?: string | null
          balance?: number | null
          cell?: string | null
          city?: string | null
          company?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          first_name: string
          gender?: string | null
          hebrew_birthday?: string | null
          hebrew_last_name?: string | null
          hebrew_name?: string | null
          id?: string
          kohen_levi_yisroel?: string | null
          last_donation?: number | null
          last_donation_date?: string | null
          last_login?: string | null
          last_name: string
          legacy_id?: string | null
          legacy_name?: string | null
          metadata?: Json | null
          mobile?: string | null
          notes?: string | null
          parent_family_id?: string | null
          phone?: string | null
          shul_id: string
          sms_enabled?: boolean | null
          spouse_first_name?: string | null
          spouse_id?: string | null
          spouse_last_name?: string | null
          spouse_title?: string | null
          state?: string | null
          street_address?: string | null
          subscriptions_raw?: string | null
          tags_raw?: string | null
          title?: string | null
          updated_at?: string
          yahrzeit_date?: string | null
          yahrzeit_hebrew?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          address_line_2?: string | null
          anniversary_date?: string | null
          balance?: number | null
          cell?: string | null
          city?: string | null
          company?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          first_name?: string
          gender?: string | null
          hebrew_birthday?: string | null
          hebrew_last_name?: string | null
          hebrew_name?: string | null
          id?: string
          kohen_levi_yisroel?: string | null
          last_donation?: number | null
          last_donation_date?: string | null
          last_login?: string | null
          last_name?: string
          legacy_id?: string | null
          legacy_name?: string | null
          metadata?: Json | null
          mobile?: string | null
          notes?: string | null
          parent_family_id?: string | null
          phone?: string | null
          shul_id?: string
          sms_enabled?: boolean | null
          spouse_first_name?: string | null
          spouse_id?: string | null
          spouse_last_name?: string | null
          spouse_title?: string | null
          state?: string | null
          street_address?: string | null
          subscriptions_raw?: string | null
          tags_raw?: string | null
          title?: string | null
          updated_at?: string
          yahrzeit_date?: string | null
          yahrzeit_hebrew?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "people_parent_family_id_fkey"
            columns: ["parent_family_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "people_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "people_spouse_id_fkey"
            columns: ["spouse_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      processor_accounts: {
        Row: {
          account_name: string
          api_key_encrypted: string | null
          created_at: string
          encrypted_credentials: string | null
          id: string
          is_active: boolean | null
          key_id: string | null
          nonce: string | null
          processor_id: string
          settings: Json | null
          shul_id: string
          updated_at: string
        }
        Insert: {
          account_name: string
          api_key_encrypted?: string | null
          created_at?: string
          encrypted_credentials?: string | null
          id?: string
          is_active?: boolean | null
          key_id?: string | null
          nonce?: string | null
          processor_id: string
          settings?: Json | null
          shul_id: string
          updated_at?: string
        }
        Update: {
          account_name?: string
          api_key_encrypted?: string | null
          created_at?: string
          encrypted_credentials?: string | null
          id?: string
          is_active?: boolean | null
          key_id?: string | null
          nonce?: string | null
          processor_id?: string
          settings?: Json | null
          shul_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "processor_accounts_processor_id_fkey"
            columns: ["processor_id"]
            isOneToOne: false
            referencedRelation: "payment_processors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processor_accounts_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      seat_assignments: {
        Row: {
          created_at: string
          id: string
          language: string | null
          notes: string | null
          person_id: string | null
          seat_label: string
          seating_chart_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          language?: string | null
          notes?: string | null
          person_id?: string | null
          seat_label: string
          seating_chart_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string | null
          notes?: string | null
          person_id?: string | null
          seat_label?: string
          seating_chart_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seat_assignments_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seat_assignments_seating_chart_id_fkey"
            columns: ["seating_chart_id"]
            isOneToOne: false
            referencedRelation: "seating_charts"
            referencedColumns: ["id"]
          },
        ]
      }
      seating_charts: {
        Row: {
          columns: number
          created_at: string
          id: string
          metadata: Json | null
          name: string
          rows: number
          shul_id: string
          updated_at: string
        }
        Insert: {
          columns?: number
          created_at?: string
          id?: string
          metadata?: Json | null
          name: string
          rows?: number
          shul_id: string
          updated_at?: string
        }
        Update: {
          columns?: number
          created_at?: string
          id?: string
          metadata?: Json | null
          name?: string
          rows?: number
          shul_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seating_charts_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          created_at: string
          id: string
          setting_key: string
          setting_value: Json
          shul_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          setting_key: string
          setting_value: Json
          shul_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          setting_key?: string
          setting_value?: Json
          shul_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "settings_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      shuls: {
        Row: {
          address: string | null
          city: string | null
          country: string | null
          created_at: string
          custom_domain: string | null
          email: string | null
          id: string
          logo_url: string | null
          name: string
          phone: string | null
          settings: Json | null
          slug: string
          state: string | null
          timezone: string | null
          updated_at: string
          website: string | null
          zip: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          custom_domain?: string | null
          email?: string | null
          id?: string
          logo_url?: string | null
          name: string
          phone?: string | null
          settings?: Json | null
          slug: string
          state?: string | null
          timezone?: string | null
          updated_at?: string
          website?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          custom_domain?: string | null
          email?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string | null
          settings?: Json | null
          slug?: string
          state?: string | null
          timezone?: string | null
          updated_at?: string
          website?: string | null
          zip?: string | null
        }
        Relationships: []
      }
      sola_customers: {
        Row: {
          created_at: string
          customer_number: string | null
          email: string | null
          id: string
          name: string | null
          person_id: string
          shul_id: string
          sola_customer_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_number?: string | null
          email?: string | null
          id?: string
          name?: string | null
          person_id: string
          shul_id: string
          sola_customer_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_number?: string | null
          email?: string | null
          id?: string
          name?: string | null
          person_id?: string
          shul_id?: string
          sola_customer_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sola_customers_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sola_customers_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      sola_payment_methods: {
        Row: {
          bank_name: string | null
          brand: string | null
          created_at: string
          exp_month: string | null
          exp_year: string | null
          id: string
          is_default: boolean | null
          label: string | null
          last4: string | null
          person_id: string
          shul_id: string
          sola_customer_id: string
          sola_payment_method_id: string
          status: Database["public"]["Enums"]["payment_method_status"] | null
          type: Database["public"]["Enums"]["payment_method_type"]
          updated_at: string
        }
        Insert: {
          bank_name?: string | null
          brand?: string | null
          created_at?: string
          exp_month?: string | null
          exp_year?: string | null
          id?: string
          is_default?: boolean | null
          label?: string | null
          last4?: string | null
          person_id: string
          shul_id: string
          sola_customer_id: string
          sola_payment_method_id: string
          status?: Database["public"]["Enums"]["payment_method_status"] | null
          type: Database["public"]["Enums"]["payment_method_type"]
          updated_at?: string
        }
        Update: {
          bank_name?: string | null
          brand?: string | null
          created_at?: string
          exp_month?: string | null
          exp_year?: string | null
          id?: string
          is_default?: boolean | null
          label?: string | null
          last4?: string | null
          person_id?: string
          shul_id?: string
          sola_customer_id?: string
          sola_payment_method_id?: string
          status?: Database["public"]["Enums"]["payment_method_status"] | null
          type?: Database["public"]["Enums"]["payment_method_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sola_payment_methods_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sola_payment_methods_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      sola_schedules: {
        Row: {
          amount: number
          created_at: string
          currency: string | null
          description: string | null
          id: string
          interval_count: number | null
          interval_type: string
          next_run_date: string | null
          person_id: string
          shul_id: string
          sola_payment_method_id: string
          sola_schedule_id: string
          status: Database["public"]["Enums"]["schedule_status"] | null
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          currency?: string | null
          description?: string | null
          id?: string
          interval_count?: number | null
          interval_type: string
          next_run_date?: string | null
          person_id: string
          shul_id: string
          sola_payment_method_id: string
          sola_schedule_id: string
          status?: Database["public"]["Enums"]["schedule_status"] | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string | null
          description?: string | null
          id?: string
          interval_count?: number | null
          interval_type?: string
          next_run_date?: string | null
          person_id?: string
          shul_id?: string
          sola_payment_method_id?: string
          sola_schedule_id?: string
          status?: Database["public"]["Enums"]["schedule_status"] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sola_schedules_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sola_schedules_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_intents: {
        Row: {
          amount: number
          campaign_id: string | null
          created_at: string
          currency: string | null
          failure_code: string | null
          failure_message: string | null
          id: string
          is_recurring: boolean | null
          kind: Database["public"]["Enums"]["payment_intent_kind"]
          membership_plan_id: string | null
          metadata: Json | null
          person_id: string
          provider: string | null
          provider_ref: string | null
          schedule_id: string | null
          shul_id: string
          status: Database["public"]["Enums"]["payment_intent_status"] | null
          updated_at: string
        }
        Insert: {
          amount: number
          campaign_id?: string | null
          created_at?: string
          currency?: string | null
          failure_code?: string | null
          failure_message?: string | null
          id?: string
          is_recurring?: boolean | null
          kind: Database["public"]["Enums"]["payment_intent_kind"]
          membership_plan_id?: string | null
          metadata?: Json | null
          person_id: string
          provider?: string | null
          provider_ref?: string | null
          schedule_id?: string | null
          shul_id: string
          status?: Database["public"]["Enums"]["payment_intent_status"] | null
          updated_at?: string
        }
        Update: {
          amount?: number
          campaign_id?: string | null
          created_at?: string
          currency?: string | null
          failure_code?: string | null
          failure_message?: string | null
          id?: string
          is_recurring?: boolean | null
          kind?: Database["public"]["Enums"]["payment_intent_kind"]
          membership_plan_id?: string | null
          metadata?: Json | null
          person_id?: string
          provider?: string | null
          provider_ref?: string | null
          schedule_id?: string | null
          shul_id?: string
          status?: Database["public"]["Enums"]["payment_intent_status"] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_intents_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_intents_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_intents_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "sola_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_intents_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          intent_id: string | null
          payload_json: Json | null
          shul_id: string
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          intent_id?: string | null
          payload_json?: Json | null
          shul_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          intent_id?: string | null
          payload_json?: Json | null
          shul_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_intent_id_fkey"
            columns: ["intent_id"]
            isOneToOne: false
            referencedRelation: "payment_intents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_events_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_templates: {
        Row: {
          active: boolean | null
          auto_renew: boolean | null
          created_at: string | null
          description: string | null
          group: string | null
          hidden: boolean | null
          id: string
          is_default: boolean | null
          legacy_name: string | null
          name: string
          price: number | null
          recurring_period: string | null
          shul_id: string
          sort_order: number | null
          updated_at: string | null
        }
        Insert: {
          active?: boolean | null
          auto_renew?: boolean | null
          created_at?: string | null
          description?: string | null
          group?: string | null
          hidden?: boolean | null
          id?: string
          is_default?: boolean | null
          legacy_name?: string | null
          name: string
          price?: number | null
          recurring_period?: string | null
          shul_id: string
          sort_order?: number | null
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          auto_renew?: boolean | null
          created_at?: string | null
          description?: string | null
          group?: string | null
          hidden?: boolean | null
          id?: string
          is_default?: boolean | null
          legacy_name?: string | null
          name?: string
          price?: number | null
          recurring_period?: string | null
          shul_id?: string
          sort_order?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_templates_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          amount: number
          billing_type: string | null
          campaign_id: string
          convenience_fee: number | null
          created_at: string
          created_updated_on: string | null
          end_date: string | null
          frequency: string
          id: string
          installments_paid: number | null
          legacy_campaign: string | null
          legacy_email: string | null
          legacy_first_name: string | null
          legacy_last_name: string | null
          legacy_mobile: string | null
          legacy_name: string | null
          legacy_person_id: string | null
          legacy_phone: string | null
          legacy_processor_account: string | null
          legacy_subscription_id: string | null
          legacy_tags: string | null
          metadata: Json | null
          next_billing_date: string | null
          number_of_installments: number | null
          payment_method_id: string | null
          person_id: string
          processor_account_id: string | null
          processor_subscription_id: string | null
          shul_id: string
          start_date: string
          status: Database["public"]["Enums"]["subscription_status"] | null
          subscription_name: string
          subscription_template_id: string | null
          total_amount: number | null
          type: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          billing_type?: string | null
          campaign_id: string
          convenience_fee?: number | null
          created_at?: string
          created_updated_on?: string | null
          end_date?: string | null
          frequency: string
          id?: string
          installments_paid?: number | null
          legacy_campaign?: string | null
          legacy_email?: string | null
          legacy_first_name?: string | null
          legacy_last_name?: string | null
          legacy_mobile?: string | null
          legacy_name?: string | null
          legacy_person_id?: string | null
          legacy_phone?: string | null
          legacy_processor_account?: string | null
          legacy_subscription_id?: string | null
          legacy_tags?: string | null
          metadata?: Json | null
          next_billing_date?: string | null
          number_of_installments?: number | null
          payment_method_id?: string | null
          person_id: string
          processor_account_id?: string | null
          processor_subscription_id?: string | null
          shul_id: string
          start_date: string
          status?: Database["public"]["Enums"]["subscription_status"] | null
          subscription_name: string
          subscription_template_id?: string | null
          total_amount?: number | null
          type?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          billing_type?: string | null
          campaign_id?: string
          convenience_fee?: number | null
          created_at?: string
          created_updated_on?: string | null
          end_date?: string | null
          frequency?: string
          id?: string
          installments_paid?: number | null
          legacy_campaign?: string | null
          legacy_email?: string | null
          legacy_first_name?: string | null
          legacy_last_name?: string | null
          legacy_mobile?: string | null
          legacy_name?: string | null
          legacy_person_id?: string | null
          legacy_phone?: string | null
          legacy_processor_account?: string | null
          legacy_subscription_id?: string | null
          legacy_tags?: string | null
          metadata?: Json | null
          next_billing_date?: string | null
          number_of_installments?: number | null
          payment_method_id?: string | null
          person_id?: string
          processor_account_id?: string | null
          processor_subscription_id?: string | null
          shul_id?: string
          start_date?: string
          status?: Database["public"]["Enums"]["subscription_status"] | null
          subscription_name?: string
          subscription_template_id?: string | null
          total_amount?: number | null
          type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_processor_account_id_fkey"
            columns: ["processor_account_id"]
            isOneToOne: false
            referencedRelation: "processor_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_subscription_template_id_fkey"
            columns: ["subscription_template_id"]
            isOneToOne: false
            referencedRelation: "subscription_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      tag_assignments: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          tag_id: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          tag_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tag_assignments_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          category: string | null
          color: string | null
          created_at: string
          id: string
          name: string
          shul_id: string
        }
        Insert: {
          category?: string | null
          color?: string | null
          created_at?: string
          id?: string
          name: string
          shul_id: string
        }
        Update: {
          category?: string | null
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          shul_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          shul_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          shul_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          shul_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_active: boolean | null
          last_login_at: string | null
          person_id: string | null
          shul_id: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          is_active?: boolean | null
          last_login_at?: string | null
          person_id?: string | null
          shul_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          is_active?: boolean | null
          last_login_at?: string | null
          person_id?: string | null
          shul_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_shul_id_fkey"
            columns: ["shul_id"]
            isOneToOne: false
            referencedRelation: "shuls"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      decrypt_processor_credentials: {
        Args: { p_processor_account_id: string }
        Returns: Json
      }
      encrypt_processor_credentials: {
        Args: { p_credentials: Json; p_processor_account_id: string }
        Returns: boolean
      }
      get_user_shul_id: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_role_in_shul: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _shul_id: string
          _user_id: string
        }
        Returns: boolean
      }
      user_in_shul: {
        Args: { _shul_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role:
      | "platform_admin"
      | "super_admin"
      | "shul_admin"
      | "gabbai"
      | "accountant"
      | "webmaster"
      | "member"
      campaign_scope: "shul" | "global"
      invoice_status:
      | "draft"
      | "sent"
      | "paid"
      | "partial"
      | "overdue"
      | "cancelled"
      payment_status:
      | "pending"
      | "processing"
      | "completed"
      | "failed"
      | "refunded"
      processor_type: "stripe" | "charity" | "paypal" | "other" | "cardknox"
      subscription_status: "active" | "paused" | "cancelled" | "expired"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
  | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
    DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
  : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
    DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
  ? R
  : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
    DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] &
    DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
  ? R
  : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
  | keyof DefaultSchema["Tables"]
  | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
  : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Insert: infer I
  }
  ? I
  : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Insert: infer I
  }
  ? I
  : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
  | keyof DefaultSchema["Tables"]
  | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
  : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Update: infer U
  }
  ? U
  : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Update: infer U
  }
  ? U
  : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
  | keyof DefaultSchema["Enums"]
  | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
  : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
  | keyof DefaultSchema["CompositeTypes"]
  | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
  : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "platform_admin",
        "super_admin",
        "shul_admin",
        "gabbai",
        "accountant",
        "webmaster",
        "member",
      ],
      campaign_scope: ["shul", "global"],
      invoice_status: [
        "draft",
        "sent",
        "paid",
        "partial",
        "overdue",
        "cancelled",
      ],
      payment_status: [
        "pending",
        "processing",
        "completed",
        "failed",
        "refunded",
      ],
      processor_type: ["stripe", "charity", "paypal", "other", "cardknox"],
      subscription_status: ["active", "paused", "cancelled", "expired"],
    },
  },
} as const
