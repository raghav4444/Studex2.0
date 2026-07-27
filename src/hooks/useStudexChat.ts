import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../components/AuthProvider';
import type { User } from '../types';

export interface StudexUser {
  _id: string;
  supabaseId: string;
  name: string;
  username: string;
  avatar: string;
  college: string;
  branch: string;
  year: number;
  isOnline: boolean;
  lastSeen?: Date;
  isVerified?: boolean;
  isFriend?: boolean;
  bio?: string;
  isAnonymous?: boolean;
  accessLevel?: string;
}

export interface StudexMessage {
  _id: string;
  text: string;
  senderId: string;
  recipientId?: string;
  type: string;
  imageUrl?: string;
  fileName?: string;
  reactions?: Record<string, Array<{ userId: string; emoji: string; username: string }>>;
  seenBy?: Array<{ userId: string; seenAt: Date }>;
  createdAt: Date;
  replyTo?: { messageId: string; text: string; senderName: string };
  sender?: StudexUser;
}

export interface StudexConversation {
  _id: string;
  partner: StudexUser;
  lastMessage?: {
    _id: string;
    text: string;
    senderId: string;
    type: string;
    imageUrl?: string;
    createdAt: Date;
    reactions?: any;
  };
  unreadCount: number;
}

export interface FriendRequest {
  _id: string;
  fromName: string;
  fromUsername: string;
  fromAvatar: string;
  fromCollege: string;
  createdAt: Date;
}

export interface TypingState {
  [partnerId: string]: { username: string; timeout?: ReturnType<typeof setTimeout> };
}

export interface StudexChannel {
  _id: string;
  name: string;
  description: string;
  isPrivate: boolean;
  createdBy: string;
  memberCount: number;
  isMember: boolean;
  members?: string[];
  admins?: string[];
  createdAt: Date;
}

export type ChannelMessage = StudexMessage & { channelId: string };

export interface ChannelTyping {
  [channelId: string]: { username: string };
}

export type ActiveView =
  | { type: 'dm'; conversation: StudexConversation }
  | { type: 'channel'; channel: StudexChannel }
  | null;

function mapProfileToUser(p: any): StudexUser {
  return {
    _id: p.id,
    supabaseId: p.user_id,
    name: p.name,
    username: p.username || p.email?.split('@')[0] || p.name.toLowerCase().replace(/\s+/g, ''),
    avatar: p.avatar_url || '',
    college: p.college,
    branch: p.branch,
    year: p.year,
    isOnline: p.is_online || false,
    lastSeen: p.last_seen ? new Date(p.last_seen) : undefined,
    isVerified: p.is_verified,
    bio: p.bio || '',
    isAnonymous: p.is_anonymous,
    accessLevel: p.access_level,
  };
}

