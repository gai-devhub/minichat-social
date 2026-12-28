import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './context';
import { useWorkspace } from './socialStore';
import { realtime } from '../services/realtime';
import { sendMessage } from '../services/chats';

export type CallType = 'voice' | 'video';

export interface ActiveCall {
  id: string;
  type: CallType;
  callerName: string;
  callerHandle: string;
  callerAvatarUrl: string;
  conversationId?: string;
  teamName?: string;
  teamUsername?: string;
  teamAvatarUrl?: string;
  status: 'ringing' | 'connected';
  durationSeconds: number;
  isMuted: boolean;
  isSpeaker: boolean;
  isVideoOff: boolean;
  isIncoming: boolean;
}

export interface IncomingCall {
  id: string;
  type: CallType;
  callerName: string;
  callerHandle: string;
  callerAvatarUrl: string;
  conversationId?: string;
  teamName?: string;
  teamUsername?: string;
  teamAvatarUrl?: string;
}

export interface VideoSwitchRequest {
  requesterName: string;
  requesterHandle: string;
  requesterAvatarUrl: string;
  conversationId?: string;
}

export interface StartCallParams {
  type: CallType;
  callerName: string;
  callerHandle?: string;
  callerAvatarUrl?: string;
  conversationId?: string;
  teamName?: string;
  teamUsername?: string;
  teamAvatarUrl?: string;
}

interface CallContextValue {
  call: ActiveCall | null;
  incomingCall: IncomingCall | null;
  videoSwitchRequest: VideoSwitchRequest | null;
  isVideoSwitchPending: boolean;
  isMinimized: boolean;
  callNotice: string | null;
  startCall: (params: StartCallParams) => void;
  acceptCall: () => void;
  declineCall: () => void;
  endCall: () => void;
  minimizeCall: () => void;
  expandCall: () => void;
  toggleMute: () => void;
  toggleSpeaker: () => void;
  toggleVideo: () => void;
  requestVideoSwitch: () => void;
  acceptVideoSwitch: () => void;
  declineVideoSwitch: () => void;
}

const CallContext = createContext<CallContextValue | null>(null);

