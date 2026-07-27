import { io, Socket } from 'socket.io-client';

type ServerToClientEvents = {
  'users:online': (users: any[]) => void;
  'conversations:update': (conversations: any[]) => void;
  'dm:new': (message: any) => void;
  'dm:confirm': (message: any) => void;
  'typing': (data: { supabaseId: string; username: string }) => void;
  'typing:stop': (data: { supabaseId: string }) => void;
  'message:seen': (data: { messages: string[]; seenBy: string }) => void;
  'message:react': (data: { messageId: string; reactions: any; emoji: string }) => void;
  'message:delete': (data: { messageId: string }) => void;
  'friend:request': (data: any) => void;
  'friend:accepted': (data: any) => void;
  'friend:rejected': (data: { requesterId: string }) => void;
  'friend:unfriended': (data: { friendId: string }) => void;
  'channel:created': (channel: any) => void;
  'channel:deleted': (data: { channelId: string }) => void;
  'channel:joined': (data: { channelId: string; memberCount: number }) => void;
  'channel:message': (message: any) => void;
  'channel:typing': (data: { supabaseId: string; username: string; channelId: string }) => void;
  'channel:typing:stop': (data: { supabaseId: string; channelId: string }) => void;
  'channel:react': (data: { messageId: string; reactions: any; emoji: string }) => void;
};

type ClientToServerEvents = {
  'user:join': (data: { supabaseId: string; deviceId: string }, cb?: (res: any) => void) => void;
  'user:list': (data: { supabaseId: string }, cb?: (res: any) => void) => void;
  'dm:send': (data: { supabaseId: string; recipientId: string; text: string; type?: string; imageUrl?: string; replyTo?: any }, cb?: any) => void;
  'dm:load': (data: { supabaseId: string; partnerId: string; page?: number }, cb?: any) => void;
  'dm:start': (data: { supabaseId: string; partnerId: string }, cb?: any) => void;
  'typing': (data: { supabaseId: string; recipientId: string; username: string }) => void;
  'typing:stop': (data: { supabaseId: string; recipientId: string }) => void;
  'message:seen': (data: { supabaseId: string; partnerId: string; messageIds?: string[] }) => void;
  'message:react': (data: { supabaseId: string; messageId: string; emoji: string; action?: string }, cb?: any) => void;
  'message:delete': (data: { supabaseId: string; messageId: string }, cb?: any) => void;
  'friend:request': (data: { supabaseId: string; recipientId: string; username: string; avatar: string }, cb?: any) => void;
  'friend:accept': (data: { supabaseId: string; requesterId: string; requesterObj: any }, cb?: any) => void;
  'friend:reject': (data: { supabaseId: string; requesterId: string }, cb?: any) => void;
  'friend:unfriend': (data: { supabaseId: string; friendId: string }, cb?: any) => void;
  'friend:list': (data: { supabaseId: string }, cb?: any) => void;
  'conversations:refresh': (data: { supabaseId: string }, cb?: any) => void;
  'channel:join': (data: { supabaseId: string; channelId: string }, cb?: any) => void;
  'channel:leave': (data: { supabaseId: string; channelId: string }) => void;
  'channel:send': (data: { supabaseId: string; channelId: string; text: string; type?: string; imageUrl?: string; replyTo?: any }, cb?: any) => void;
  'channel:load': (data: { channelId: string; page?: number }, cb?: any) => void;
  'channel:typing': (data: { supabaseId: string; username: string; channelId: string }) => void;
  'channel:typing:stop': (data: { supabaseId: string; channelId: string }) => void;
  'channel:react': (data: { supabaseId: string; messageId: string; emoji: string; action?: string }, cb?: any) => void;
  'channel:seen': (data: { supabaseId: string; channelId: string }) => void;
};

class SocketService {
  private socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
  private serverUrl: string = '';
  private eventHandlers: Map<string, Set<Function>> = new Map();

  constructor() {
  }

  private getServerUrl() {
    if (!this.serverUrl) {
      this.serverUrl = 'http://localhost:3001';
    }
    return this.serverUrl;
  }