export const useStudexChat = () => {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [currentUser, setCurrentUser] = useState<StudexUser | null>(null);
  const [conversations, setConversations] = useState<StudexConversation[]>([]);
  const [friends, setFriends] = useState<StudexUser[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<StudexUser[]>([]);
  const [messages, setMessages] = useState<Map<string, StudexMessage[]>>(new Map());
  const [activeConversation, setActiveConversation] = useState<StudexConversation | null>(null);
  const [typing, setTyping] = useState<TypingState>({});
  const [loading, setLoading] = useState(false);
  const [historyPage, setHistoryPage] = useState<Map<string, number>>(new Map());
  const [hasMoreHistory, setHasMoreHistory] = useState<Map<string, boolean>>(new Map());

  const [channels, setChannels] = useState<StudexChannel[]>([]);
  const [channelMessages, setChannelMessages] = useState<Map<string, ChannelMessage[]>>(new Map());
  const [activeView, setActiveView] = useState<ActiveView>(null);
  const [channelTyping, setChannelTyping] = useState<ChannelTyping>({});
  const [channelUnread, setChannelUnread] = useState<Map<string, number>>(new Map());

  const typingTimeouts = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const channelTypingTimeouts = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const isTypingRef = useRef(false);

  const supabaseId = user?.supabaseId || user?.id || '';
  const deviceId = useRef(localStorage.getItem('studex_device_id') || (() => {
    const id = `device_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem('studex_device_id', id);
    return id;
  })());

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await supabase.from('profiles').select('*').eq('user_id', supabaseId).maybeSingle();
      if (data) setCurrentUser(mapProfileToUser(data));
    } catch (e) {
      console.error('refreshProfile error', e);
    }
  }, [user, supabaseId]);

  const loadChannels = useCallback(async () => {
    if (!supabaseId) return;
    try {
      const { data: memberData } = await supabase.from('channel_members').select('channel_id').eq('user_id', supabaseId);
      const memberChannelIds = new Set((memberData || []).map((m: any) => m.channel_id));
      const { data: channelsData } = await supabase.from('channels').select('*').order('name');
      const mapped = (channelsData || []).map((c: any) => ({
        _id: c.id,
        name: c.name,
        description: c.description || '',
        isPrivate: c.is_private,
        createdBy: c.created_by,
        memberCount: c.member_count || 0,
        isMember: memberChannelIds.has(c.id),
        createdAt: new Date(c.created_at),
      }));
      setChannels(mapped);
      return mapped;
    } catch (e) {
      console.error('loadChannels error', e);
      return [];
    }
  }, [supabaseId]);

  const loadFriends = useCallback(async () => {
    if (!supabaseId) return;
    try {
      const { data } = await supabase.from('friends').select('*').or(`user_id.eq.${supabaseId},friend_id.eq.${supabaseId}`);
      const friendIds = (data || []).map((f: any) => f.user_id === supabaseId ? f.friend_id : f.user_id);
      if (friendIds.length === 0) {
        setFriends([]);
        return [];
      }
      const { data: profiles } = await supabase.from('profiles').select('*').in('user_id', friendIds);
      const mapped = (profiles || []).map(mapProfileToUser).map(u => ({ ...u, isFriend: true }));
      setFriends(mapped);
      return mapped;
    } catch (e) {
      console.error('loadFriends error', e);
      return [];
    }
  }, [supabaseId]);

  const loadFriendRequests = useCallback(async () => {
    if (!supabaseId) return;
    try {
      const { data } = await supabase.from('friend_requests').select('*').eq('to_user_id', supabaseId).eq('status', 'pending').order('created_at', { ascending: false });
      const mapped = (data || []).map((r: any) => ({
        _id: r.id,
        fromName: r.from_user_name || 'User',
        fromUsername: r.from_user_username || '',
        fromAvatar: r.from_user_avatar || '',
        fromCollege: '',
        createdAt: new Date(r.created_at),
      }));
      setFriendRequests(mapped);
      return mapped;
    } catch (e) {
      console.error('loadFriendRequests error', e);
      return [];
    }
  }, [supabaseId]);

  const loadOnlineUsers = useCallback(async () => {
    if (!supabaseId) return;
    try {
      const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const { data } = await supabase.from('profiles').select('*').or(`is_online.eq.true,last_seen.gte.${fiveMinAgo}`).neq('user_id', supabaseId);
      const mapped = (data || []).map(mapProfileToUser);
      setOnlineUsers(mapped);
      return mapped;
    } catch (e) {
      console.error('loadOnlineUsers error', e);
      return [];
    }
  }, [supabaseId]);

  const fetchConversations = useCallback(async () => {
    if (!user || !supabaseId) return;
    setLoading(true);
    try {
      const { data: participantData } = await supabase.from('conversation_participants').select('conversation_id, last_read_at').eq('user_id', supabaseId);
      const formattedConversations: StudexConversation[] = [];
      if (participantData && participantData.length > 0) {
        const conversationMap = new Map<string, any>();
        for (const participant of participantData) {
          const conversationId = participant.conversation_id;
          if (!conversationMap.has(conversationId)) {
            const { data: allParticipants } = await supabase.from('conversation_participants').select('user_id').eq('conversation_id', conversationId);
            const participants: StudexUser[] = [];
            if (allParticipants) {
              const otherUserIds = allParticipants.filter((p: any) => p.user_id !== supabaseId).map((p: any) => p.user_id);
              if (otherUserIds.length > 0) {
                const { data: profileDataArray } = await supabase.from('profiles').select('*').in('user_id', otherUserIds);
                for (const pd of profileDataArray || []) {
                  participants.push(mapProfileToUser(pd));
                }
              }
            }
            const { data: lastMessageData } = await supabase.from('messages').select('id, sender_id, content, message_type, file_name, created_at').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(1);
            let lastMessage: any = null;
            if (lastMessageData && lastMessageData.length > 0) {
              const msg = lastMessageData[0];
              const { data: senderProfileData } = await supabase.from('profiles').select('*').eq('user_id', msg.sender_id).maybeSingle();
              const sender = senderProfileData ? mapProfileToUser(senderProfileData) : undefined;
              lastMessage = {
                _id: msg.id,
                text: msg.content,
                senderId: msg.sender_id,
                type: msg.message_type,
                imageUrl: undefined,
                createdAt: new Date(msg.created_at),
                reactions: undefined,
                sender,
              };
            }
            const partner = participants[0];
            if (!partner) continue;
            conversationMap.set(conversationId, {
              _id: conversationId,
              partner,
              lastMessage,
              unreadCount: 0,
            });
          }
        }
        formattedConversations.push(...conversationMap.values());
      }
      setConversations(formattedConversations);
    } catch (err) {
      console.error('fetchConversations error', err);
    } finally {
      setLoading(false);
    }
  }, [user, supabaseId]);

  const fetchConversationParticipants = useCallback(async (conversationId: string) => {
    if (!supabaseId) return [];
    try {
      const { data: participantsData } = await supabase.from('conversation_participants').select('user_id').eq('conversation_id', conversationId);
      if (!participantsData || participantsData.length === 0) return [];
      const userIds = participantsData.map((p: any) => p.user_id);
      const { data: profileDataArray } = await supabase.from('profiles').select('*').in('user_id', userIds);
      return (profileDataArray || []).map(mapProfileToUser);
    } catch (err) {
      console.error('fetchConversationParticipants error', err);
      return [];
    }
  }, [supabaseId]);

  const startConversation = useCallback(async (otherUserId: string) => {
    if (!supabaseId) return null;
    try {
      const { data: existingConv } = await supabase.from('conversation_participants').select('conversation_id').eq('user_id', supabaseId);
      let existingConversationId: string | null = null;
      if (existingConv && existingConv.length > 0) {
        for (const conv of existingConv) {
          const { data: otherParticipant } = await supabase.from('conversation_participants').select('user_id').eq('conversation_id', conv.conversation_id).eq('user_id', otherUserId).maybeSingle();
          if (otherParticipant) {
            existingConversationId = conv.conversation_id;
            break;
          }
        }
      }
      if (existingConversationId) return existingConversationId;
      const { data: newConversation, error } = await supabase.from('conversations').insert({}).select().single();
      if (error || !newConversation) throw error || new Error('Failed to create conversation');
      await supabase.from('conversation_participants').insert([
        { conversation_id: newConversation.id, user_id: supabaseId },
        { conversation_id: newConversation.id, user_id: otherUserId },
      ]);
      return newConversation.id;
    } catch (err) {
      console.error('startConversation error', err);
      return null;
    }
  }, [supabaseId]);

  const sendMessage = useCallback(async (conversationId: string, content: string, type: string = 'text', imageUrl?: string, replyTo?: any) => {
    if (!user || !supabaseId) return;
    try {
      const { data, error } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        sender_id: supabaseId,
        content,
        message_type: type,
        file_url: imageUrl || null,
        file_name: replyTo?.fileName || null,
      }).select().single();
      if (error) throw error;
      const sender = currentUser || { id: user.id, name: user.name, username: user.username, email: user.email, college: user.college, branch: user.branch, year: user.year, bio: user.bio || '', isVerified: user.isVerified, isAnonymous: user.isAnonymous, avatar: user.avatar || '', skills: [], achievements: [], joinedAt: new Date(), lastActive: new Date() } as any;
      const newMessage: StudexMessage = {
        _id: data.id,
        text: data.content,
        senderId: supabaseId,
        recipientId: undefined,
        type: data.message_type,
        imageUrl: data.file_url || undefined,
        fileName: data.file_name || undefined,
        seenBy: [],
        createdAt: new Date(data.created_at),
        replyTo: replyTo || undefined,
        sender: {
          _id: sender._id || sender.id,
          supabaseId: sender.supabaseId || supabaseId,
          name: sender.name,
          username: sender.username,
          avatar: sender.avatar || '',
          college: sender.college,
          branch: sender.branch,
          year: sender.year,
          isOnline: true,
          lastSeen: new Date(),
          isVerified: sender.isVerified,
          bio: sender.bio,
          isAnonymous: sender.isAnonymous,
          accessLevel: sender.accessLevel,
        },
      };
      setMessages(prev => {
        const updated = new Map(prev);
        const key = conversationId;
        const existing = updated.get(key) || [];
        updated.set(key, [...existing, newMessage]);
        return updated;
      });
    } catch (err) {
      console.error('sendMessage error', err);
    }
  }, [user, supabaseId, currentUser]);

  const fetchMessages = useCallback(async (conversationId: string) => {
    if (!supabaseId) return;
    setLoading(true);
    try {
      const { data: messageData } = await supabase.from('messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: true });
      const senderIds = Array.from(new Set((messageData || []).map((m: any) => m.sender_id)));
      const { data: senderProfiles } = senderIds.length > 0 ? await supabase.from('profiles').select('*').in('user_id', senderIds) : { data: [] };
      const profileMap = new Map((senderProfiles || []).map((p: any) => [p.user_id, p]));
      const formattedMessages: StudexMessage[] = (messageData || []).map((msg: any) => {
        const senderProfile = profileMap.get(msg.sender_id);
        const sender = senderProfile ? mapProfileToUser(senderProfile) : {
          _id: msg.sender_id, supabaseId: msg.sender_id, name: 'Unknown', username: '', avatar: '', college: '', branch: '', year: 0, isOnline: false,
        };
        return {
          _id: msg.id,
          text: msg.content,
          senderId: msg.sender_id,
          recipientId: undefined,
          type: msg.message_type,
          imageUrl: msg.file_url || undefined,
          fileName: msg.file_name || undefined,
          seenBy: [],
          createdAt: new Date(msg.created_at),
          replyTo: msg.reply_to_message_id ? { messageId: msg.reply_to_message_id, text: '', senderName: '' } : undefined,
          sender,
        };
      });
      setMessages(prev => {
        const updated = new Map(prev);
        updated.set(conversationId, formattedMessages);
        return updated;
      });
      setHistoryPage(prev => new Map(prev).set(conversationId, 1));
    } catch (err) {
      console.error('fetchMessages error', err);
    } finally {
      setLoading(false);
    }
  }, [supabaseId]);

  const markMessagesAsRead = useCallback(async (conversationId: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('messages').update({ is_read: true }).eq('conversation_id', conversationId).neq('sender_id', supabaseId);
    } catch (err) {
      console.error('markMessagesAsRead error', err);
    }
  }, [supabaseId]);

  const startOrSelectConversation = useCallback(async (partner: StudexUser) => {
    if (!supabaseId) return;
    let existing = conversations.find(c => (c.partner.supabaseId || c.partner._id) === (partner.supabaseId || partner._id));
    if (existing) {
      setActiveConversation(existing);
      setActiveView({ type: 'dm', conversation: existing });
      const key = partner.supabaseId || partner._id;
      const existingMessages = messages.get(key);
      if (!existingMessages || existingMessages.length === 0) {
        await fetchMessages(existing._id);
      }
      return;
    }
    const partnerId = partner.supabaseId || partner._id;
    const convId = await startConversation(partnerId);
    if (convId) {
      const newConv: StudexConversation = {
        _id: convId,
        partner,
        unreadCount: 0,
      };
      setConversations(prev => [newConv, ...prev]);
      setActiveConversation(newConv);
      setActiveView({ type: 'dm', conversation: newConv });
      await fetchMessages(convId);
    }
  }, [conversations, supabaseId, startConversation, fetchMessages, messages]);

  const sendChannelMessage = useCallback(async (channelId: string, text: string, type: string = 'text', imageUrl?: string, replyTo?: any) => {
    if (!user || !supabaseId) return;
    try {
      const { data, error } = await supabase.from('channel_messages').insert({
        channel_id: channelId,
        sender_id: supabaseId,
        content: text,
        message_type: type,
        file_url: imageUrl || null,
        reply_to_message_id: replyTo?.messageId || null,
      }).select().single();
      if (error) throw error;
      const sender = currentUser || {
        _id: user.id, supabaseId: user.id || supabaseId, name: user.name, username: user.username, avatar: user.avatar || '',
        college: user.college, branch: user.branch, year: user.year, isOnline: true, lastSeen: new Date(), isVerified: user.isVerified,
        bio: user.bio, isAnonymous: user.isAnonymous, accessLevel: user.accessLevel,
      } as any;
      const msg: ChannelMessage = {
        _id: data.id,
        text: data.content,
        senderId: supabaseId,
        recipientId: undefined,
        type: data.message_type,
        imageUrl: data.file_url || undefined,
        fileName: data.file_name || undefined,
        seenBy: [],
        createdAt: new Date(data.created_at),
        channelId,
        sender: {
          _id: sender._id || sender.id,
          supabaseId: sender.supabaseId || supabaseId,
          name: sender.name,
          username: sender.username,
          avatar: sender.avatar || '',
          college: sender.college,
          branch: sender.branch,
          year: sender.year,
          isOnline: true,
          lastSeen: new Date(),
          isVerified: sender.isVerified,
          bio: sender.bio,
          isAnonymous: sender.isAnonymous,
          accessLevel: sender.accessLevel,
        },
      };
      setChannelMessages(prev => {
        const updated = new Map(prev);
        const existing = updated.get(channelId) || [];
        updated.set(channelId, [...existing, msg]);
        return updated;
      });
      setChannels(prev => prev.map(ch => ch._id === channelId ? { ...ch, memberCount: ch.memberCount + 1 } : ch));
    } catch (err) {
      console.error('sendChannelMessage error', err);
    }
  }, [user, supabaseId, currentUser]);

  const loadHistory = useCallback(async (partnerId: string, page: number = 1) => {
    if (!supabaseId) return;
    setLoading(true);
    try {
      const conv = conversations.find(c => (c.partner.supabaseId || c.partner._id) === partnerId);
      if (!conv) {
        setLoading(false);
        return;
      }
      const conversationId = conv._id;
      const pageSize = 50;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const { data: messageData } = await supabase.from('messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: false }).range(from, to);
      const senderIds = Array.from(new Set((messageData || []).map((m: any) => m.sender_id)));
      const { data: senderProfiles } = senderIds.length > 0 ? await supabase.from('profiles').select('*').in('user_id', senderIds) : { data: [] };
      const profileMap = new Map((senderProfiles || []).map((p: any) => [p.user_id, p]));
      const formattedMessages: StudexMessage[] = (messageData || []).reverse().map((msg: any) => {
        const senderProfile = profileMap.get(msg.sender_id);
        const sender = senderProfile ? mapProfileToUser(senderProfile) : {
          _id: msg.sender_id, supabaseId: msg.sender_id, name: 'Unknown', username: '', avatar: '', college: '', branch: '', year: 0, isOnline: false,
        };
        return {
          _id: msg.id,
          text: msg.content,
          senderId: msg.sender_id,
          recipientId: undefined,
          type: msg.message_type,
          imageUrl: msg.file_url || undefined,
          fileName: msg.file_name || undefined,
          seenBy: [],
          createdAt: new Date(msg.created_at),
          replyTo: msg.reply_to_message_id ? { messageId: msg.reply_to_message_id, text: '', senderName: '' } : undefined,
          sender,
        };
      });
      setMessages(prev => {
        const updated = new Map(prev);
        if (page === 1) {
          updated.set(conversationId, formattedMessages);
        } else {
          const existing = updated.get(conversationId) || [];
          updated.set(conversationId, [...formattedMessages, ...existing]);
        }
        return updated;
      });
      setHistoryPage(prev => new Map(prev).set(conversationId, page));
      setHasMoreHistory(prev => new Map(prev).set(conversationId, (messageData?.length || 0) >= pageSize));
    } catch (err) {
      console.error('loadHistory error', err);
    } finally {
      setLoading(false);
    }
  }, [conversations, supabaseId]);

  const markRead = useCallback(async (partnerId: string, messageIds?: string[]) => {
    if (!supabaseId) return;
    try {
      const conv = conversations.find(c => (c.partner.supabaseId || c.partner._id) === partnerId);
      if (conv) {
        await supabase.from('messages').update({ is_read: true }).eq('conversation_id', conv._id).neq('sender_id', supabaseId);
      }
    } catch (err) {
      console.error('markRead error', err);
    }
  }, [conversations, supabaseId]);

  const reactToMessage = useCallback(async (messageId: string, emoji: string, action: 'add' | 'remove' = 'add') => {
    if (!supabaseId) return;
    try {
      if (action === 'add') {
        await supabase.from('message_reactions').insert({ message_id: messageId, user_id: supabaseId, emoji });
      } else {
        await supabase.from('message_reactions').delete().eq('message_id', messageId).eq('user_id', supabaseId).eq('emoji', emoji);
      }
      setMessages(prev => {
        const updated = new Map(prev);
        for (const [key, msgs] of updated) {
          updated.set(key, msgs.map(m => {
            if (m._id !== messageId) return m;
            const reactions = { ...(m.reactions || {}) };
            if (action === 'add') {
              reactions[emoji] = reactions[emoji] || [];
              reactions[emoji] = [...reactions[emoji], { userId: supabaseId, emoji, username: currentUser?.username || 'You' }];
            } else {
              reactions[emoji] = (reactions[emoji] || []).filter((r: any) => r.userId !== supabaseId);
              if (reactions[emoji].length === 0) delete reactions[emoji];
            }
            return { ...m, reactions };
          }));
        }
        return updated;
      });
    } catch (err) {
      console.error('reactToMessage error', err);
    }
  }, [supabaseId, currentUser]);

  const deleteMessage = useCallback(async (messageId: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('messages').update({ is_deleted: true }).eq('id', messageId).eq('sender_id', supabaseId);
      setMessages(prev => {
        const updated = new Map(prev);
        for (const [key, msgs] of updated) {
          updated.set(key, msgs.map(m => m._id === messageId ? { ...m, text: 'This message was deleted', type: 'system' } : m));
        }
        return updated;
      });
    } catch (err) {
      console.error('deleteMessage error', err);
    }
  }, [supabaseId]);

  const sendTypingIndicator = useCallback(async (recipientId: string, _username: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('typing_indicators').insert({
        user_id: supabaseId,
        target_user_id: recipientId,
        username: _username,
        created_at: new Date().toISOString(),
      });
    } catch {
      // typing indicators are optional; ignore errors
    }
  }, [supabaseId]);

  const sendChannelTyping = useCallback(async (_username: string, channelId: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('typing_indicators').insert({
        user_id: supabaseId,
        channel_id: channelId,
        username: _username,
        created_at: new Date().toISOString(),
      });
    } catch {
      // typing indicators are optional; ignore errors
    }
  }, [supabaseId]);

  const stopTyping = useCallback(async (recipientId: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('typing_indicators').delete().eq('user_id', supabaseId).eq('target_user_id', recipientId);
    } catch {
      // ignore typing indicator cleanup errors
    }
  }, [supabaseId]);

  const stopChannelTyping = useCallback(async (channelId: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('typing_indicators').delete().eq('user_id', supabaseId).eq('channel_id', channelId);
    } catch {
      // ignore typing indicator cleanup errors
    }
  }, [supabaseId]);

  const sendFriendRequestFn = useCallback(async (recipientId: string) => {
    if (!supabaseId || !currentUser) return;
    try {
      await supabase.from('friend_requests').insert({
        from_user_id: supabaseId,
        to_user_id: recipientId,
        status: 'pending',
        from_user_name: currentUser.name,
        from_user_username: currentUser.username,
        from_user_avatar: currentUser.avatar || '',
      });
    } catch (err) {
      console.error('sendFriendRequest error', err);
    }
  }, [supabaseId, currentUser]);

  const acceptFriendRequest = useCallback(async (requesterId: string, requesterObj?: any) => {
    if (!supabaseId) return;
    try {
      await supabase.from('friend_requests').update({ status: 'accepted' }).eq('from_user_id', requesterId).eq('to_user_id', supabaseId);
      await supabase.from('friends').insert([
        { user_id: supabaseId, friend_id: requesterId },
        { user_id: requesterId, friend_id: supabaseId },
      ]).onConflict('user_id,friend_id', { ignore: true });
      setFriends(prev => {
        if (prev.some(f => f.supabaseId === requesterId)) return prev;
        const newFriend: StudexUser = requesterObj || {
          _id: requesterId, supabaseId: requesterId, name: 'User', username: '', avatar: '', college: '', branch: '', year: 0, isOnline: false,
        };
        return [{ ...newFriend, isFriend: true }, ...prev];
      });
      setFriendRequests(prev => prev.filter(r => r.fromUsername !== requesterObj?.username));
    } catch (err) {
      console.error('acceptFriendRequest error', err);
    }
  }, [supabaseId]);

  const rejectFriendRequest = useCallback(async (requesterId: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('friend_requests').delete().eq('from_user_id', requesterId).eq('to_user_id', supabaseId);
      setFriendRequests(prev => prev.filter(r => (r as any).fromUsername !== requesterId));
    } catch (err) {
      console.error('rejectFriendRequest error', err);
    }
  }, [supabaseId]);

  const unfriend = useCallback(async (friendId: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('friends').delete().or(`user_id.eq.${supabaseId},friend_id.eq.${supabaseId}`).or(`user_id.eq.${friendId},friend_id.eq.${friendId}`);
      setFriends(prev => prev.filter(f => f.supabaseId !== friendId && f._id !== friendId));
      setConversations(prev => prev.filter(c => c.partner.supabaseId !== friendId && c.partner._id !== friendId));
      if (activeConversation && (activeConversation.partner.supabaseId === friendId || activeConversation.partner._id === friendId)) {
        setActiveConversation(null);
        setActiveView(null);
      }
    } catch (err) {
      console.error('unfriend error', err);
    }
  }, [supabaseId, activeConversation]);

  const createChannel = useCallback(async (name: string, description?: string, isPrivate?: boolean) => {
    if (!supabaseId) return null;
    try {
      const { data, error } = await supabase.from('channels').insert({
        name,
        description: description || '',
        is_private: isPrivate || false,
        created_by: supabaseId,
        member_count: 1,
      }).select().single();
      if (error || !data) throw error || new Error('Failed to create channel');
      await supabase.from('channel_members').insert({
        channel_id: data.id,
        user_id: supabaseId,
        is_admin: true,
      });
      const newChannel: StudexChannel = {
        _id: data.id,
        name: data.name,
        description: data.description,
        isPrivate: data.is_private,
        createdBy: data.created_by,
        memberCount: 1,
        isMember: true,
        createdAt: new Date(data.created_at),
      };
      setChannels(prev => [newChannel, ...prev]);
      return newChannel;
    } catch (err) {
      console.error('createChannel error', err);
      return null;
    }
  }, [supabaseId]);

  const selectChannel = useCallback(async (channel: StudexChannel) => {
    if (activeView?.type === 'channel' && activeView.channel._id === channel._id) return;
    setLoading(true);
    try {
      await supabase.from('channel_members').upsert({ channel_id: channel._id, user_id: supabaseId, last_seen_at: new Date().toISOString() }, { onConflict: 'channel_id,user_id' });
      const { data: messageData } = await supabase.from('channel_messages').select('*').eq('channel_id', channel._id).order('created_at', { ascending: true }).limit(100);
      const senderIds = Array.from(new Set((messageData || []).map((m: any) => m.sender_id)));
      const { data: senderProfiles } = senderIds.length > 0 ? await supabase.from('profiles').select('*').in('user_id', senderIds) : { data: [] };
      const profileMap = new Map((senderProfiles || []).map((p: any) => [p.user_id, p]));
      const msgs: ChannelMessage[] = (messageData || []).map((msg: any) => {
        const senderProfile = profileMap.get(msg.sender_id);
        const sender = senderProfile ? mapProfileToUser(senderProfile) : {
          _id: msg.sender_id, supabaseId: msg.sender_id, name: 'Unknown', username: '', avatar: '', college: '', branch: '', year: 0, isOnline: false,
        };
        return {
          _id: msg.id,
          text: msg.content,
          senderId: msg.sender_id,
          recipientId: undefined,
          type: msg.message_type,
          imageUrl: msg.file_url || undefined,
          fileName: msg.file_name || undefined,
          seenBy: [],
          createdAt: new Date(msg.created_at),
          channelId: channel._id,
          sender,
        };
      });
      setChannelMessages(prev => {
        const updated = new Map(prev);
        updated.set(channel._id, msgs);
        return updated;
      });
      setActiveView({ type: 'channel', channel: { ...channel, isMember: true } });
      setChannelUnread(prev => { const n = new Map(prev); n.delete(channel._id); return n; });
    } catch (err) {
      console.error('selectChannel error', err);
    } finally {
      setLoading(false);
    }
  }, [activeView, supabaseId]);

  const loadMoreChannelHistory = useCallback(async (channelId: string, page: number) => {
    try {
      const pageSize = 50;
      const current = channelMessages.get(channelId) || [];
      const from = current.length + (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const { data: messageData } = await supabase.from('channel_messages').select('*').eq('channel_id', channelId).order('created_at', { ascending: false }).range(from, to);
      const senderIds = Array.from(new Set((messageData || []).map((m: any) => m.sender_id)));
      const { data: senderProfiles } = senderIds.length > 0 ? await supabase.from('profiles').select('*').in('user_id', senderIds) : { data: [] };
      const profileMap = new Map((senderProfiles || []).map((p: any) => [p.user_id, p]));
      const msgs: ChannelMessage[] = (messageData || []).reverse().map((msg: any) => {
        const senderProfile = profileMap.get(msg.sender_id);
        const sender = senderProfile ? mapProfileToUser(senderProfile) : {
          _id: msg.sender_id, supabaseId: msg.sender_id, name: 'Unknown', username: '', avatar: '', college: '', branch: '', year: 0, isOnline: false,
        };
        return {
          _id: msg.id,
          text: msg.content,
          senderId: msg.sender_id,
          recipientId: undefined,
          type: msg.message_type,
          imageUrl: msg.file_url || undefined,
          fileName: msg.file_name || undefined,
          seenBy: [],
          createdAt: new Date(msg.created_at),
          channelId,
          sender,
        };
      });
      setChannelMessages(prev => {
        const updated = new Map(prev);
        const existing = updated.get(channelId) || [];
        updated.set(channelId, [...msgs, ...existing]);
        return updated;
      });
      setHistoryPage(prev => new Map(prev).set(channelId, page));
    } catch (err) {
      console.error('loadMoreChannelHistory error', err);
    }
  }, [channelMessages, supabaseId]);

  const reactToChannelMessage = useCallback(async (messageId: string, emoji: string, action: 'add' | 'remove' = 'add') => {
    if (!supabaseId) return;
    try {
      if (action === 'add') {
        await supabase.from('message_reactions').insert({ channel_message_id: messageId, user_id: supabaseId, emoji });
      } else {
        await supabase.from('message_reactions').delete().eq('channel_message_id', messageId).eq('user_id', supabaseId).eq('emoji', emoji);
      }
      setChannelMessages(prev => {
        const updated = new Map(prev);
        for (const [cid, msgs] of updated) {
          updated.set(cid, msgs.map(m => {
            if (m._id !== messageId) return m;
            const reactions = { ...(m.reactions || {}) };
            if (action === 'add') {
              reactions[emoji] = reactions[emoji] || [];
              reactions[emoji] = [...reactions[emoji], { userId: supabaseId, emoji, username: currentUser?.username || 'You' }];
            } else {
              reactions[emoji] = (reactions[emoji] || []).filter((r: any) => r.userId !== supabaseId);
              if (reactions[emoji].length === 0) delete reactions[emoji];
            }
            return { ...m, reactions };
          }));
        }
        return updated;
      });
    } catch (err) {
      console.error('reactToChannelMessage error', err);
    }
  }, [supabaseId, currentUser]);

  const addChannelToList = useCallback((channel: StudexChannel) => {
    setChannels(prev => {
      if (prev.some(c => c._id === channel._id)) return prev;
      return [{ ...channel, isMember: true }, ...prev];
    });
  }, []);

  const joinChannelById = useCallback(async (channelId: string) => {
    if (!supabaseId) return;
    try {
      await supabase.from('channel_members').upsert({ channel_id: channelId, user_id: supabaseId, last_seen_at: new Date().toISOString() }, { onConflict: 'channel_id,user_id' });
      setChannels(prev => prev.map(ch => ch._id === channelId ? { ...ch, isMember: true, memberCount: ch.memberCount + 1 } : ch));
    } catch (err) {
      console.error('joinChannelById error', err);
    }
  }, [supabaseId]);

  const leaveChannelView = useCallback(() => {
    if (activeView?.type === 'channel') {
      stopChannelTyping(activeView.channel._id);
    }
    setActiveView(null);
  }, [activeView, stopChannelTyping]);

  const refreshConversations = useCallback(async () => {
    await fetchConversations();
    await loadFriends();
    await loadFriendRequests();
    await loadOnlineUsers();
  }, [fetchConversations, loadFriends, loadFriendRequests, loadOnlineUsers]);

  // ── Initial Load ──────────────────────────────────────
  useEffect(() => {
    if (!user || !supabaseId) return;
    let mounted = true;
    const init = async () => {
      setConnected(true);
      await Promise.all([
        refreshProfile(),
        fetchConversations(),
        loadChannels(),
        loadFriends(),
        loadFriendRequests(),
        loadOnlineUsers(),
      ]);
    };
    init();
    return () => { mounted = false; };
  }, [user, supabaseId]);

  // ── Real-time Subscriptions ───────────────────────────
  useEffect(() => {
    if (!supabaseId) return;

    const messagesChannel = supabase
      .channel(`messages-${supabaseId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=neq.null` }, async (payload) => {
        const msg: any = payload.new;
        const conv = conversations.find(c => c._id === msg.conversation_id);
        if (!conv) return;
        const { data: senderProfile } = await supabase.from('profiles').select('*').eq('user_id', msg.sender_id).maybeSingle();
        const sender = senderProfile ? mapProfileToUser(senderProfile) : undefined;
        const newMessage: StudexMessage = {
          _id: msg.id,
          text: msg.content,
          senderId: msg.sender_id,
          recipientId: undefined,
          type: msg.message_type,
          imageUrl: msg.file_url || undefined,
          fileName: msg.file_name || undefined,
          seenBy: [],
          createdAt: new Date(msg.created_at),
          replyTo: msg.reply_to_message_id ? { messageId: msg.reply_to_message_id, text: '', senderName: '' } : undefined,
          sender,
        };
        setMessages(prev => {
          const updated = new Map(prev);
          const existing = updated.get(msg.conversation_id) || [];
          if (existing.some(m => m._id === newMessage._id)) return prev;
          updated.set(msg.conversation_id, [...existing, newMessage]);
          return updated;
        });
        setConversations(prev => prev.map(c => c._id === msg.conversation_id ? { ...c, lastMessage: { _id: msg.id, text: msg.content, senderId: msg.sender_id, type: msg.message_type, imageUrl: msg.file_url, createdAt: new Date(msg.created_at) } } : c));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        const p: any = payload.new;
        if (p.user_id === supabaseId) refreshProfile();
      })
      .subscribe();

    const channelMessagesChannel = supabase
      .channel(`channel-messages-${supabaseId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'channel_messages' }, async (payload) => {
        const msg: any = payload.new;
        const { data: senderProfile } = await supabase.from('profiles').select('*').eq('user_id', msg.sender_id).maybeSingle();
        const sender = senderProfile ? mapProfileToUser(senderProfile) : undefined;
        const channelMsg: ChannelMessage = {
          _id: msg.id,
          text: msg.content,
          senderId: msg.sender_id,
          recipientId: undefined,
          type: msg.message_type,
          imageUrl: msg.file_url || undefined,
          fileName: msg.file_name || undefined,
          seenBy: [],
          createdAt: new Date(msg.created_at),
          channelId: msg.channel_id,
          sender,
        };
        setChannelMessages(prev => {
          const updated = new Map(prev);
          const existing = updated.get(msg.channel_id) || [];
          if (existing.some(m => m._id === channelMsg._id)) return prev;
          updated.set(msg.channel_id, [...existing, channelMsg]);
          return updated;
        });
        setActiveView(prev => {
          if (prev?.type === 'channel' && prev.channel._id === msg.channel_id) return prev;
          setChannelUnread(u => { const n = new Map(u); n.set(msg.channel_id, (n.get(msg.channel_id) || 0) + 1); return n; });
          return prev;
        });
      })
      .subscribe();

    const typingChannel = supabase
      .channel(`typing-${supabaseId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'typing_indicators', filter: `target_user_id=eq.${supabaseId}` }, (payload) => {
        const t: any = payload.new;
        if (t.user_id === supabaseId) return;
        const existing = typingTimeouts.current.get(t.user_id);
        if (existing) clearTimeout(existing);
        setTyping(prev => ({ ...prev, [t.user_id]: { username: t.username } }));
        typingTimeouts.current.set(t.user_id, setTimeout(() => {
          setTyping(prev => { const n = { ...prev }; delete n[t.user_id]; return n; });
        }, 3000));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'typing_indicators', filter: `channel_id=neq.null` }, (payload) => {
        const t: any = payload.new;
        const ch = activeView?.type === 'channel' ? activeView.channel._id : null;
        if (!ch || t.channel_id !== ch) return;
        if (t.user_id === supabaseId) return;
        const existing = channelTypingTimeouts.current.get(t.channel_id);
        if (existing) clearTimeout(existing);
        setChannelTyping(prev => ({ ...prev, [t.channel_id]: { username: t.username } }));
        channelTypingTimeouts.current.set(t.channel_id, setTimeout(() => {
          setChannelTyping(prev => { const n = { ...prev }; delete n[t.channel_id]; return n; });
        }, 3000));
      })
      .subscribe();

    const friendRequestsChannel = supabase
      .channel(`friend-requests-${supabaseId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friend_requests', filter: `to_user_id=eq.${supabaseId}` }, (payload) => {
        const r: any = payload.new;
        setFriendRequests(prev => {
          if (prev.some(fr => (fr as any)._id === r.id)) return prev;
          return [{
            _id: r.id,
            fromName: r.from_user_name || 'User',
            fromUsername: r.from_user_username || '',
            fromAvatar: r.from_user_avatar || '',
            fromCollege: '',
            createdAt: new Date(r.created_at),
          }, ...prev];
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'friend_requests', filter: `to_user_id=eq.${supabaseId}` }, (payload) => {
        const r: any = payload.new;
        if (r.status === 'accepted') {
          setFriendRequests(prev => prev.filter(fr => (fr as any)._id !== r.id));
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(messagesChannel);
      supabase.removeChannel(channelMessagesChannel);
      supabase.removeChannel(typingChannel);
      supabase.removeChannel(friendRequestsChannel);
    };
  }, [supabaseId, conversations, activeView, refreshProfile]);

  // ── Periodic online status refresh ────────────────────
  useEffect(() => {
    if (!supabaseId) return;
    const interval = setInterval(async () => {
      try {
        await supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('user_id', supabaseId);
      } catch {
        // ignore profile update errors when the column/trigger is not yet available
      }
      try {
        await loadOnlineUsers();
      } catch {
        // ignore online users load errors
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [supabaseId, loadOnlineUsers]);

  return {
    connected,
    currentUser,
    loading,
    conversations,
    friends,
    friendRequests,
    onlineUsers,
    messages,
    activeConversation,
    typing,
    historyPage,
    hasMoreHistory: Object.fromEntries(hasMoreHistory),
    setActiveConversation,
    channels,
    channelMessages,
    activeView,
    channelTyping,
    channelUnread,
    setActiveView,
    sendMessage,
    loadHistory,
    markRead,
    reactToMessage,
    deleteMessage,
    sendTypingIndicator,
    startOrSelectConversation,
    sendFriendRequest: sendFriendRequestFn,
    acceptFriendRequest,
    rejectFriendRequest,
    unfriend,
    refreshConversations,
    fetchConversations,
    fetchConversationParticipants,
    startConversation,
    fetchMessages,
    markMessagesAsRead,
    addChannelToList,
    selectChannel,
    sendChannelMessage,
    sendChannelTyping,
    reactToChannelMessage,
    loadMoreChannelHistory,
    createChannel,
    joinChannelById,
    leaveChannelView,
    stopTyping,
    stopChannelTyping,
  };
};