function formatCallDurationText(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function CallProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { conversations, refreshConversations } = useWorkspace();

  const [call, setCall] = useState<ActiveCall | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [videoSwitchRequest, setVideoSwitchRequest] = useState<VideoSwitchRequest | null>(null);
  const [isVideoSwitchPending, setIsVideoSwitchPending] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [callNotice, setCallNotice] = useState<string | null>(null);

  const callRef = useRef<ActiveCall | null>(null);
  callRef.current = call;
  const loggedCallIdsRef = useRef<Set<string>>(new Set());

  const logCall = useCallback(async (conversationId: string, type: CallType, durationSeconds: number) => {
    try {
      const label = type === 'video' ? 'Video call' : 'Voice call';
      const text = durationSeconds > 0
        ? `${label} · ${formatCallDurationText(durationSeconds)}`
        : `${label} · Missed`;
      await sendMessage(conversationId, {
        text,
        media_type: type === 'video' ? 'video_call' : 'voice_call',
        call_duration: durationSeconds,
        call_status: durationSeconds > 0 ? 'connected' : 'missed',
      });
      await refreshConversations();
    } catch {
      // Non-fatal if call log fails
    }
  }, [refreshConversations]);

  useEffect(() => {
    if (!call || call.status !== 'connected') return;
    const timer = window.setInterval(() => {
      setCall((prev) => (prev ? { ...prev, durationSeconds: prev.durationSeconds + 1 } : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [call?.status, call?.id]);

  // Auto-end outgoing call if unanswered after 45 seconds
  useEffect(() => {
    if (!call || call.status !== 'ringing') return;

    const ringingCallId = call.id;
    const timer = window.setTimeout(() => {
      const current = callRef.current;
      if (!current || current.id !== ringingCallId || current.status !== 'ringing') return;

      realtime.send({
        type: 'call_end',
        call_id: current.id,
        conversation_id: current.conversationId,
        target_id: current.callerHandle || current.callerName,
        duration_seconds: 0,
        reason: 'no_answer',
      });

      if (
        current.conversationId &&
        !current.isIncoming &&
        !loggedCallIdsRef.current.has(current.id)
      ) {
        loggedCallIdsRef.current.add(current.id);
        void logCall(current.conversationId, current.type, 0);
      }

      callRef.current = null;
      setCall(null);
      setIncomingCall(null);
      setVideoSwitchRequest(null);
      setIsVideoSwitchPending(false);
      setIsMinimized(false);
      setCallNotice('No answer.');
    }, 45_000);

    return () => window.clearTimeout(timer);
  }, [call?.id, call?.status, logCall]);

  // Safety-net: auto-dismiss incoming call if unanswered after 45 seconds
  useEffect(() => {
    if (!incomingCall) return;

    const ringingIncomingId = incomingCall.id;
    const timer = window.setTimeout(() => {
      setIncomingCall((prev) => (prev?.id === ringingIncomingId ? null : prev));
    }, 47_000);

    return () => window.clearTimeout(timer);
  }, [incomingCall?.id]);

  useEffect(() => {
    if (!callNotice) return;
    const timer = window.setTimeout(() => setCallNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [callNotice]);

  useEffect(() => {
    const isSameUser = (payload: Record<string, unknown>) => {
      const myId = user?.id ? String(user.id) : '';
      const myUname = (user?.username || '').toLowerCase().replace(/^@/, '');
      const senderUname = String(payload.sender_username || '').toLowerCase().replace(/^@/, '');
      const senderId = String(payload.sender_id || '');
      return Boolean((senderId && myId && senderId === myId) || (senderUname && myUname && senderUname === myUname));
    };

    return realtime.subscribe((event) => {
      if (event.type === 'call_rejected') {
        callRef.current = null;
        setCall(null);
        setIncomingCall(null);
        setIsMinimized(false);
        setCallNotice(event.reason || 'Call could not be connected.');
        return;
      }

      if (event.type !== 'unknown') return;
      const data = event.payload;
      const eventType = String(data.type || '');

      if (eventType === 'call_offer' || eventType === 'incoming_call') {
        if (isSameUser(data)) return;
        const senderUname = String(data.sender_username || '');
        setIncomingCall({
          id: String(data.call_id || Date.now()),
          type: data.call_type === 'video' ? 'video' : 'voice',
          callerName: String(data.sender_name || data.caller_name || 'Caller'),
          callerHandle: senderUname ? `@${senderUname.replace(/^@/, '')}` : String(data.caller_handle || '@user'),
          callerAvatarUrl: String(data.sender_avatar || data.caller_avatar || ''),
          conversationId: data.conversation_id ? String(data.conversation_id) : undefined,
          teamName: data.team_name ? String(data.team_name) : undefined,
          teamUsername: data.team_username ? String(data.team_username) : undefined,
          teamAvatarUrl: data.team_avatar ? String(data.team_avatar) : undefined,
        });
      } else if (eventType === 'call_answer' || eventType === 'call_accepted') {
        setCall((prev) => (prev ? { ...prev, status: 'connected' } : null));
      } else if (eventType === 'call_decline' || eventType === 'call_end' || eventType === 'call_ended') {
        const activeCall = callRef.current;
        if (
          activeCall?.conversationId &&
          !activeCall.isIncoming &&
          !loggedCallIdsRef.current.has(activeCall.id)
        ) {
          loggedCallIdsRef.current.add(activeCall.id);
          void logCall(activeCall.conversationId, activeCall.type, activeCall.durationSeconds || 0);
        }
        callRef.current = null;
        setCall(null);
        setIncomingCall(null);
        setVideoSwitchRequest(null);
        setIsVideoSwitchPending(false);
        setIsMinimized(false);
        if (eventType === 'call_decline') {
          setCallNotice('Call declined.');
        }
      } else if (eventType === 'video_switch_request') {
        if (isSameUser(data)) return;
        const senderUname = String(data.sender_username || '');
        setVideoSwitchRequest({
          requesterName: String(data.sender_name || data.caller_name || 'Participant'),
          requesterHandle: senderUname ? `@${senderUname.replace(/^@/, '')}` : '@user',
          requesterAvatarUrl: String(data.sender_avatar || data.caller_avatar || ''),
          conversationId: data.conversation_id ? String(data.conversation_id) : undefined,
        });
      } else if (eventType === 'video_switch_accepted') {
        setCall((prev) => (prev ? { ...prev, type: 'video' } : null));
        setVideoSwitchRequest(null);
        setIsVideoSwitchPending(false);
        setIsMinimized(false);
      } else if (eventType === 'video_switch_declined') {
        if (isSameUser(data)) {
          setVideoSwitchRequest(null);
          return;
        }
        setIsVideoSwitchPending(false);
        setCallNotice('Video switch declined.');
      }
    });
  }, [user?.id, user?.username, logCall]);

  const startCall = useCallback((params: StartCallParams) => {
    const targetConv = params.conversationId
      ? conversations.find((c) => c.id === params.conversationId)
      : conversations.find(
          (c) =>
            c.name.toLowerCase() === params.callerName.toLowerCase() ||
            (c.username && params.callerHandle && c.username.toLowerCase() === params.callerHandle.toLowerCase()),
        );

    const targetConvId = targetConv?.id || params.conversationId;
    const callId = String(Date.now());

    setCall({
      id: callId,
      type: params.type,
      callerName: params.callerName,
      callerHandle: params.callerHandle || `@${params.callerName.toLowerCase().replace(/\s+/g, '.')}`,
      callerAvatarUrl: params.callerAvatarUrl || '',
      conversationId: targetConvId,
      teamName: params.teamName,
      teamUsername: params.teamUsername,
      teamAvatarUrl: params.teamAvatarUrl,
      status: 'ringing',
      durationSeconds: 0,
      isMuted: false,
      isSpeaker: params.type === 'video',
      isVideoOff: false,
      isIncoming: false,
    });
    setIsMinimized(false);

    realtime.send({
      type: 'call_offer',
      call_id: callId,
      call_type: params.type,
      conversation_id: targetConvId,
      caller_name: user?.full_name || user?.username || 'User',
      caller_handle: user?.username ? `@${user.username}` : '@user',
      caller_avatar: user?.avatar_url,
      team_name: params.teamName,
      team_username: params.teamUsername,
      team_avatar: params.teamAvatarUrl,
      target_id: targetConv?.username || params.callerHandle || params.callerName,
      target_handle: params.callerHandle,
      target_name: params.callerName,
    });
  }, [conversations, user]);

  const acceptCall = useCallback(() => {
    if (!incomingCall) return;
    setCall({
      id: incomingCall.id,
      type: incomingCall.type,
      callerName: incomingCall.callerName,
      callerHandle: incomingCall.callerHandle,
      callerAvatarUrl: incomingCall.callerAvatarUrl,
      conversationId: incomingCall.conversationId,
      teamName: incomingCall.teamName,
      teamUsername: incomingCall.teamUsername,
      teamAvatarUrl: incomingCall.teamAvatarUrl,
      status: 'connected',
      durationSeconds: 0,
      isMuted: false,
      isSpeaker: incomingCall.type === 'video',
      isVideoOff: false,
      isIncoming: true,
    });
    setIncomingCall(null);
    setIsMinimized(false);

    realtime.send({
      type: 'call_answer',
      call_id: incomingCall.id,
      conversation_id: incomingCall.conversationId,
      target_id: incomingCall.callerHandle,
    });
  }, [incomingCall]);

  const declineCall = useCallback(() => {
    if (!incomingCall) return;
    realtime.send({
      type: 'call_decline',
      call_id: incomingCall.id,
      conversation_id: incomingCall.conversationId,
      target_id: incomingCall.callerHandle,
    });
    setIncomingCall(null);
  }, [incomingCall]);

  const endCall = useCallback(() => {
    if (call) {
      realtime.send({
        type: 'call_end',
        call_id: call.id,
        conversation_id: call.conversationId,
        target_id: call.callerHandle || call.callerName,
        duration_seconds: call.durationSeconds,
      });

      if (call.conversationId && !call.isIncoming && !loggedCallIdsRef.current.has(call.id)) {
        loggedCallIdsRef.current.add(call.id);
        void logCall(call.conversationId, call.type, call.durationSeconds);
      }
    }
    callRef.current = null;
    setCall(null);
    setIncomingCall(null);
    setVideoSwitchRequest(null);
    setIsVideoSwitchPending(false);
    setIsMinimized(false);
  }, [call, logCall]);

  const minimizeCall = useCallback(() => setIsMinimized(true), []);
  const expandCall = useCallback(() => setIsMinimized(false), []);
  const toggleMute = useCallback(() => setCall((prev) => (prev ? { ...prev, isMuted: !prev.isMuted } : null)), []);
  const toggleSpeaker = useCallback(() => setCall((prev) => (prev ? { ...prev, isSpeaker: !prev.isSpeaker } : null)), []);
  const toggleVideo = useCallback(() => setCall((prev) => (prev ? { ...prev, isVideoOff: !prev.isVideoOff } : null)), []);

  const requestVideoSwitch = useCallback(() => {
    if (!call || call.type === 'video' || isVideoSwitchPending) return;
    setIsVideoSwitchPending(true);
    realtime.send({
      type: 'video_switch_request',
      call_id: call.id,
      conversation_id: call.conversationId,
      target_id: call.callerHandle || call.callerName,
    });
  }, [call, isVideoSwitchPending]);

  const acceptVideoSwitch = useCallback(() => {
    if (!call) return;
    setCall((prev) => (prev ? { ...prev, type: 'video' } : null));
    setVideoSwitchRequest(null);
    realtime.send({
      type: 'video_switch_accepted',
      call_id: call.id,
      conversation_id: call.conversationId,
      target_id: call.callerHandle || call.callerName,
    });
  }, [call]);

  const declineVideoSwitch = useCallback(() => {
    if (!call) return;
    setVideoSwitchRequest(null);
    realtime.send({
      type: 'video_switch_declined',
      call_id: call.id,
      conversation_id: call.conversationId,
      target_id: call.callerHandle || call.callerName,
    });
  }, [call]);

  return (
    <CallContext.Provider
      value={{
        call,
        incomingCall,
        videoSwitchRequest,
        isVideoSwitchPending,
        isMinimized,
        callNotice,
        startCall,
        acceptCall,
        declineCall,
        endCall,
        minimizeCall,
        expandCall,
        toggleMute,
        toggleSpeaker,
        toggleVideo,
        requestVideoSwitch,
        acceptVideoSwitch,
        declineVideoSwitch,
      }}
    >
      {children}
    </CallContext.Provider>
  );
}

export function useCall(): CallContextValue {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error('useCall must be used inside CallProvider');
  return ctx;
}