  connect() {
    if (this.socket?.connected) return this.socket;
    const url = this.getServerUrl();
    this.socket = io(url, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 10,
      timeout: 10000,
    });
    console.log('[Socket] Connecting to:', url);
    this.socket.on('connect', () => console.log('🔌 Studex Socket connected:', this.socket?.id));
    this.socket.on('disconnect', () => console.log('🔌 Studex Socket disconnected'));
    this.socket.on('connect_error', (err) => console.error('🔌 Socket connection error:', err.message, '| URL:', url));
    const events = [
      'users:online', 'dm:new', 'dm:confirm',
      'typing', 'typing:stop', 'message:seen', 'message:react',
      'message:delete', 'friend:request', 'friend:accepted',
      'friend:rejected', 'friend:unfriended', 'conversations:update',
      'channel:created', 'channel:deleted', 'channel:joined',
      'channel:message', 'channel:typing', 'channel:typing:stop', 'channel:react',
    ];
    for (const evt of events) {
      (this.socket as any).on(evt, (..._args: any[]) => {
        this.emit(evt, ..._args);
      });
    }
    return this.socket;
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
  }

  get socketId() { return this.socket?.id; }

  join(supabaseId: string, deviceId: string) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }

  sendDM(data: any) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }

  loadHistory(supabaseId: string, partnerId: string, page: number = 1) {
    return new Promise<any>((resolve) => resolve({ messages: [], hasMore: false }));
  }

  startDM(supabaseId: string, partnerId: string) {
    return new Promise<any>((resolve) => resolve({ status: 'ok', conversation: { _id: partnerId, partner: { supabaseId: partnerId, _id: partnerId }, unreadCount: 0 } }));
  }

  markSeen(supabaseId: string, partnerId: string, messageIds?: string[]) {}

  react(supabaseId: string, messageId: string, emoji: string, action: 'add' | 'remove' = 'add') {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }

  deleteMessage(supabaseId: string, messageId: string) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }

  sendTyping(supabaseId: string, recipientId: string, username: string) {}
  stopTyping(supabaseId: string, recipientId: string) {}

  sendFriendRequest(supabaseId: string, recipientId: string, username: string, avatar: string) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }
  acceptFriend(supabaseId: string, requesterId: string, requesterObj?: any) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }
  rejectFriend(supabaseId: string, requesterId: string) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }
  unfriend(supabaseId: string, friendId: string) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }
  refreshConversations(supabaseId: string) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }

  joinChannel(supabaseId: string, channelId: string) {
    return new Promise<any>((resolve) => resolve({ status: 'ok', channel: null, messages: [] }));
  }
  leaveChannel(supabaseId: string, channelId: string) {}
  sendChannelMessage(data: any) {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }
  loadChannelHistory(channelId: string, page: number = 1) {
    return new Promise<any>((resolve) => resolve({ messages: [] }));
  }
  sendChannelTyping(_supabaseId: string, _username: string, _channelId: string) {}
  stopChannelTyping(_supabaseId: string, _channelId: string) {}
  reactChannelMessage(_supabaseId: string, _messageId: string, _emoji: string, _action: 'add' | 'remove' = 'add') {
    return new Promise<any>((resolve) => resolve({ status: 'ok' }));
  }
  markChannelSeen(_supabaseId: string, _channelId: string) {}

  createChannelREST(data: any) {
    return Promise.resolve({ channel: null });
  }
  listChannelsREST(supabaseId?: string) {
    return Promise.resolve({ channels: [] });
  }
  joinChannelREST(channelId: string, supabaseId: string) {
    return Promise.resolve({ status: 'ok' });
  }
  deleteChannelREST(channelId: string, supabaseId: string) {
    return Promise.resolve({ status: 'ok' });
  }

  on(event: string, handler: (...args: unknown[]) => void) {
    if (!this.eventHandlers.has(event)) this.eventHandlers.set(event, new Set());
    this.eventHandlers.get(event)!.add(handler);
    return () => this.eventHandlers.get(event)?.delete(handler);
  }
  off(event: string, handler: (...args: unknown[]) => void) {
    this.eventHandlers.get(event)?.delete(handler);
  }
  private emit(event: string, ...args: unknown[]) {
    this.eventHandlers.get(event)?.forEach((h: (...args: unknown[]) => void) => h(...args));
  }

  async uploadFile(file: File): Promise<{ url: string; filename: string }> {
    return { url: '', filename: file.name };
  }
  async upsertUser(data: any) {
    return { status: 'ok' };
  }
  async searchGifs(query: string) {
    return { results: [] };
  }
}

export const socketService = new SocketService();
export default socketService;
