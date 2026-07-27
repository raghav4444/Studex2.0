-- ============================================================================
-- Migration: 20260620000000_add_channels_and_friends.sql
-- Adds channel + friend system fully in Supabase
-- ============================================================================

-- Channels
CREATE TABLE IF NOT EXISTS channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text DEFAULT '',
  is_private boolean DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  member_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS channel_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid REFERENCES channels(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz DEFAULT now(),
  last_seen_at timestamptz DEFAULT now(),
  is_admin boolean DEFAULT false,
  UNIQUE(channel_id, user_id)
);

CREATE TABLE IF NOT EXISTS channel_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid REFERENCES channels(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  message_type text DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'file', 'gif')),
  file_url text,
  file_name text,
  reply_to_message_id uuid REFERENCES channel_messages(id) ON DELETE SET NULL,
  is_deleted boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Message reactions (stored as JSONB for simplicity)
CREATE TABLE IF NOT EXISTS message_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES messages(id) ON DELETE CASCADE,
  channel_message_id uuid REFERENCES channel_messages(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(message_id, channel_message_id, user_id, emoji)
);

-- Friends
CREATE TABLE IF NOT EXISTS friends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  friend_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, friend_id)
);

-- Friend requests
CREATE TABLE IF NOT EXISTS friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  to_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  message text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(from_user_id, to_user_id)
);

-- Typing indicators (temporary, cleaned up by TTL or explicit delete)
CREATE TABLE IF NOT EXISTS typing_indicators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  channel_id uuid REFERENCES channels(id) ON DELETE CASCADE,
  username text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, target_user_id),
  UNIQUE(user_id, channel_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_channel_members_user_id ON channel_members(user_id);
CREATE INDEX IF NOT EXISTS idx_channel_members_channel_id ON channel_members(channel_id);
CREATE INDEX IF NOT EXISTS idx_channel_messages_channel_id ON channel_messages(channel_id);
CREATE INDEX IF NOT EXISTS idx_channel_messages_sender_id ON channel_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_channel_messages_created_at ON channel_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_friends_user_id ON friends(user_id);
CREATE INDEX IF NOT EXISTS idx_friends_friend_id ON friends(friend_id);
CREATE INDEX IF NOT EXISTS idx_friend_requests_to_user ON friend_requests(to_user_id);
CREATE INDEX IF NOT EXISTS idx_friend_requests_from_user ON friend_requests(from_user_id);
CREATE INDEX IF NOT EXISTS idx_typing_indicators_target ON typing_indicators(target_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_typing_indicators_channel ON typing_indicators(channel_id, created_at);
CREATE INDEX IF NOT EXISTS idx_message_reactions_message_id ON message_reactions(message_id);
CREATE INDEX IF NOT EXISTS idx_message_reactions_channel_message_id ON message_reactions(channel_message_id);

-- Enable RLS
ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE channel_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE channel_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE friends ENABLE ROW LEVEL SECURITY;
ALTER TABLE friend_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE typing_indicators ENABLE ROW LEVEL SECURITY;

-- Channels RLS
CREATE POLICY "Users can view public channels" ON channels
  FOR SELECT USING (is_private = false OR id IN (SELECT channel_id FROM channel_members WHERE user_id = auth.uid()));
CREATE POLICY "Users can create channels" ON channels FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Channel creators can update channels" ON channels FOR UPDATE TO authenticated USING (auth.uid() = created_by);
CREATE POLICY "Channel creators can delete channels" ON channels FOR DELETE TO authenticated USING (auth.uid() = created_by);

-- Channel members RLS
CREATE POLICY "Users can view channel members" ON channel_members
  FOR SELECT USING (channel_id IN (SELECT channel_id FROM channel_members WHERE user_id = auth.uid()));
CREATE POLICY "Users can join public channels" ON channel_members FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can leave channels" ON channel_members FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can update own membership" ON channel_members FOR UPDATE TO authenticated USING (auth.uid() = user_id);

-- Channel messages RLS
CREATE POLICY "Channel members can view messages" ON channel_messages
  FOR SELECT USING (channel_id IN (SELECT channel_id FROM channel_members WHERE user_id = auth.uid()));
CREATE POLICY "Channel members can send messages" ON channel_messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = auth.uid() AND channel_id IN (SELECT channel_id FROM channel_members WHERE user_id = auth.uid())
);
CREATE POLICY "Senders can update own messages" ON channel_messages FOR UPDATE TO authenticated USING (sender_id = auth.uid());
CREATE POLICY "Senders can delete own messages" ON channel_messages FOR DELETE TO authenticated USING (sender_id = auth.uid());

-- Message reactions RLS
CREATE POLICY "Users can view reactions" ON message_reactions FOR SELECT USING (true);
CREATE POLICY "Users can add reactions" ON message_reactions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can remove own reactions" ON message_reactions FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Friends RLS
CREATE POLICY "Users can view own friends" ON friends FOR SELECT TO authenticated USING (auth.uid() = user_id OR auth.uid() = friend_id);
CREATE POLICY "Users can add friends" ON friends FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can remove friends" ON friends FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Friend requests RLS
CREATE POLICY "Users can view own friend requests" ON friend_requests FOR SELECT TO authenticated USING (auth.uid() = from_user_id OR auth.uid() = to_user_id);
CREATE POLICY "Users can send friend requests" ON friend_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = from_user_id);
CREATE POLICY "Users can update received requests" ON friend_requests FOR UPDATE TO authenticated USING (auth.uid() = to_user_id);
CREATE POLICY "Users can cancel pending requests" ON friend_requests FOR DELETE TO authenticated USING (auth.uid() = from_user_id AND status = 'pending');

-- Typing indicators RLS
CREATE POLICY "Users can view typing in their channels" ON typing_indicators FOR SELECT TO authenticated USING (
  channel_id IN (SELECT channel_id FROM channel_members WHERE user_id = auth.uid())
  OR target_user_id = auth.uid()
);
CREATE POLICY "Users can insert own typing" ON typing_indicators FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own typing" ON typing_indicators FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own typing" ON typing_indicators FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Triggers for channel_messages and channels updated_at
CREATE OR REPLACE FUNCTION update_channel_message_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_channel_messages_updated_at ON channel_messages;
CREATE TRIGGER trg_update_channel_messages_updated_at BEFORE UPDATE ON channel_messages FOR EACH ROW EXECUTE FUNCTION update_channel_message_updated_at();

CREATE OR REPLACE FUNCTION update_channel_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_channels_updated_at ON channels;
CREATE TRIGGER trg_update_channels_updated_at BEFORE UPDATE ON channels FOR EACH ROW EXECUTE FUNCTION update_channel_updated_at();

-- Seed a default "general" channel
INSERT INTO channels (name, description, is_private, created_by, member_count)
SELECT 'general', 'General discussion for everyone', false, auth.uid(), 1
WHERE NOT EXISTS (SELECT 1 FROM channels WHERE name = 'general');

-- Auto-join all verified users to general channel
DO $$
DECLARE uid uuid;
BEGIN
  FOR uid IN SELECT id FROM auth.users LOOP
    INSERT INTO channel_members (channel_id, user_id, is_admin)
    SELECT id, uid, false FROM channels WHERE name = 'general'
    ON CONFLICT DO NOTHING;
  END LOOP;
END $$;
