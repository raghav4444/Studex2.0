import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://kfiqrymeyvjtqsohtecu.supabase.co";
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtmaXFyeW1leXZqdHFzb2h0ZWN1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg5NTU1MzIsImV4cCI6MjA3NDUzMTUzMn0.diSzVX7L8wf-zmK0Tz5dWuaeYDKCwV55_7YVVaCNZ5g";

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing Supabase environment variables");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          username?: string;
          email: string;
          college: string;
          branch: string;
          year: number;
          bio: string | null;
          avatar_url: string | null;
          skills: string[] | null;
          achievements: string[] | null;
          is_verified: boolean;
          is_anonymous: boolean;
          access_level?: string;
          is_online?: boolean;
          last_seen?: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          username?: string;
          email: string;
          college: string;
          branch: string;
          year: number;
          bio?: string | null;
          avatar_url?: string | null;
          skills?: string[] | null;
          achievements?: string[] | null;
          is_verified?: boolean;
          is_anonymous?: boolean;
          access_level?: string;
          is_online?: boolean;
          last_seen?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          username?: string;
          email?: string;
          college?: string;
          branch?: string;
          year?: number;
          bio?: string | null;
          avatar_url?: string | null;
          skills?: string[] | null;
          achievements?: string[] | null;
          is_verified?: boolean;
          is_anonymous?: boolean;
          access_level?: string;
          is_online?: boolean;
          last_seen?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      channels: {
        Row: {
          id: string;
          name: string;
          description: string;
          is_private: boolean;
          created_by: string;
          member_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string;
          is_private?: boolean;
          created_by: string;
          member_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          is_private?: boolean;
          created_by?: string;
          member_count?: number;
          created_at?: string;
          updated_at?: string;
        };
      };
      channel_members: {
        Row: {
          id: string;
          channel_id: string;
          user_id: string;
          joined_at: string;
          last_seen_at: string;
          is_admin: boolean;
        };
        Insert: {
          id?: string;
          channel_id: string;
          user_id: string;
          joined_at?: string;
          last_seen_at?: string;
          is_admin?: boolean;
        };
        Update: {
          id?: string;
          channel_id?: string;
          user_id?: string;
          joined_at?: string;
          last_seen_at?: string;
          is_admin?: boolean;
        };
      };
      channel_messages: {
        Row: {
          id: string;
          channel_id: string;
          sender_id: string;
          content: string;
          message_type: string;
          file_url: string | null;
          file_name: string | null;
          reply_to_message_id: string | null;
          is_deleted: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          channel_id: string;
          sender_id: string;
          content: string;
          message_type?: string;
          file_url?: string | null;
          file_name?: string | null;
          reply_to_message_id?: string | null;
          is_deleted?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          channel_id?: string;
          sender_id?: string;
          content?: string;
          message_type?: string;
          file_url?: string | null;
          file_name?: string | null;
          reply_to_message_id?: string | null;
          is_deleted?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      message_reactions: {
        Row: {
          id: string;
          message_id: string | null;
          channel_message_id: string | null;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id?: string | null;
          channel_message_id?: string | null;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string | null;
          channel_message_id?: string | null;
          user_id?: string;
          emoji?: string;
          created_at?: string;
        };
      };
      friends: {
        Row: {
          id: string;
          user_id: string;
          friend_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          friend_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          friend_id?: string;
          created_at?: string;
        };
      };
      friend_requests: {
        Row: {
          id: string;
          from_user_id: string;
          to_user_id: string;
          status: string;
          message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          from_user_id: string;
          to_user_id: string;
          status?: string;
          message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          from_user_id?: string;
          to_user_id?: string;
          status?: string;
          message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      typing_indicators: {
        Row: {
          id: string;
          user_id: string;
          target_user_id: string | null;
          channel_id: string | null;
          username: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          target_user_id?: string | null;
          channel_id?: string | null;
          username: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          target_id?: string | null;
          channel_id?: string | null;
          username?: string;
          created_at?: string;
        };
      };
      conversations: {
        Row: {
          id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      conversation_participants: {
        Row: {
          id: string;
          conversation_id: string;
          user_id: string;
          joined_at: string;
          last_read_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          user_id: string;
          joined_at?: string;
          last_read_at?: string;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          user_id?: string;
          joined_at?: string;
          last_read_at?: string;
        };
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          sender_id: string;
          content: string;
          message_type: string;
          file_url: string | null;
          file_name: string | null;
          file_type: string | null;
          is_read: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          sender_id: string;
          content: string;
          message_type?: string;
          file_url?: string | null;
          file_name?: string | null;
          file_type?: string | null;
          is_read?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          sender_id?: string;
          content?: string;
          message_type?: string;
          file_url?: string | null;
          file_name?: string | null;
          file_type?: string | null;
          is_read?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
    };
  };
}
