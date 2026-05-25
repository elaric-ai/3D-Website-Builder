/**
 * Database types for Supabase
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          avatar_url: string | null;
          subscription_tier: 'free' | 'pro' | 'enterprise' | 'enterprise_plus';
          subscription_status: 'active' | 'cancelled' | 'past_due' | 'paused';
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          subscription_starts_at: string | null;
          subscription_ends_at: string | null;
          storage_used_bytes: number;
          projects_created: number;
          ai_generations_count: number;
          figma_exports_count: number;
          last_login_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          avatar_url?: string | null;
          subscription_tier?: 'free' | 'pro' | 'enterprise' | 'enterprise_plus';
          subscription_status?: 'active' | 'cancelled' | 'past_due' | 'paused';
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          subscription_starts_at?: string | null;
          subscription_ends_at?: string | null;
          storage_used_bytes?: number;
          projects_created?: number;
          ai_generations_count?: number;
          figma_exports_count?: number;
          last_login_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          subscription_tier?: 'free' | 'pro' | 'enterprise' | 'enterprise_plus';
          subscription_status?: 'active' | 'cancelled' | 'past_due' | 'paused';
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          subscription_starts_at?: string | null;
          subscription_ends_at?: string | null;
          storage_used_bytes?: number;
          projects_created?: number;
          ai_generations_count?: number;
          figma_exports_count?: number;
          last_login_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      projects: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string | null;
          cloud_mode: 'default' | 'external';
          supabase_url: string | null;
          encrypted_key: string | null;
          status: 'active' | 'archived' | 'deleted';
          thumbnail_url: string | null;
          canvas_state: Json | null;
          last_opened_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string | null;
          cloud_mode?: 'default' | 'external';
          supabase_url?: string | null;
          encrypted_key?: string | null;
          status?: 'active' | 'archived' | 'deleted';
          thumbnail_url?: string | null;
          canvas_state?: Json | null;
          last_opened_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          description?: string | null;
          cloud_mode?: 'default' | 'external';
          supabase_url?: string | null;
          encrypted_key?: string | null;
          status?: 'active' | 'archived' | 'deleted';
          thumbnail_url?: string | null;
          canvas_state?: Json | null;
          last_opened_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      chat_sessions: {
        Row: {
          id: string;
          project_id: string;
          user_id: string;
          title: string;
          total_tokens: number;
          total_cost: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          user_id: string;
          title?: string;
          total_tokens?: number;
          total_cost?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          user_id?: string;
          title?: string;
          total_tokens?: number;
          total_cost?: number;
          created_at?: string;
          updated_at?: string;
        };
      };
      chat_messages: {
        Row: {
          id: string;
          session_id: string;
          user_id: string;
          role: 'user' | 'assistant' | 'system';
          content: string;
          model_used: string | null;
          tokens_used: number | null;
          response_time_ms: number | null;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          user_id: string;
          role: 'user' | 'assistant' | 'system';
          content: string;
          model_used?: string | null;
          tokens_used?: number | null;
          response_time_ms?: number | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          user_id?: string;
          role?: 'user' | 'assistant' | 'system';
          content?: string;
          model_used?: string | null;
          tokens_used?: number | null;
          response_time_ms?: number | null;
          metadata?: Json | null;
          created_at?: string;
        };
      };
      usage_analytics: {
        Row: {
          id: string;
          user_id: string;
          event_type: string;
          project_id: string | null;
          tokens_consumed: number;
          storage_delta_bytes: number;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_type: string;
          project_id?: string | null;
          tokens_consumed?: number;
          storage_delta_bytes?: number;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          event_type?: string;
          project_id?: string | null;
          tokens_consumed?: number;
          storage_delta_bytes?: number;
          metadata?: Json | null;
          created_at?: string;
        };
      };
      deployments: {
        Row: {
          id: string;
          user_id: string;
          project_id: string;
          deployment_id: string;
          project_name: string;
          url: string;
          status: string;
          cloudflare_project_id: string | null;
          cloudflare_deployment_id: string | null;
          netlify_site_id: string | null;
          netlify_deployment_id: string | null;
          custom_domain: string | null;
          environment_variables: Json | null;
          build_logs: string | null;
          error_message: string | null;
          created_at: string;
          deployed_at: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          project_id: string;
          deployment_id: string;
          project_name: string;
          url: string;
          status?: string;
          cloudflare_project_id?: string | null;
          cloudflare_deployment_id?: string | null;
          netlify_site_id?: string | null;
          netlify_deployment_id?: string | null;
          custom_domain?: string | null;
          environment_variables?: Json | null;
          build_logs?: string | null;
          error_message?: string | null;
          created_at?: string;
          deployed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          project_id?: string;
          deployment_id?: string;
          project_name?: string;
          url?: string;
          status?: string;
          cloudflare_project_id?: string | null;
          cloudflare_deployment_id?: string | null;
          netlify_site_id?: string | null;
          netlify_deployment_id?: string | null;
          custom_domain?: string | null;
          environment_variables?: Json | null;
          build_logs?: string | null;
          error_message?: string | null;
          created_at?: string;
          deployed_at?: string | null;
          updated_at?: string;
        };
      };
    };
    Functions: {
      can_create_project: {
        Args: { p_user_id: string };
        Returns: boolean;
      };
      get_user_limits: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      increment_usage: {
        Args: { p_user_id: string; p_usage_type: string };
        Returns: void;
      };
      count_user_screens: {
        Args: { p_user_id: string };
        Returns: number;
      };
    };
  };
}
