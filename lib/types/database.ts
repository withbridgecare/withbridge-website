/**
 * Supabase DB 타입 — 자동 생성 파일입니다. 직접 고치지 마세요.
 *
 * 마이그레이션(supabase/migrations)을 바꾼 뒤 로컬 스택에서 다시 생성하세요:
 *   npx supabase start && npm run db:types
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: { Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      admin_logs: {
        Row: {
          action_type: string;
          admin_email: string | null;
          admin_id: string;
          admin_name: string | null;
          created_at: string;
          detail: Json | null;
          id: string;
          target_id: string | null;
          target_type: string | null;
        };
        ComputedFields: never;
        Insert: {
          action_type: string;
          admin_email?: string | null;
          admin_id: string;
          admin_name?: string | null;
          created_at?: string;
          detail?: Json | null;
          id?: string;
          target_id?: string | null;
          target_type?: string | null;
        };
        Update: {
          action_type?: string;
          admin_email?: string | null;
          admin_id?: string;
          admin_name?: string | null;
          created_at?: string;
          detail?: Json | null;
          id?: string;
          target_id?: string | null;
          target_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_logs_admin_id_fkey';
            columns: ['admin_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      errand_blocked_keywords: {
        Row: {
          created_at: string;
          is_active: boolean;
          keyword: string;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          is_active?: boolean;
          keyword: string;
          reason: string;
        };
        Update: {
          created_at?: string;
          is_active?: boolean;
          keyword?: string;
          reason?: string;
        };
        Relationships: [];
      };
      errand_categories: {
        Row: {
          code: string;
          default_fee: number;
          description: string;
          icon: string;
          is_active: boolean;
          label: string;
          short_label: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          default_fee: number;
          description?: string;
          icon?: string;
          is_active?: boolean;
          label: string;
          short_label: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          code?: string;
          default_fee?: number;
          description?: string;
          icon?: string;
          is_active?: boolean;
          label?: string;
          short_label?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      errand_items: {
        Row: {
          category_code: string;
          code: string;
          condition_schema: NonNullable<Json>;
          default_fee: number;
          description: string;
          indoor_mode: string;
          involves_purchase: boolean;
          is_active: boolean;
          is_custom: boolean;
          is_featured: boolean;
          label: string;
          short_label: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_code: string;
          code: string;
          condition_schema?: NonNullable<Json>;
          default_fee: number;
          description?: string;
          indoor_mode?: string;
          involves_purchase?: boolean;
          is_active?: boolean;
          is_custom?: boolean;
          is_featured?: boolean;
          label: string;
          short_label: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          category_code?: string;
          code?: string;
          condition_schema?: NonNullable<Json>;
          default_fee?: number;
          description?: string;
          indoor_mode?: string;
          involves_purchase?: boolean;
          is_active?: boolean;
          is_custom?: boolean;
          is_featured?: boolean;
          label?: string;
          short_label?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'errand_items_category_code_fkey';
            columns: ['category_code'];
            isOneToOne: false;
            referencedRelation: 'errand_categories';
            referencedColumns: ['code'];
          },
        ];
      };
      errand_private: {
        Row: {
          address_detail: string | null;
          entrance_code_enc: string | null;
          errand_id: string;
          exact_location: unknown;
          private_note: string | null;
          purged_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          address_detail?: string | null;
          entrance_code_enc?: string | null;
          errand_id: string;
          exact_location?: unknown;
          private_note?: string | null;
          purged_at?: string | null;
        };
        Update: {
          address_detail?: string | null;
          entrance_code_enc?: string | null;
          errand_id?: string;
          exact_location?: unknown;
          private_note?: string | null;
          purged_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'errand_private_errand_id_fkey';
            columns: ['errand_id'];
            isOneToOne: true;
            referencedRelation: 'errands';
            referencedColumns: ['id'];
          },
        ];
      };
      errands: {
        Row: {
          approx_location: unknown;
          cancel_reason: string | null;
          category_code: string;
          closed_at: string | null;
          conditions: NonNullable<Json>;
          created_at: string;
          custom_title: string | null;
          description: string;
          desired_at: string | null;
          desired_time_type: string;
          expires_at: string;
          fee: number;
          id: string;
          indoor_presence_ack_at: string | null;
          item_code: string;
          landmark: string | null;
          needs_indoor: boolean;
          payment_method: string;
          prohibited_ack_at: string;
          region_code: string;
          requester_id: string;
          sigungu_code: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approx_location: unknown;
          cancel_reason?: string | null;
          category_code: string;
          closed_at?: string | null;
          conditions?: NonNullable<Json>;
          created_at?: string;
          custom_title?: string | null;
          description: string;
          desired_at?: string | null;
          desired_time_type: string;
          expires_at: string;
          fee: number;
          id?: string;
          indoor_presence_ack_at?: string | null;
          item_code: string;
          landmark?: string | null;
          needs_indoor?: boolean;
          payment_method?: string;
          prohibited_ack_at: string;
          region_code: string;
          requester_id: string;
          sigungu_code: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          approx_location?: unknown;
          cancel_reason?: string | null;
          category_code?: string;
          closed_at?: string | null;
          conditions?: NonNullable<Json>;
          created_at?: string;
          custom_title?: string | null;
          description?: string;
          desired_at?: string | null;
          desired_time_type?: string;
          expires_at?: string;
          fee?: number;
          id?: string;
          indoor_presence_ack_at?: string | null;
          item_code?: string;
          landmark?: string | null;
          needs_indoor?: boolean;
          payment_method?: string;
          prohibited_ack_at?: string;
          region_code?: string;
          requester_id?: string;
          sigungu_code?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'errands_category_code_fkey';
            columns: ['category_code'];
            isOneToOne: false;
            referencedRelation: 'errand_categories';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'errands_item_code_fkey';
            columns: ['item_code'];
            isOneToOne: false;
            referencedRelation: 'errand_items';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'errands_region_code_fkey';
            columns: ['region_code'];
            isOneToOne: false;
            referencedRelation: 'regions';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'errands_requester_id_fkey';
            columns: ['requester_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notices: {
        Row: {
          badge: string | null;
          body: string;
          category: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_published: boolean;
          pinned: boolean;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          badge?: string | null;
          body: string;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_published?: boolean;
          pinned?: boolean;
          title: string;
          updated_at?: string;
        };
        Update: {
          badge?: string | null;
          body?: string;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_published?: boolean;
          pinned?: boolean;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notices_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      platform_settings: {
        Row: {
          description: string;
          is_public: boolean;
          key: string;
          label: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
          value_type: string;
        };
        ComputedFields: never;
        Insert: {
          description: string;
          is_public?: boolean;
          key: string;
          label: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
          value_type: string;
        };
        Update: {
          description?: string;
          is_public?: boolean;
          key?: string;
          label?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
          value_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'platform_settings_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          id: string;
          location: unknown;
          location_consent_at: string | null;
          location_updated_at: string | null;
          name: string | null;
          nickname: string | null;
          notify_marketing: boolean;
          notify_service: boolean;
          phone: string | null;
          phone_verified_at: string | null;
          region_code: string | null;
          role: string;
          search_radius_m: number;
          updated_at: string;
          withdrawn_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          location?: unknown;
          location_consent_at?: string | null;
          location_updated_at?: string | null;
          name?: string | null;
          nickname?: string | null;
          notify_marketing?: boolean;
          notify_service?: boolean;
          phone?: string | null;
          phone_verified_at?: string | null;
          region_code?: string | null;
          role?: string;
          search_radius_m?: number;
          updated_at?: string;
          withdrawn_at?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          location?: unknown;
          location_consent_at?: string | null;
          location_updated_at?: string | null;
          name?: string | null;
          nickname?: string | null;
          notify_marketing?: boolean;
          notify_service?: boolean;
          phone?: string | null;
          phone_verified_at?: string | null;
          region_code?: string | null;
          role?: string;
          search_radius_m?: number;
          updated_at?: string;
          withdrawn_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_region_code_fkey';
            columns: ['region_code'];
            isOneToOne: false;
            referencedRelation: 'regions';
            referencedColumns: ['code'];
          },
        ];
      };
      regions: {
        Row: {
          boundary: unknown;
          center: unknown;
          center_lat: number;
          center_lng: number;
          code: string;
          created_at: string;
          data_version: string;
          full_name: string;
          is_active: boolean;
          level: number;
          name: string;
          parent_code: string | null;
          sido_code: string;
          sigungu_code: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          boundary?: unknown;
          center?: never;
          center_lat: number;
          center_lng: number;
          code: string;
          created_at?: string;
          data_version: string;
          full_name: string;
          is_active?: boolean;
          level: number;
          name: string;
          parent_code?: string | null;
          sido_code: string;
          sigungu_code?: string | null;
          updated_at?: string;
        };
        Update: {
          boundary?: unknown;
          center?: never;
          center_lat?: number;
          center_lng?: number;
          code?: string;
          created_at?: string;
          data_version?: string;
          full_name?: string;
          is_active?: boolean;
          level?: number;
          name?: string;
          parent_code?: string | null;
          sido_code?: string;
          sigungu_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'regions_parent_code_fkey';
            columns: ['parent_code'];
            isOneToOne: false;
            referencedRelation: 'regions';
            referencedColumns: ['code'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_update_platform_setting: {
        Args: { p_key: string; p_value: Json };
        Returns: {
          description: string;
          is_public: boolean;
          key: string;
          label: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
          value_type: string;
        };
        SetofOptions: {
          from: '*';
          to: 'platform_settings';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      cancel_errand: { Args: { p_errand_id: string; p_reason?: string }; Returns: undefined };
      clear_my_location: { Args: Record<PropertyKey, never>; Returns: Json };
      compute_platform_fee: {
        Args: { p_amount: number; p_fee_rate: number; p_min_fee: number };
        Returns: {
          amount: number;
          fee: number;
          fee_rate: number;
          min_fee: number;
          payout: number;
        }[];
      };
      create_errand: {
        Args: {
          p_address_detail?: string;
          p_conditions?: Json;
          p_custom_title?: string;
          p_description?: string;
          p_desired_at?: string;
          p_desired_time_type: string;
          p_entrance_code?: string;
          p_fee: number;
          p_indoor_presence_ack?: boolean;
          p_item_code: string;
          p_landmark?: string;
          p_needs_indoor?: boolean;
          p_payment_method?: string;
          p_private_note?: string;
          p_prohibited_ack?: boolean;
        };
        Returns: string;
      };
      deactivate_own_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      errand_approx_point: { Args: { p: unknown }; Returns: unknown };
      errand_blocked_reason: { Args: { p_text: string }; Returns: string };
      errand_conditions_display: { Args: { p_conditions: Json; p_schema: Json }; Returns: Json };
      errand_detail: { Args: { p_errand_id: string }; Returns: Json };
      errand_field_key: { Args: Record<PropertyKey, never>; Returns: string };
      errand_public_distance: { Args: { p_m: number }; Returns: number };
      errand_public_json: {
        Args: {
          e: Omit<
            Database['public']['Tables']['errands']['Row'],
            Database['public']['Tables']['errands']['ComputedFields']
          >;
          p_distance: number;
          p_viewer: string;
        };
        Returns: Json;
      };
      errand_purge_private: { Args: { p_errand_ids: string[] }; Returns: undefined };
      errand_validate_conditions: { Args: { p_input: Json; p_schema: Json }; Returns: Json };
      errand_viewer_base: {
        Args: { p_uid: string };
        Returns: {
          has_exact: boolean;
          point: unknown;
          radius_m: number;
          region_code: string;
          sigungu_code: string;
        }[];
      };
      errands_nearby: { Args: { p_category_code?: string; p_limit?: number; p_radius_m?: number }; Returns: Json };
      expire_open_errands: { Args: Record<PropertyKey, never>; Returns: number };
      get_errand_private: { Args: { p_errand_id: string }; Returns: Json };
      get_my_location: { Args: Record<PropertyKey, never>; Returns: Json };
      get_public_settings: { Args: Record<PropertyKey, never>; Returns: Json };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_phone_registered: { Args: { p_phone: string }; Returns: boolean };
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      list_errand_catalog: { Args: Record<PropertyKey, never>; Returns: Json };
      log_admin_action: {
        Args: { p_action_type: string; p_detail?: Json; p_target_id?: string; p_target_type?: string };
        Returns: {
          action_type: string;
          admin_email: string | null;
          admin_id: string;
          admin_name: string | null;
          created_at: string;
          detail: Json | null;
          id: string;
          target_id: string | null;
          target_type: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'admin_logs';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      my_errands: { Args: { p_limit?: number }; Returns: Json };
      normalize_phone: { Args: { p_raw: string }; Returns: string };
      platform_setting: { Args: { p_key: string }; Returns: Json };
      purge_closed_errand_private: { Args: Record<PropertyKey, never>; Returns: number };
      quote_platform_fee: {
        Args: { p_amount: number };
        Returns: {
          amount: number;
          fee: number;
          fee_rate: number;
          min_fee: number;
          payout: number;
        }[];
      };
      region_at_point: {
        Args: { p_lat: number; p_lng: number };
        Returns: {
          center_lat: number;
          center_lng: number;
          code: string;
          full_name: string;
          level: number;
          name: string;
        }[];
      };
      region_children: {
        Args: { p_parent_code?: string };
        Returns: {
          center_lat: number;
          center_lng: number;
          code: string;
          full_name: string;
          level: number;
          name: string;
        }[];
      };
      region_neighbor_summary: { Args: { p_region_code: string }; Returns: Json };
      region_search: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          center_lat: number;
          center_lng: number;
          code: string;
          full_name: string;
          level: number;
          name: string;
        }[];
      };
      set_initial_phone_if_missing: {
        Args: { p_phone: string };
        Returns: {
          created_at: string;
          id: string;
          location: unknown;
          location_consent_at: string | null;
          location_updated_at: string | null;
          name: string | null;
          nickname: string | null;
          notify_marketing: boolean;
          notify_service: boolean;
          phone: string | null;
          phone_verified_at: string | null;
          region_code: string | null;
          role: string;
          search_radius_m: number;
          updated_at: string;
          withdrawn_at: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'profiles';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_my_location: {
        Args: {
          p_lat?: number;
          p_lng?: number;
          p_location_consent?: boolean;
          p_radius_m?: number;
          p_region_code?: string;
        };
        Returns: Json;
      };
      super_admin_grant_admin: {
        Args: { p_email: string };
        Returns: {
          created_at: string;
          email: string;
          id: string;
          name: string;
          role: string;
        }[];
      };
      super_admin_list_admins: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          email: string;
          id: string;
          name: string;
          role: string;
        }[];
      };
      super_admin_revoke_admin: { Args: { p_target_id: string }; Returns: undefined };
      update_my_profile: {
        Args: { p_name: string; p_nickname?: string; p_notify_marketing?: boolean; p_notify_service?: boolean };
        Returns: {
          created_at: string;
          id: string;
          location: unknown;
          location_consent_at: string | null;
          location_updated_at: string | null;
          name: string | null;
          nickname: string | null;
          notify_marketing: boolean;
          notify_service: boolean;
          phone: string | null;
          phone_verified_at: string | null;
          region_code: string | null;
          role: string;
          search_radius_m: number;
          updated_at: string;
          withdrawn_at: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'profiles';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
