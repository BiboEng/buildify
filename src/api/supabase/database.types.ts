export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blocks_blocked_id_fkey';
            columns: ['blocked_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'blocks_blocker_id_fkey';
            columns: ['blocker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      chat_reads: {
        Row: {
          chat_id: string;
          person_id: string;
          read_at: string;
        };
        ComputedFields: never;
        Insert: {
          chat_id: string;
          person_id: string;
          read_at: string;
        };
        Update: {
          chat_id?: string;
          person_id?: string;
          read_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chat_reads_chat_id_fkey';
            columns: ['chat_id'];
            isOneToOne: false;
            referencedRelation: 'chats';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_reads_person_id_fkey';
            columns: ['person_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      chats: {
        Row: {
          created_at: string;
          id: string;
          match_id: string | null;
          project_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          match_id?: string | null;
          project_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          match_id?: string | null;
          project_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'chats_match_id_fkey';
            columns: ['match_id'];
            isOneToOne: true;
            referencedRelation: 'matches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chats_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: true;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
        ];
      };
      interests: {
        Row: {
          id: string;
          label: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          label: string;
        };
        Update: {
          id?: string;
          label?: string;
        };
        Relationships: [];
      };
      invites: {
        Row: {
          created_at: string;
          from_id: string;
          id: string;
          match_id: string;
          project_id: string;
          role_id: string | null;
          status: Database['public']['Enums']['invite_status'];
          to_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          from_id: string;
          id?: string;
          match_id: string;
          project_id: string;
          role_id?: string | null;
          status?: Database['public']['Enums']['invite_status'];
          to_id: string;
        };
        Update: {
          created_at?: string;
          from_id?: string;
          id?: string;
          match_id?: string;
          project_id?: string;
          role_id?: string | null;
          status?: Database['public']['Enums']['invite_status'];
          to_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invites_from_id_fkey';
            columns: ['from_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invites_match_id_fkey';
            columns: ['match_id'];
            isOneToOne: false;
            referencedRelation: 'matches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invites_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invites_project_id_role_id_fkey';
            columns: ['project_id', 'role_id'];
            isOneToOne: false;
            referencedRelation: 'project_roles';
            referencedColumns: ['project_id', 'id'];
          },
          {
            foreignKeyName: 'invites_to_id_fkey';
            columns: ['to_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      matches: {
        Row: {
          created_at: string;
          ended_at: string | null;
          id: string;
          person_a: string;
          person_b: string;
          project_id: string | null;
          unseen_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ended_at?: string | null;
          id?: string;
          person_a: string;
          person_b: string;
          project_id?: string | null;
          unseen_by?: string | null;
        };
        Update: {
          created_at?: string;
          ended_at?: string | null;
          id?: string;
          person_a?: string;
          person_b?: string;
          project_id?: string | null;
          unseen_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'matches_person_a_fkey';
            columns: ['person_a'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'matches_person_b_fkey';
            columns: ['person_b'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'matches_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'matches_unseen_by_fkey';
            columns: ['unseen_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      messages: {
        Row: {
          body: string;
          chat_id: string;
          created_at: string;
          id: string;
          sender_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          chat_id: string;
          created_at: string;
          id: string;
          sender_id: string;
        };
        Update: {
          body?: string;
          chat_id?: string;
          created_at?: string;
          id?: string;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_chat_id_fkey';
            columns: ['chat_id'];
            isOneToOne: false;
            referencedRelation: 'chats';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          adult_confirmed_at: string | null;
          bio: string;
          city: string;
          city_key: string | null;
          created_at: string;
          github_url: string | null;
          hours_per_week: number;
          id: string;
          intent: Database['public']['Enums']['intent'];
          interests: string[];
          name: string;
          onboarding_step: Database['public']['Enums']['onboarding_step'] | null;
          photo_path: string | null;
          portfolio_urls: string[];
          school: string | null;
          school_key: string | null;
          skills: string[];
        };
        ComputedFields: never;
        Insert: {
          adult_confirmed_at?: string | null;
          bio?: string;
          city?: string;
          city_key?: never;
          created_at?: string;
          github_url?: string | null;
          hours_per_week?: number;
          id: string;
          intent?: Database['public']['Enums']['intent'];
          interests?: string[];
          name?: string;
          onboarding_step?: Database['public']['Enums']['onboarding_step'] | null;
          photo_path?: string | null;
          portfolio_urls?: string[];
          school?: string | null;
          school_key?: never;
          skills?: string[];
        };
        Update: {
          adult_confirmed_at?: string | null;
          bio?: string;
          city?: string;
          city_key?: never;
          created_at?: string;
          github_url?: string | null;
          hours_per_week?: number;
          id?: string;
          intent?: Database['public']['Enums']['intent'];
          interests?: string[];
          name?: string;
          onboarding_step?: Database['public']['Enums']['onboarding_step'] | null;
          photo_path?: string | null;
          portfolio_urls?: string[];
          school?: string | null;
          school_key?: never;
          skills?: string[];
        };
        Relationships: [];
      };
      project_members: {
        Row: {
          joined_at: string;
          person_id: string;
          project_id: string;
          role_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          joined_at?: string;
          person_id: string;
          project_id: string;
          role_id?: string | null;
        };
        Update: {
          joined_at?: string;
          person_id?: string;
          project_id?: string;
          role_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'project_members_person_id_fkey';
            columns: ['person_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'project_members_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'project_members_project_id_role_id_fkey';
            columns: ['project_id', 'role_id'];
            isOneToOne: false;
            referencedRelation: 'project_roles';
            referencedColumns: ['project_id', 'id'];
          },
        ];
      };
      project_roles: {
        Row: {
          id: string;
          position: number;
          project_id: string;
          skill_id: string;
          spots: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          position: number;
          project_id: string;
          skill_id: string;
          spots: number;
        };
        Update: {
          id?: string;
          position?: number;
          project_id?: string;
          skill_id?: string;
          spots?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'project_roles_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'project_roles_skill_id_fkey';
            columns: ['skill_id'];
            isOneToOne: false;
            referencedRelation: 'skills';
            referencedColumns: ['id'];
          },
        ];
      };
      projects: {
        Row: {
          city: string | null;
          city_key: string | null;
          cover_path: string | null;
          created_at: string;
          description: string;
          id: string;
          is_remote: boolean;
          links: string[];
          owner_id: string;
          pitch: string;
          school: string | null;
          school_key: string | null;
          stage: Database['public']['Enums']['project_stage'];
          status: Database['public']['Enums']['project_status'];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          city?: string | null;
          city_key?: never;
          cover_path?: string | null;
          created_at?: string;
          description?: string;
          id?: string;
          is_remote: boolean;
          links?: string[];
          owner_id: string;
          pitch: string;
          school?: string | null;
          school_key?: never;
          stage: Database['public']['Enums']['project_stage'];
          status?: Database['public']['Enums']['project_status'];
          title: string;
          updated_at?: string;
        };
        Update: {
          city?: string | null;
          city_key?: never;
          cover_path?: string | null;
          created_at?: string;
          description?: string;
          id?: string;
          is_remote?: boolean;
          links?: string[];
          owner_id?: string;
          pitch?: string;
          school?: string | null;
          school_key?: never;
          stage?: Database['public']['Enums']['project_stage'];
          status?: Database['public']['Enums']['project_status'];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'projects_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          details: string;
          id: string;
          message_id: string | null;
          person_id: string;
          project_id: string | null;
          reason: Database['public']['Enums']['report_reason'];
          reporter_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string;
          id?: string;
          message_id?: string | null;
          person_id: string;
          project_id?: string | null;
          reason: Database['public']['Enums']['report_reason'];
          reporter_id?: string | null;
        };
        Update: {
          created_at?: string;
          details?: string;
          id?: string;
          message_id?: string | null;
          person_id?: string;
          project_id?: string | null;
          reason?: Database['public']['Enums']['report_reason'];
          reporter_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_message_id_fkey';
            columns: ['message_id'];
            isOneToOne: false;
            referencedRelation: 'messages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_person_id_fkey';
            columns: ['person_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      skills: {
        Row: {
          area: string;
          id: string;
          label: string;
        };
        ComputedFields: never;
        Insert: {
          area: string;
          id: string;
          label: string;
        };
        Update: {
          area?: string;
          id?: string;
          label?: string;
        };
        Relationships: [];
      };
      swipes: {
        Row: {
          actor_id: string;
          created_at: string;
          direction: Database['public']['Enums']['swipe_direction'];
          id: number;
          project_id: string | null;
          target_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          created_at?: string;
          direction: Database['public']['Enums']['swipe_direction'];
          id?: never;
          project_id?: string | null;
          target_id: string;
        };
        Update: {
          actor_id?: string;
          created_at?: string;
          direction?: Database['public']['Enums']['swipe_direction'];
          id?: never;
          project_id?: string | null;
          target_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'swipes_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'swipes_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'swipes_target_id_fkey';
            columns: ['target_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      answer_invite: { Args: { p_accept: boolean; p_invite_id: string }; Returns: undefined };
      block_person: { Args: { p_person_id: string }; Returns: undefined };
      blocked_people: { Args: Record<PropertyKey, never>; Returns: Json };
      cancel_invite: { Args: { p_invite_id: string }; Returns: undefined };
      chat_messages: { Args: { p_before?: string; p_chat_id: string }; Returns: Json };
      complete_onboarding_step: {
        Args: { p_changes: Json; p_step: Database['public']['Enums']['onboarding_step'] };
        Returns: Json;
      };
      create_project: {
        Args: { p_input: Json; p_match_id?: string; p_partner_skill?: string };
        Returns: Json;
      };
      deck_cards: { Args: { p_project_id?: string }; Returns: Json };
      delete_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      get_chat: { Args: { p_chat_id: string }; Returns: Json };
      get_profile: { Args: { p_person_id: string }; Returns: Json };
      get_project: { Args: { p_project_id: string }; Returns: Json };
      invite: { Args: { p_match_id: string; p_role_id: string }; Returns: Json };
      leave_project: { Args: { p_project_id: string }; Returns: undefined };
      mark_chat_read: { Args: { p_chat_id: string }; Returns: undefined };
      mark_matches_seen: { Args: { p_match_ids: string[] }; Returns: undefined };
      my_chats: { Args: Record<PropertyKey, never>; Returns: Json };
      my_invites: { Args: Record<PropertyKey, never>; Returns: Json };
      my_profile: { Args: Record<PropertyKey, never>; Returns: Json };
      my_projects: { Args: Record<PropertyKey, never>; Returns: Json };
      register_phone: { Args: { p_token: string }; Returns: undefined };
      remove_member: { Args: { p_person_id: string; p_project_id: string }; Returns: undefined };
      report_person: {
        Args: {
          p_details: string;
          p_message_id?: string;
          p_person_id: string;
          p_project_id?: string;
          p_reason: Database['public']['Enums']['report_reason'];
        };
        Returns: undefined;
      };
      send_message: { Args: { p_body: string; p_chat_id: string; p_id: string }; Returns: Json };
      set_project_status: {
        Args: { p_project_id: string; p_status: Database['public']['Enums']['project_status'] };
        Returns: undefined;
      };
      swipe: {
        Args: {
          p_direction: Database['public']['Enums']['swipe_direction'];
          p_project_id?: string;
          p_target_id: string;
        };
        Returns: Json;
      };
      unblock_person: { Args: { p_person_id: string }; Returns: undefined };
      undo_swipe: { Args: { p_project_id?: string; p_target_id: string }; Returns: undefined };
      unmatch: { Args: { p_match_id: string }; Returns: undefined };
      update_profile: { Args: { p_changes: Json }; Returns: Json };
      update_project: { Args: { p_input: Json; p_project_id: string }; Returns: Json };
    };
    Enums: {
      intent: 'has_project' | 'looking' | 'both';
      invite_status: 'pending' | 'accepted' | 'declined' | 'cancelled';
      onboarding_step: 'about' | 'skills' | 'interests' | 'intent';
      project_stage: 'idea' | 'in_progress' | 'prototype' | 'launched';
      project_status: 'open' | 'paused' | 'closed';
      report_reason:
        'harassment' | 'spam' | 'fake_profile' | 'inappropriate_content' | 'under_18' | 'other';
      swipe_direction: 'like' | 'pass';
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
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
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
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
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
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
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      intent: ['has_project', 'looking', 'both'],
      invite_status: ['pending', 'accepted', 'declined', 'cancelled'],
      onboarding_step: ['about', 'skills', 'interests', 'intent'],
      project_stage: ['idea', 'in_progress', 'prototype', 'launched'],
      project_status: ['open', 'paused', 'closed'],
      report_reason: [
        'harassment',
        'spam',
        'fake_profile',
        'inappropriate_content',
        'under_18',
        'other',
      ],
      swipe_direction: ['like', 'pass'],
    },
  },
} as const;
