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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_broadcasts: {
        Row: {
          body: string | null
          created_at: string
          created_by: string
          id: string
          link: string | null
          recipients_count: number
          severity: string
          target_type: string
          target_value: string | null
          title: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          created_by: string
          id?: string
          link?: string | null
          recipients_count?: number
          severity?: string
          target_type: string
          target_value?: string | null
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string
          id?: string
          link?: string | null
          recipients_count?: number
          severity?: string
          target_type?: string
          target_value?: string | null
          title?: string
        }
        Relationships: []
      }
      agent_sessions: {
        Row: {
          brief: Json
          campaign_id: string | null
          created_at: string
          id: string
          messages: Json
          proposal: Json | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          brief?: Json
          campaign_id?: string | null
          created_at?: string
          id?: string
          messages?: Json
          proposal?: Json | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          brief?: Json
          campaign_id?: string | null
          created_at?: string
          id?: string
          messages?: Json
          proposal?: Json | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          created_at: string
          email_id: string | null
          id: string
          metadata: Json | null
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email_id?: string | null
          id?: string
          metadata?: Json | null
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          email_id?: string | null
          id?: string
          metadata?: Json | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_events_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_name: string
          body: string
          cover_image_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          published: boolean
          published_at: string | null
          slug: string
          title: string
          updated_at: string
        }
        Insert: {
          author_name?: string
          body?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published?: boolean
          published_at?: string | null
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          author_name?: string
          body?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published?: boolean
          published_at?: string | null
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      bug_reports: {
        Row: {
          created_at: string
          email: string | null
          id: string
          image_url: string | null
          message: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          image_url?: string | null
          message: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          image_url?: string | null
          message?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      campaign_reports: {
        Row: {
          campaign_id: string
          created_at: string
          generated_at: string
          id: string
          stats: Json
          storage_path: string
          updated_at: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          generated_at?: string
          id?: string
          stats?: Json
          storage_path: string
          updated_at?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          generated_at?: string
          id?: string
          stats?: Json
          storage_path?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      campaigns: {
        Row: {
          agent_brief: Json | null
          agent_managed: boolean
          auto_mode: boolean
          auto_verify_on_import: boolean
          block_risky_sends: boolean
          created_at: string
          daily_send_limit: number | null
          default_enable_enrichment: boolean
          id: string
          inbox_ids: string[] | null
          name: string
          pending_verification_started_at: string | null
          pending_verification_task_id: string | null
          require_verification: boolean
          schedule_days: number[] | null
          schedule_end_hour: number | null
          schedule_start_hour: number | null
          schedule_timezone: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_brief?: Json | null
          agent_managed?: boolean
          auto_mode?: boolean
          auto_verify_on_import?: boolean
          block_risky_sends?: boolean
          created_at?: string
          daily_send_limit?: number | null
          default_enable_enrichment?: boolean
          id?: string
          inbox_ids?: string[] | null
          name: string
          pending_verification_started_at?: string | null
          pending_verification_task_id?: string | null
          require_verification?: boolean
          schedule_days?: number[] | null
          schedule_end_hour?: number | null
          schedule_start_hour?: number | null
          schedule_timezone?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_brief?: Json | null
          agent_managed?: boolean
          auto_mode?: boolean
          auto_verify_on_import?: boolean
          block_risky_sends?: boolean
          created_at?: string
          daily_send_limit?: number | null
          default_enable_enrichment?: boolean
          id?: string
          inbox_ids?: string[] | null
          name?: string
          pending_verification_started_at?: string | null
          pending_verification_task_id?: string | null
          require_verification?: boolean
          schedule_days?: number[] | null
          schedule_end_hour?: number | null
          schedule_start_hour?: number | null
          schedule_timezone?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      contact_submissions: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          message: string
          name: string
        }
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          balance_after: number
          created_at: string
          delta: number
          id: string
          reason: string
          ref: string | null
          user_id: string
        }
        Insert: {
          balance_after: number
          created_at?: string
          delta: number
          id?: string
          reason: string
          ref?: string | null
          user_id: string
        }
        Update: {
          balance_after?: number
          created_at?: string
          delta?: number
          id?: string
          reason?: string
          ref?: string | null
          user_id?: string
        }
        Relationships: []
      }
      email_events: {
        Row: {
          created_at: string
          email_id: string
          event_type: string
          id: string
          ip: string | null
          metadata: Json | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          email_id: string
          event_type: string
          id?: string
          ip?: string | null
          metadata?: Json | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          email_id?: string
          event_type?: string
          id?: string
          ip?: string | null
          metadata?: Json | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      emails: {
        Row: {
          attempts: number
          body: string | null
          bounced_at: string | null
          campaign_id: string | null
          click_count: number
          clicked_at: string | null
          created_at: string
          error_message: string | null
          id: string
          inbox_id: string | null
          lead_id: string | null
          message_id: string | null
          needs_generation: boolean
          open_count: number
          opened_at: string | null
          replied_at: string | null
          scheduled_at: string | null
          sent_at: string | null
          sequence_id: string | null
          status: string
          step_order: number
          subject: string | null
          thread_id: string | null
          tracking_token: string | null
          user_id: string
        }
        Insert: {
          attempts?: number
          body?: string | null
          bounced_at?: string | null
          campaign_id?: string | null
          click_count?: number
          clicked_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          inbox_id?: string | null
          lead_id?: string | null
          message_id?: string | null
          needs_generation?: boolean
          open_count?: number
          opened_at?: string | null
          replied_at?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          sequence_id?: string | null
          status?: string
          step_order?: number
          subject?: string | null
          thread_id?: string | null
          tracking_token?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          body?: string | null
          bounced_at?: string | null
          campaign_id?: string | null
          click_count?: number
          clicked_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          inbox_id?: string | null
          lead_id?: string | null
          message_id?: string | null
          needs_generation?: boolean
          open_count?: number
          opened_at?: string | null
          replied_at?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          sequence_id?: string | null
          status?: string
          step_order?: number
          subject?: string | null
          thread_id?: string | null
          tracking_token?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emails_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_inbox_id_fkey"
            columns: ["inbox_id"]
            isOneToOne: false
            referencedRelation: "inboxes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "sequences"
            referencedColumns: ["id"]
          },
        ]
      }
      inbound_replies: {
        Row: {
          campaign_id: string | null
          classification: string | null
          classification_reason: string | null
          classified_at: string | null
          created_at: string
          email_id: string | null
          from_email: string
          from_name: string | null
          id: string
          in_reply_to: string | null
          inbox_id: string | null
          lead_id: string | null
          message_id: string | null
          raw_body: string | null
          received_at: string
          snippet: string | null
          subject: string | null
          thread_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          campaign_id?: string | null
          classification?: string | null
          classification_reason?: string | null
          classified_at?: string | null
          created_at?: string
          email_id?: string | null
          from_email: string
          from_name?: string | null
          id?: string
          in_reply_to?: string | null
          inbox_id?: string | null
          lead_id?: string | null
          message_id?: string | null
          raw_body?: string | null
          received_at?: string
          snippet?: string | null
          subject?: string | null
          thread_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          campaign_id?: string | null
          classification?: string | null
          classification_reason?: string | null
          classified_at?: string | null
          created_at?: string
          email_id?: string | null
          from_email?: string
          from_name?: string | null
          id?: string
          in_reply_to?: string | null
          inbox_id?: string | null
          lead_id?: string | null
          message_id?: string | null
          raw_body?: string | null
          received_at?: string
          snippet?: string | null
          subject?: string | null
          thread_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      inboxes: {
        Row: {
          connected_at: string
          created_at: string
          daily_limit: number
          daily_limit_override: boolean
          display_name: string | null
          email: string
          health_breakdown: Json | null
          health_score: number
          id: string
          imap_host: string | null
          imap_password_encrypted: string | null
          imap_port: number | null
          imap_secure: boolean | null
          imap_user: string | null
          last_error: string | null
          last_history_id: string | null
          last_reset_date: string
          last_sync_at: string | null
          oauth_access_token_encrypted: string | null
          oauth_expires_at: string | null
          oauth_refresh_token_encrypted: string | null
          provider: string
          sent_today: number
          smtp_host: string | null
          smtp_password_encrypted: string | null
          smtp_port: number | null
          smtp_secure: boolean | null
          smtp_user: string | null
          status: string
          updated_at: string
          user_id: string
          warmup_current_volume: number
          warmup_daily_target: number
          warmup_enabled: boolean
          warmup_external_id: string | null
          warmup_last_sync_at: string | null
          warmup_provider: string | null
          warmup_reputation_score: number | null
          warmup_started_at: string | null
          warmup_status: string
        }
        Insert: {
          connected_at?: string
          created_at?: string
          daily_limit?: number
          daily_limit_override?: boolean
          display_name?: string | null
          email: string
          health_breakdown?: Json | null
          health_score?: number
          id?: string
          imap_host?: string | null
          imap_password_encrypted?: string | null
          imap_port?: number | null
          imap_secure?: boolean | null
          imap_user?: string | null
          last_error?: string | null
          last_history_id?: string | null
          last_reset_date?: string
          last_sync_at?: string | null
          oauth_access_token_encrypted?: string | null
          oauth_expires_at?: string | null
          oauth_refresh_token_encrypted?: string | null
          provider?: string
          sent_today?: number
          smtp_host?: string | null
          smtp_password_encrypted?: string | null
          smtp_port?: number | null
          smtp_secure?: boolean | null
          smtp_user?: string | null
          status?: string
          updated_at?: string
          user_id: string
          warmup_current_volume?: number
          warmup_daily_target?: number
          warmup_enabled?: boolean
          warmup_external_id?: string | null
          warmup_last_sync_at?: string | null
          warmup_provider?: string | null
          warmup_reputation_score?: number | null
          warmup_started_at?: string | null
          warmup_status?: string
        }
        Update: {
          connected_at?: string
          created_at?: string
          daily_limit?: number
          daily_limit_override?: boolean
          display_name?: string | null
          email?: string
          health_breakdown?: Json | null
          health_score?: number
          id?: string
          imap_host?: string | null
          imap_password_encrypted?: string | null
          imap_port?: number | null
          imap_secure?: boolean | null
          imap_user?: string | null
          last_error?: string | null
          last_history_id?: string | null
          last_reset_date?: string
          last_sync_at?: string | null
          oauth_access_token_encrypted?: string | null
          oauth_expires_at?: string | null
          oauth_refresh_token_encrypted?: string | null
          provider?: string
          sent_today?: number
          smtp_host?: string | null
          smtp_password_encrypted?: string | null
          smtp_port?: number | null
          smtp_secure?: boolean | null
          smtp_user?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          warmup_current_volume?: number
          warmup_daily_target?: number
          warmup_enabled?: boolean
          warmup_external_id?: string | null
          warmup_last_sync_at?: string | null
          warmup_provider?: string | null
          warmup_reputation_score?: number | null
          warmup_started_at?: string | null
          warmup_status?: string
        }
        Relationships: []
      }
      lead_lists: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          ai_verdict: string | null
          approved: boolean
          bounce_count: number
          bounce_type: string | null
          campaign_id: string | null
          company: string | null
          created_at: string
          credit_charged: boolean
          custom_fields: Json | null
          email: string
          enable_web_enrichment: boolean
          enriched_at: string | null
          enrichment: Json | null
          excluded: boolean
          first_name: string | null
          id: string
          last_bounce_at: string | null
          last_bounce_reason: string | null
          last_name: string | null
          linkedin: string | null
          list_id: string | null
          quality_score: number | null
          reoon_status: string | null
          status: string
          temperature: string
          title: string | null
          updated_at: string
          user_id: string
          verdict_at: string | null
          verdict_reason: string | null
          verified_at: string | null
          website: string | null
        }
        Insert: {
          ai_verdict?: string | null
          approved?: boolean
          bounce_count?: number
          bounce_type?: string | null
          campaign_id?: string | null
          company?: string | null
          created_at?: string
          credit_charged?: boolean
          custom_fields?: Json | null
          email: string
          enable_web_enrichment?: boolean
          enriched_at?: string | null
          enrichment?: Json | null
          excluded?: boolean
          first_name?: string | null
          id?: string
          last_bounce_at?: string | null
          last_bounce_reason?: string | null
          last_name?: string | null
          linkedin?: string | null
          list_id?: string | null
          quality_score?: number | null
          reoon_status?: string | null
          status?: string
          temperature?: string
          title?: string | null
          updated_at?: string
          user_id: string
          verdict_at?: string | null
          verdict_reason?: string | null
          verified_at?: string | null
          website?: string | null
        }
        Update: {
          ai_verdict?: string | null
          approved?: boolean
          bounce_count?: number
          bounce_type?: string | null
          campaign_id?: string | null
          company?: string | null
          created_at?: string
          credit_charged?: boolean
          custom_fields?: Json | null
          email?: string
          enable_web_enrichment?: boolean
          enriched_at?: string | null
          enrichment?: Json | null
          excluded?: boolean
          first_name?: string | null
          id?: string
          last_bounce_at?: string | null
          last_bounce_reason?: string | null
          last_name?: string | null
          linkedin?: string | null
          list_id?: string | null
          quality_score?: number | null
          reoon_status?: string | null
          status?: string
          temperature?: string
          title?: string | null
          updated_at?: string
          user_id?: string
          verdict_at?: string | null
          verdict_reason?: string | null
          verified_at?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lead_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      mailbox_health_log: {
        Row: {
          bounce_rate: number
          bounced_count: number
          created_at: string
          date: string
          delivered_count: number
          effective_daily_limit: number
          health_score: number
          id: string
          inbox_id: string
          opened_count: number
          replied_count: number
          reply_rate: number
          sent_count: number
          spam_count: number
          spam_rate: number
          updated_at: string
          user_id: string
        }
        Insert: {
          bounce_rate?: number
          bounced_count?: number
          created_at?: string
          date: string
          delivered_count?: number
          effective_daily_limit?: number
          health_score?: number
          id?: string
          inbox_id: string
          opened_count?: number
          replied_count?: number
          reply_rate?: number
          sent_count?: number
          spam_count?: number
          spam_rate?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          bounce_rate?: number
          bounced_count?: number
          created_at?: string
          date?: string
          delivered_count?: number
          effective_daily_limit?: number
          health_score?: number
          id?: string
          inbox_id?: string
          opened_count?: number
          replied_count?: number
          reply_rate?: number
          sent_count?: number
          spam_count?: number
          spam_rate?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          severity: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          severity?: string
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          severity?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      phone_otps: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          phone: string
          user_id: string
          verified_at: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          phone: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      plans: {
        Row: {
          active_campaigns_limit: number | null
          ai_credits: number
          annual_price_cents: number
          description: string | null
          features: Json | null
          id: string
          is_public: boolean
          max_emails_per_month: number
          max_inboxes: number
          max_leads: number
          monthly_price_cents: number
          name: string
          paddle_price_monthly_id: string | null
          paddle_price_yearly_id: string | null
          sort_order: number | null
        }
        Insert: {
          active_campaigns_limit?: number | null
          ai_credits?: number
          annual_price_cents?: number
          description?: string | null
          features?: Json | null
          id: string
          is_public?: boolean
          max_emails_per_month?: number
          max_inboxes?: number
          max_leads?: number
          monthly_price_cents?: number
          name: string
          paddle_price_monthly_id?: string | null
          paddle_price_yearly_id?: string | null
          sort_order?: number | null
        }
        Update: {
          active_campaigns_limit?: number | null
          ai_credits?: number
          annual_price_cents?: number
          description?: string | null
          features?: Json | null
          id?: string
          is_public?: boolean
          max_emails_per_month?: number
          max_inboxes?: number
          max_leads?: number
          monthly_price_cents?: number
          name?: string
          paddle_price_monthly_id?: string | null
          paddle_price_yearly_id?: string | null
          sort_order?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          business_info: Json
          business_memory: Json
          company_description: string | null
          company_website: string | null
          created_at: string
          credits_balance: number
          email: string | null
          email_notifications: boolean
          icp: Json
          id: string
          onboarded: boolean
          onboarding_completed_at: string | null
          onboarding_step: number
          phone: string | null
          phone_country: string | null
          phone_verified_at: string | null
          sender_name: string | null
          signup_ip_hash: string | null
          timezone: string | null
          tone_preferences: Json
          updated_at: string
        }
        Insert: {
          business_info?: Json
          business_memory?: Json
          company_description?: string | null
          company_website?: string | null
          created_at?: string
          credits_balance?: number
          email?: string | null
          email_notifications?: boolean
          icp?: Json
          id: string
          onboarded?: boolean
          onboarding_completed_at?: string | null
          onboarding_step?: number
          phone?: string | null
          phone_country?: string | null
          phone_verified_at?: string | null
          sender_name?: string | null
          signup_ip_hash?: string | null
          timezone?: string | null
          tone_preferences?: Json
          updated_at?: string
        }
        Update: {
          business_info?: Json
          business_memory?: Json
          company_description?: string | null
          company_website?: string | null
          created_at?: string
          credits_balance?: number
          email?: string | null
          email_notifications?: boolean
          icp?: Json
          id?: string
          onboarded?: boolean
          onboarding_completed_at?: string | null
          onboarding_step?: number
          phone?: string | null
          phone_country?: string | null
          phone_verified_at?: string | null
          sender_name?: string | null
          signup_ip_hash?: string | null
          timezone?: string | null
          tone_preferences?: Json
          updated_at?: string
        }
        Relationships: []
      }
      referral_clicks: {
        Row: {
          code: string
          created_at: string
          id: string
          ip_hash: string | null
          referrer_url: string | null
          user_agent: string | null
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          ip_hash?: string | null
          referrer_url?: string | null
          user_agent?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          ip_hash?: string | null
          referrer_url?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_commissions: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          note: string | null
          period_month: number
          referred_user_id: string
          referrer_user_id: string
          status: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          note?: string | null
          period_month?: number
          referred_user_id: string
          referrer_user_id: string
          status?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          note?: string | null
          period_month?: number
          referred_user_id?: string
          referrer_user_id?: string
          status?: string
        }
        Relationships: []
      }
      referral_payouts: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          note: string | null
          paid_at: string | null
          referrer_user_id: string
          status: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          note?: string | null
          paid_at?: string | null
          referrer_user_id: string
          status?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          note?: string | null
          paid_at?: string | null
          referrer_user_id?: string
          status?: string
        }
        Relationships: []
      }
      referral_settings: {
        Row: {
          commission_rate: number
          cookie_days: number
          duration_months: number
          id: number
          updated_at: string
        }
        Insert: {
          commission_rate?: number
          cookie_days?: number
          duration_months?: number
          id?: number
          updated_at?: string
        }
        Update: {
          commission_rate?: number
          cookie_days?: number
          duration_months?: number
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          code: string
          created_at: string
          id: string
          paid_at: string | null
          referred_user_id: string
          referrer_user_id: string
          signed_up_at: string
          status: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          paid_at?: string | null
          referred_user_id: string
          referrer_user_id: string
          signed_up_at?: string
          status?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          paid_at?: string | null
          referred_user_id?: string
          referrer_user_id?: string
          signed_up_at?: string
          status?: string
        }
        Relationships: []
      }
      reply_drafts: {
        Row: {
          campaign_id: string | null
          category: string
          confidence: number
          created_at: string
          draft_body: string | null
          draft_subject: string | null
          email_id: string | null
          id: string
          inbound_body: string | null
          inbound_subject: string | null
          lead_id: string | null
          reasoning: string | null
          sent_at: string | null
          status: string
          user_id: string
        }
        Insert: {
          campaign_id?: string | null
          category: string
          confidence?: number
          created_at?: string
          draft_body?: string | null
          draft_subject?: string | null
          email_id?: string | null
          id?: string
          inbound_body?: string | null
          inbound_subject?: string | null
          lead_id?: string | null
          reasoning?: string | null
          sent_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          campaign_id?: string | null
          category?: string
          confidence?: number
          created_at?: string
          draft_body?: string | null
          draft_subject?: string | null
          email_id?: string | null
          id?: string
          inbound_body?: string | null
          inbound_subject?: string | null
          lead_id?: string | null
          reasoning?: string | null
          sent_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      roadmap_items: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          status: string
          target_quarter: string | null
          title: string
          updated_at: string
          vote_count: number
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          status?: string
          target_quarter?: string | null
          title: string
          updated_at?: string
          vote_count?: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          status?: string
          target_quarter?: string | null
          title?: string
          updated_at?: string
          vote_count?: number
        }
        Relationships: []
      }
      roadmap_requests: {
        Row: {
          admin_notes: string | null
          created_at: string
          description: string | null
          id: string
          status: string
          title: string
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          created_at?: string
          description?: string | null
          id?: string
          status?: string
          title: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          description?: string | null
          id?: string
          status?: string
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      roadmap_votes: {
        Row: {
          created_at: string
          id: string
          roadmap_item_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          roadmap_item_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          roadmap_item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "roadmap_votes_roadmap_item_id_fkey"
            columns: ["roadmap_item_id"]
            isOneToOne: false
            referencedRelation: "roadmap_items"
            referencedColumns: ["id"]
          },
        ]
      }
      sequences: {
        Row: {
          body: string
          campaign_id: string
          condition: string | null
          created_at: string
          delay_days: number
          id: string
          step_order: number
          subject: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body?: string
          campaign_id: string
          condition?: string | null
          created_at?: string
          delay_days?: number
          id?: string
          step_order: number
          subject?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          campaign_id?: string
          condition?: string | null
          created_at?: string
          delay_days?: number
          id?: string
          step_order?: number
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sequences_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      skills: {
        Row: {
          category: string | null
          content: string | null
          created_at: string
          default_enabled: boolean
          description: string | null
          feature_key: string | null
          icon: string | null
          id: string
          is_published: boolean
          name: string
          owner_user_id: string | null
          sort_order: number
          type: string
        }
        Insert: {
          category?: string | null
          content?: string | null
          created_at?: string
          default_enabled?: boolean
          description?: string | null
          feature_key?: string | null
          icon?: string | null
          id: string
          is_published?: boolean
          name: string
          owner_user_id?: string | null
          sort_order?: number
          type?: string
        }
        Update: {
          category?: string | null
          content?: string | null
          created_at?: string
          default_enabled?: boolean
          description?: string | null
          feature_key?: string | null
          icon?: string | null
          id?: string
          is_published?: boolean
          name?: string
          owner_user_id?: string | null
          sort_order?: number
          type?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          billing_cycle: string
          cancel_at: string | null
          created_at: string
          current_period_end: string | null
          id: string
          paddle_customer_id: string | null
          paddle_price_id: string | null
          paddle_subscription_id: string | null
          plan_id: string
          status: string
          trial_ends_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          billing_cycle?: string
          cancel_at?: string | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          paddle_customer_id?: string | null
          paddle_price_id?: string | null
          paddle_subscription_id?: string | null
          plan_id?: string
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_cycle?: string
          cancel_at?: string | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          paddle_customer_id?: string | null
          paddle_price_id?: string | null
          paddle_subscription_id?: string | null
          plan_id?: string
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      suppressions: {
        Row: {
          campaign_id: string | null
          created_at: string
          email: string
          id: string
          reason: string
          user_id: string
        }
        Insert: {
          campaign_id?: string | null
          created_at?: string
          email: string
          id?: string
          reason?: string
          user_id: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          email?: string
          id?: string
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      trial_fingerprints: {
        Row: {
          created_at: string
          email_domain: string
          id: string
          ip_hash: string
          phone_country: string | null
          phone_hash: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email_domain: string
          id?: string
          ip_hash: string
          phone_country?: string | null
          phone_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          email_domain?: string
          id?: string
          ip_hash?: string
          phone_country?: string | null
          phone_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      unsubscribe_tokens: {
        Row: {
          campaign_id: string | null
          created_at: string
          email: string
          lead_id: string | null
          token: string
          user_id: string
        }
        Insert: {
          campaign_id?: string | null
          created_at?: string
          email: string
          lead_id?: string | null
          token: string
          user_id: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          email?: string
          lead_id?: string | null
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      usage_meters: {
        Row: {
          ai_gens_used: number
          created_at: string
          id: string
          leads_used: number
          period_end: string
          period_start: string
          sends_used: number
          updated_at: string
          user_id: string
          verifications_used: number
        }
        Insert: {
          ai_gens_used?: number
          created_at?: string
          id?: string
          leads_used?: number
          period_end: string
          period_start: string
          sends_used?: number
          updated_at?: string
          user_id: string
          verifications_used?: number
        }
        Update: {
          ai_gens_used?: number
          created_at?: string
          id?: string
          leads_used?: number
          period_end?: string
          period_start?: string
          sends_used?: number
          updated_at?: string
          user_id?: string
          verifications_used?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_skills: {
        Row: {
          enabled: boolean
          skill_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          enabled?: boolean
          skill_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          skill_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      warmup_messages: {
        Row: {
          created_at: string
          detected_at: string | null
          error_message: string | null
          id: string
          landed: string | null
          message_id: string | null
          recipient_inbox_id: string
          recipient_user_id: string
          rescued_from_spam: boolean
          sender_inbox_id: string
          sender_user_id: string
          sent_at: string
          status: string
          subject: string | null
          token: string
        }
        Insert: {
          created_at?: string
          detected_at?: string | null
          error_message?: string | null
          id?: string
          landed?: string | null
          message_id?: string | null
          recipient_inbox_id: string
          recipient_user_id: string
          rescued_from_spam?: boolean
          sender_inbox_id: string
          sender_user_id: string
          sent_at?: string
          status?: string
          subject?: string | null
          token: string
        }
        Update: {
          created_at?: string
          detected_at?: string | null
          error_message?: string | null
          id?: string
          landed?: string | null
          message_id?: string | null
          recipient_inbox_id?: string
          recipient_user_id?: string
          rescued_from_spam?: boolean
          sender_inbox_id?: string
          sender_user_id?: string
          sent_at?: string
          status?: string
          subject?: string | null
          token?: string
        }
        Relationships: []
      }
      warmup_stats: {
        Row: {
          created_at: string
          date: string
          id: string
          inbox_id: string
          landed_inbox: number
          landed_spam: number
          received: number
          reputation_score: number | null
          saved_from_spam: number
          sent: number
          user_id: string
        }
        Insert: {
          created_at?: string
          date: string
          id?: string
          inbox_id: string
          landed_inbox?: number
          landed_spam?: number
          received?: number
          reputation_score?: number | null
          saved_from_spam?: number
          sent?: number
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          inbox_id?: string
          landed_inbox?: number
          landed_spam?: number
          received?: number
          reputation_score?: number | null
          saved_from_spam?: number
          sent?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "warmup_stats_inbox_id_fkey"
            columns: ["inbox_id"]
            isOneToOne: false
            referencedRelation: "inboxes"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_events: {
        Row: {
          created_at: string
          event_id: string
          event_type: string
          payload: Json
          processed_at: string
          source: string
        }
        Insert: {
          created_at?: string
          event_id: string
          event_type: string
          payload: Json
          processed_at?: string
          source: string
        }
        Update: {
          created_at?: string
          event_id?: string
          event_type?: string
          payload?: Json
          processed_at?: string
          source?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      grant_credits: {
        Args: {
          p_amount: number
          p_reason: string
          p_ref?: string
          p_user: string
        }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_inbox_send_count: {
        Args: { _inbox_id: string }
        Returns: undefined
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      send_admin_broadcast: {
        Args: {
          _admin: string
          _body: string
          _link: string
          _severity: string
          _target_type: string
          _target_value: string
          _title: string
        }
        Returns: Json
      }
      spend_credits: {
        Args: {
          p_amount: number
          p_reason: string
          p_ref?: string
          p_user: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user" | "moderator"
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
      app_role: ["admin", "user", "moderator"],
    },
  },
} as const
