import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { Alert } from 'react-native';
import { useChat } from '@/context/chat-context';
import { useAuth } from '@/context/auth-context';

export const MAX_GROUP_CALL_PARTICIPANTS = 300;

export interface CallParticipant {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string;
  isMuted: boolean;
  isVideoOff: boolean;
  isSpeaking: boolean;
  handRaised: boolean;
  role: 'host' | 'speaker' | 'listener';
  status: 'joined' | 'ringing';
  isSelf?: boolean;
  joinedAt?: number;
}

export interface ActiveCall {
  id: string;
  type: 'voice' | 'video';
  callerName: string;
  callerHandle: string;
  callerAvatarUrl: string;
  conversationId?: string;
  teamName?: string;
  teamUsername?: string;
  teamAvatarUrl?: string;
  status: 'ringing' | 'connecting' | 'connected';
  durationSeconds: number;
  isMuted: boolean;
  isSpeaker: boolean;
  isVideoOff?: boolean;
  isBluetooth?: boolean;
  isIncoming?: boolean;
  isGroup: boolean;
  participants: CallParticipant[];
  pinnedParticipantId: string | null;
  viewMode: 'grid' | 'speaker';
  handRaised: boolean;
  maxParticipants: number;
}

export interface IncomingCall {
  id: string;
  type: 'voice' | 'video';
  callerName: string;
  callerHandle: string;
  callerAvatarUrl: string;
  conversationId?: string;
  teamName?: string;
  teamUsername?: string;
  teamAvatarUrl?: string;
}

export interface StartCallParams {
  type: 'voice' | 'video';
  callerName: string;
  callerHandle?: string;
  callerAvatarUrl?: string;
  conversationId?: string;
  teamName?: string;
  teamUsername?: string;
  teamAvatarUrl?: string;
}

export interface VideoSwitchRequest {
  requesterName: string;
  requesterHandle?: string;
  requesterAvatarUrl?: string;
  conversationId?: string;
}

interface CallContextType {
  call: ActiveCall | null;
  incomingCall: IncomingCall | null;
  videoSwitchRequest: VideoSwitchRequest | null;
  isVideoSwitchPending: boolean;
  videoSwitchDeclinedNotice: string | null;
  isMinimized: boolean;
  startCall: (params: StartCallParams) => void;
  acceptCall: () => void;
  declineCall: () => void;
  minimizeCall: () => void;
  expandCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleSpeaker: () => void;
  toggleVideo: () => void;
  toggleBluetooth: () => void;
  toggleHandRaise: () => void;
  pinParticipant: (participantId: string | null) => void;
  setViewMode: (mode: 'grid' | 'speaker') => void;
  muteAllParticipants: () => void;
  switchToVideo: () => void;
  switchToVoice: () => void;
  requestSwitchToVideo: () => void;
  acceptVideoSwitch: () => void;
  declineVideoSwitch: () => void;
  clearVideoSwitchDeclinedNotice: () => void;
}

const CallContext = createContext<CallContextType | null>(null);

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const {
    conversations,
    logCall,
    registerCallListener,
    sendWebSocketMessage,
  } = useChat();

  const [call, setCall] = useState<ActiveCall | null>(null);
  const callRef = useRef<ActiveCall | null>(call);
  const loggedCallIdsRef = useRef<Set<string>>(new Set());
  callRef.current = call;
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [videoSwitchRequest, setVideoSwitchRequest] = useState<VideoSwitchRequest | null>(null);
  const [isVideoSwitchPending, setIsVideoSwitchPending] = useState(false);
  const [videoSwitchDeclinedNotice, setVideoSwitchDeclinedNotice] = useState<string | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);

  // 1. Listen for real-time incoming Call Signaling from backend WebSocket
  useEffect(() => {
    if (!registerCallListener) return;

    const unregister = registerCallListener((data: any) => {
      try {
        console.log('📞 Received Call Event from backend:', data.type, data);

        if (data.type === 'call_rejected') {
          if (callRef.current?.id === String(data.call_id)) {
            callRef.current = null;
            setCall(null);
            setIsMinimized(false);
          }
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          Alert.alert('Call not sent', data.reason || 'This call could not be delivered.');
          return;
        }

        // 1. Incoming Call Offer from peer
        if (data.type === 'call_offer' || data.type === 'incoming_call') {
          const myId = user?.id ? String(user.id) : '';
          const myUname = (user?.username || '').toLowerCase().replace(/^@/, '');
          const senderUname = String(data.sender_username || '').toLowerCase().replace(/^@/, '');
          const senderId = String(data.sender_id || '');

          const isMe =
            (senderId && myId && senderId === myId) ||
            (senderUname && myUname && senderUname === myUname);

          if (isMe) return;

          setIncomingCall({
            id: String(data.call_id || Date.now()),
            type: data.call_type === 'video' ? 'video' : 'voice',
            callerName: data.sender_name || data.caller_name || 'Caller',
            callerHandle: data.sender_username ? `@${data.sender_username.replace(/^@/, '')}` : (data.caller_handle || '@user'),
            callerAvatarUrl: data.sender_avatar || data.caller_avatar || '',
            conversationId: data.conversation_id,
            teamName: data.team_name || undefined,
            teamUsername: data.team_username || undefined,
            teamAvatarUrl: data.team_avatar || undefined,
          });

          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }

        // 2. Peer Answered Call
        else if (data.type === 'call_answer' || data.type === 'call_accepted') {
          setCall((prev) => {
            if (!prev) return null;
            const myId = user?.id ? String(user.id) : 'self';
            const serverList: CallParticipant[] = Array.isArray(data.participants)
              ? data.participants.slice(0, MAX_GROUP_CALL_PARTICIPANTS).map((p: any) => ({
                  id: String(p.id),
                  name: String(p.name || 'Member'),
                  handle: String(p.handle || '@user'),
                  avatarUrl: String(p.avatarUrl || p.avatar_url || ''),
                  isMuted: Boolean(p.isMuted),
                  isVideoOff: Boolean(p.isVideoOff),
                  isSpeaking: Boolean(p.isSpeaking),
                  handRaised: Boolean(p.handRaised),
                  role: p.role === 'host' ? 'host' : p.role === 'listener' ? 'listener' : 'speaker',
                  status: 'joined',
                  isSelf: String(p.id) === myId,
                  joinedAt: typeof p.joinedAt === 'number' ? p.joinedAt : Date.now(),
                }))
              : [];

            let nextParticipants = prev.participants;
            if (prev.isGroup) {
              if (serverList.length > 0) {
                const byId = new Map(prev.participants.map((p) => [p.id, p]));
                for (const sp of serverList) {
                  byId.set(sp.id, { ...byId.get(sp.id), ...sp, status: 'joined' });
                }
                nextParticipants = Array.from(byId.values()).slice(0, MAX_GROUP_CALL_PARTICIPANTS);
              } else if (data.sender_id) {
                const sid = String(data.sender_id);
                const exists = prev.participants.some((p) => p.id === sid);
                nextParticipants = exists
                  ? prev.participants.map((p) => (p.id === sid ? { ...p, status: 'joined' as const } : p))
                  : [
                      ...prev.participants,
                      {
                        id: sid,
                        name: String(data.sender_name || 'Member'),
                        handle: data.sender_username ? `@${String(data.sender_username).replace(/^@/, '')}` : '@member',
                        avatarUrl: String(data.sender_avatar || ''),
                        isMuted: false,
                        isVideoOff: prev.type !== 'video',
                        isSpeaking: false,
                        handRaised: false,
                        role: 'speaker' as const,
                        status: 'joined' as const,
                        joinedAt: Date.now(),
                      },
                    ].slice(0, MAX_GROUP_CALL_PARTICIPANTS);
              }
            }

            return {
              ...prev,
              status: 'connected',
              participants: nextParticipants,
            };
          });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }

        // 2b. Authoritative Group Participants Sync / State Update / Participant Left / Mute All
        else if (data.type === 'call_participants_sync' || data.type === 'call_participant_state' || data.type === 'call_participant_left' || data.type === 'call_mute_all') {
          const myId = user?.id ? String(user.id) : 'self';
          setCall((prev) => {
            if (!prev || !prev.isGroup) return prev;
            if (data.type === 'call_participant_left') {
              const leftId = String(data.sender_id || '');
              const remaining = prev.participants.filter((p) => p.id !== leftId);
              const nextPinned = prev.pinnedParticipantId === leftId ? null : prev.pinnedParticipantId;
              return { ...prev, participants: remaining, pinnedParticipantId: nextPinned };
            }
            if (data.type === 'call_mute_all') {
              const senderId = String(data.sender_id || '');
              const mutedSelf = senderId !== myId ? true : prev.isMuted;
              return {
                ...prev,
                isMuted: mutedSelf,
                participants: prev.participants.map((p) =>
                  p.id === senderId ? p : { ...p, isMuted: true },
                ),
              };
            }
            if (Array.isArray(data.participants)) {
              const serverById = new Map<string, CallParticipant>();
              for (const p of prev.participants) serverById.set(p.id, p);
              for (const raw of data.participants) {
                const pid = String(raw.id);
                const existing = serverById.get(pid);
                serverById.set(pid, {
                  id: pid,
                  name: String(raw.name || existing?.name || 'Member'),
                  handle: String(raw.handle || existing?.handle || '@user'),
                  avatarUrl: String(raw.avatarUrl || raw.avatar_url || existing?.avatarUrl || ''),
                  isMuted: Boolean(raw.isMuted),
                  isVideoOff: Boolean(raw.isVideoOff),
                  isSpeaking: Boolean(raw.isSpeaking),
                  handRaised: Boolean(raw.handRaised),
                  role: raw.role === 'host' ? 'host' : raw.role === 'listener' ? 'listener' : 'speaker',
                  status: 'joined',
                  isSelf: pid === myId,
                  joinedAt: typeof raw.joinedAt === 'number' ? raw.joinedAt : existing?.joinedAt,
                });
              }
              return {
                ...prev,
                participants: Array.from(serverById.values()).slice(0, MAX_GROUP_CALL_PARTICIPANTS),
              };
            }
            return prev;
          });
        }

        // 3. Peer Declined or Ended Call
        else if (data.type === 'call_decline' || data.type === 'call_end' || data.type === 'call_ended') {
          const activeCall = callRef.current;
          // Log once from the original caller. The recipient gets this same row
          // from the server, where it is rendered as an incoming call.
          if (
            activeCall?.conversationId &&
            !activeCall.isIncoming &&
            !loggedCallIdsRef.current.has(activeCall.id)
          ) {
            loggedCallIdsRef.current.add(activeCall.id);
            logCall(activeCall.conversationId, activeCall.type, activeCall.durationSeconds || 0);
          }
          callRef.current = null;
          setCall(null);
          setIncomingCall(null);
          setVideoSwitchRequest(null);
          setIsVideoSwitchPending(false);
          setVideoSwitchDeclinedNotice(null);
          setIsMinimized(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }

        // 4. Video Switch Request
        else if (data.type === 'video_switch_request') {
          const myId = user?.id ? String(user.id) : '';
          const myUname = (user?.username || '').toLowerCase().replace(/^@/, '');
          const senderUname = String(data.sender_username || '').toLowerCase().replace(/^@/, '');
          const senderId = String(data.sender_id || '');

          const isMe =
            (senderId && myId && senderId === myId) ||
            (senderUname && myUname && senderUname === myUname);

          if (isMe) return;

          setVideoSwitchRequest({
            requesterName: data.sender_name || data.caller_name || 'Participant',
            requesterHandle: data.sender_username ? `@${data.sender_username.replace(/^@/, '')}` : '@user',
            requesterAvatarUrl: data.sender_avatar || data.caller_avatar || '',
            conversationId: data.conversation_id,
          });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }

        // 5. Video Switch Accepted
        else if (data.type === 'video_switch_accepted') {
          setCall((prev) => (prev ? { ...prev, type: 'video' } : null));
          setVideoSwitchRequest(null);
          setIsVideoSwitchPending(false);
          setVideoSwitchDeclinedNotice(null);
          setIsMinimized(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }

        // 6. Video Switch Declined (Notify Requester only)
        else if (data.type === 'video_switch_declined') {
          const myId = user?.id ? String(user.id) : '';
          const myUname = (user?.username || '').toLowerCase().replace(/^@/, '');
          const senderUname = String(data.sender_username || '').toLowerCase().replace(/^@/, '');
          const senderId = String(data.sender_id || '');

          const isMe =
            (senderId && myId && senderId === myId) ||
            (senderUname && myUname && senderUname === myUname);

          // If this user was the one who declined, ignore
          if (isMe) {
            setVideoSwitchRequest(null);
            return;
          }

          const peerName = data.sender_name || data.caller_name || 'Participant';
          setVideoSwitchRequest(null);
          setIsVideoSwitchPending(false);
          setVideoSwitchDeclinedNotice(`${peerName} declined the video switch request`);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

          setTimeout(() => {
            setVideoSwitchDeclinedNotice((curr) =>
              curr && curr.includes(peerName) ? null : curr,
            );
          }, 4500);
        }
      } catch (err) {
        console.warn('Error processing call signaling event from backend:', err);
      }
    });

    return unregister;
  }, [registerCallListener, user?.id, user?.username, logCall]);

  // Duration timer when active call is connected
  useEffect(() => {
    if (!call || call.status !== 'connected') return;

    const interval = setInterval(() => {
      setCall((prev) => (prev ? { ...prev, durationSeconds: prev.durationSeconds + 1 } : null));
    }, 1000);

    return () => clearInterval(interval);
  }, [call?.status]);

  // Auto-end outgoing call if unanswered after 45 seconds
  useEffect(() => {
    if (!call || call.status !== 'ringing') return;

    const ringingCallId = call.id;
    const timer = setTimeout(() => {
      const current = callRef.current;
      if (!current || current.id !== ringingCallId || current.status !== 'ringing') return;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      sendWebSocketMessage({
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
        logCall(current.conversationId, current.type, 0);
      }

      callRef.current = null;
      setCall(null);
      setIncomingCall(null);
      setVideoSwitchRequest(null);
      setIsVideoSwitchPending(false);
      setIsMinimized(false);
    }, 45_000);

    return () => clearTimeout(timer);
  }, [call?.id, call?.status, logCall, sendWebSocketMessage]);

  // Safety-net: auto-dismiss incoming call if unanswered after 45 seconds
  useEffect(() => {
    if (!incomingCall) return;

    const ringingIncomingId = incomingCall.id;
    const timer = setTimeout(() => {
      setIncomingCall((prev) => (prev?.id === ringingIncomingId ? null : prev));
    }, 47_000);

    return () => clearTimeout(timer);
  }, [incomingCall?.id]);

  // Start outgoing call via backend WebSocket
  const startCall = (params: StartCallParams) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const targetConv =
      conversations.find((c) => c.id === params.conversationId) ||
      conversations.find(
        (c) =>
          c.name.toLowerCase() === params.callerName.toLowerCase() ||
          (c.username && params.callerHandle && c.username.toLowerCase() === params.callerHandle.toLowerCase())
      );

    const targetConvId = targetConv?.id || params.conversationId;
    const callId = String(Date.now());
    const isGroup = Boolean(targetConv?.isTeam || params.teamName);
    const myId = user?.id ? String(user.id) : 'self';
    const initialParticipants: CallParticipant[] = isGroup
      ? [
          {
            id: myId,
            name: user?.fullName || user?.username || 'You',
            handle: user?.username ? `@${user.username.replace(/^@/, '')}` : '@you',
            avatarUrl: user?.avatarUrl || '',
            isMuted: false,
            isVideoOff: params.type !== 'video',
            isSpeaking: false,
            handRaised: false,
            role: 'host',
            status: 'joined',
            isSelf: true,
            joinedAt: Date.now(),
          },
          ...(targetConv?.teamMembers || [])
            .filter((m) => String(m.id) !== myId && m.username?.toLowerCase() !== user?.username?.toLowerCase())
            .slice(0, MAX_GROUP_CALL_PARTICIPANTS - 1)
            .map((m) => ({
              id: String(m.id),
              name: m.name || m.username || 'Member',
              handle: m.username ? `@${m.username.replace(/^@/, '')}` : '@member',
              avatarUrl: m.avatarUrl || '',
              isMuted: true,
              isVideoOff: true,
              isSpeaking: false,
              handRaised: false,
              role: (m.role === 'admin' ? 'speaker' : 'listener') as 'speaker' | 'listener',
              status: 'ringing' as const,
            })),
        ]
      : [];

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
      isBluetooth: false,
      isIncoming: false,
      isGroup,
      participants: initialParticipants,
      pinnedParticipantId: null,
      viewMode: initialParticipants.length > 6 ? 'speaker' : 'grid',
      handRaised: false,
      maxParticipants: MAX_GROUP_CALL_PARTICIPANTS,
    });
    setIsMinimized(false);

    // Send call offer to backend
    sendWebSocketMessage({
      type: 'call_offer',
      call_id: callId,
      call_type: params.type,
      conversation_id: targetConvId,
      caller_name: user?.fullName || 'User',
      caller_handle: user?.username ? `@${user.username}` : '@user',
      caller_avatar: user?.avatarUrl,
      team_name: params.teamName,
      team_username: params.teamUsername,
      team_avatar: params.teamAvatarUrl,
      target_id: targetConv?.username || params.callerHandle || params.callerName,
      target_handle: params.callerHandle,
      target_name: params.callerName,
    });
  };

  // Accept incoming call via backend WebSocket
  const acceptCall = () => {
    if (!incomingCall) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const targetConv = incomingCall.conversationId
      ? conversations.find((c) => c.id === incomingCall.conversationId)
      : undefined;
    const isGroup = Boolean(targetConv?.isTeam || incomingCall.teamName);
    const myId = user?.id ? String(user.id) : 'self';
    const initialParticipants: CallParticipant[] = isGroup
      ? [
          {
            id: myId,
            name: user?.fullName || user?.username || 'You',
            handle: user?.username ? `@${user.username.replace(/^@/, '')}` : '@you',
            avatarUrl: user?.avatarUrl || '',
            isMuted: false,
            isVideoOff: incomingCall.type !== 'video',
            isSpeaking: false,
            handRaised: false,
            role: 'speaker',
            status: 'joined',
            isSelf: true,
            joinedAt: Date.now(),
          },
          {
            id: incomingCall.callerHandle || incomingCall.callerName,
            name: incomingCall.callerName,
            handle: incomingCall.callerHandle,
            avatarUrl: incomingCall.callerAvatarUrl,
            isMuted: false,
            isVideoOff: incomingCall.type !== 'video',
            isSpeaking: true,
            handRaised: false,
            role: 'host',
            status: 'joined',
            joinedAt: Date.now(),
          },
          ...(targetConv?.teamMembers || [])
            .filter(
              (m) =>
                String(m.id) !== myId &&
                m.username?.toLowerCase() !== user?.username?.toLowerCase() &&
                `@${(m.username || '').replace(/^@/, '').toLowerCase()}` !== incomingCall.callerHandle.toLowerCase(),
            )
            .slice(0, MAX_GROUP_CALL_PARTICIPANTS - 2)
            .map((m) => ({
              id: String(m.id),
              name: m.name || m.username || 'Member',
              handle: m.username ? `@${m.username.replace(/^@/, '')}` : '@member',
              avatarUrl: m.avatarUrl || '',
              isMuted: true,
              isVideoOff: true,
              isSpeaking: false,
              handRaised: false,
              role: 'listener' as const,
              status: 'ringing' as const,
            })),
        ]
      : [];

    const active: ActiveCall = {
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
      isBluetooth: false,
      isIncoming: true,
      isGroup,
      participants: initialParticipants,
      pinnedParticipantId: null,
      viewMode: initialParticipants.length > 6 ? 'speaker' : 'grid',
      handRaised: false,
      maxParticipants: MAX_GROUP_CALL_PARTICIPANTS,
    };

    setCall(active);
    setIncomingCall(null);
    setIsMinimized(false);

    // Notify backend and peer
    sendWebSocketMessage({
      type: 'call_answer',
      call_id: incomingCall.id,
      conversation_id: incomingCall.conversationId,
      target_id: incomingCall.callerHandle,
    });
  };

  // Decline incoming call via backend WebSocket
  const declineCall = () => {
    if (!incomingCall) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

    sendWebSocketMessage({
      type: 'call_decline',
      call_id: incomingCall.id,
      conversation_id: incomingCall.conversationId,
      target_id: incomingCall.callerHandle,
    });

    setIncomingCall(null);
  };

  const minimizeCall = () => {
    Haptics.selectionAsync();
    setIsMinimized(true);
  };

  const expandCall = () => {
    Haptics.selectionAsync();
    setIsMinimized(false);
  };

  const endCall = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    if (call) {
      sendWebSocketMessage({
        type: 'call_end',
        call_id: call.id,
        conversation_id: call.conversationId,
        target_id: call.callerHandle || call.callerName,
        duration_seconds: call.durationSeconds,
      });

      if (
        call.conversationId &&
        !call.isIncoming &&
        !loggedCallIdsRef.current.has(call.id)
      ) {
        loggedCallIdsRef.current.add(call.id);
        logCall(call.conversationId, call.type, call.durationSeconds);
      }
    }
    callRef.current = null;
    setCall(null);
    setIncomingCall(null);
    setVideoSwitchRequest(null);
    setIsVideoSwitchPending(false);
    setIsMinimized(false);
  };

  const toggleMute = () => {
    Haptics.selectionAsync();
    setCall((prev) => {
      if (!prev) return null;
      const nextMuted = !prev.isMuted;
      if (prev.isGroup) {
        sendWebSocketMessage({
          type: 'call_participant_state',
          call_id: prev.id,
          conversation_id: prev.conversationId,
          is_muted: nextMuted,
        });
      }
      return {
        ...prev,
        isMuted: nextMuted,
        participants: prev.participants.map((p) => (p.isSelf ? { ...p, isMuted: nextMuted } : p)),
      };
    });
  };

  const toggleSpeaker = () => {
    Haptics.selectionAsync();
    setCall((prev) => (prev ? { ...prev, isSpeaker: !prev.isSpeaker } : null));
  };

  const toggleVideo = () => {
    Haptics.selectionAsync();
    setCall((prev) => {
      if (!prev) return null;
      const nextVideoOff = !prev.isVideoOff;
      if (prev.isGroup) {
        sendWebSocketMessage({
          type: 'call_participant_state',
          call_id: prev.id,
          conversation_id: prev.conversationId,
          is_video_off: nextVideoOff,
        });
      }
      return {
        ...prev,
        isVideoOff: nextVideoOff,
        participants: prev.participants.map((p) => (p.isSelf ? { ...p, isVideoOff: nextVideoOff } : p)),
      };
    });
  };

  const toggleBluetooth = () => {
    Haptics.selectionAsync();
    setCall((prev) => (prev ? { ...prev, isBluetooth: !prev.isBluetooth } : null));
  };

  const toggleHandRaise = () => {
    Haptics.selectionAsync();
    setCall((prev) => {
      if (!prev) return null;
      const nextRaised = !prev.handRaised;
      if (prev.isGroup) {
        sendWebSocketMessage({
          type: 'call_participant_state',
          call_id: prev.id,
          conversation_id: prev.conversationId,
          hand_raised: nextRaised,
        });
      }
      return {
        ...prev,
        handRaised: nextRaised,
        participants: prev.participants.map((p) => (p.isSelf ? { ...p, handRaised: nextRaised } : p)),
      };
    });
  };

  const pinParticipant = (participantId: string | null) => {
    Haptics.selectionAsync();
    setCall((prev) => {
      if (!prev) return null;
      const nextPinned = prev.pinnedParticipantId === participantId ? null : participantId;
      return {
        ...prev,
        pinnedParticipantId: nextPinned,
        viewMode: nextPinned ? 'speaker' : prev.viewMode,
      };
    });
  };

  const setViewMode = (mode: 'grid' | 'speaker') => {
    Haptics.selectionAsync();
    setCall((prev) => (prev ? { ...prev, viewMode: mode } : null));
  };

  const muteAllParticipants = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setCall((prev) => {
      if (!prev || !prev.isGroup) return prev;
      sendWebSocketMessage({
        type: 'call_mute_all',
        call_id: prev.id,
        conversation_id: prev.conversationId,
      });
      return {
        ...prev,
        participants: prev.participants.map((p) => (p.isSelf ? p : { ...p, isMuted: true })),
      };
    });
  };

  const switchToVideo = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCall((prev) => (prev ? { ...prev, type: 'video' } : null));
    setIsMinimized(false);
  };

  const switchToVoice = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCall((prev) => (prev ? { ...prev, type: 'voice' } : null));
    setIsMinimized(false);
  };

  const requestSwitchToVideo = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!call) return;

    setIsVideoSwitchPending(true);

    sendWebSocketMessage({
      type: 'video_switch_request',
      call_id: call.id,
      conversation_id: call.conversationId,
      sender_id: user?.id,
      sender_username: user?.username,
      sender_name: user?.fullName || user?.username,
      sender_avatar: user?.avatarUrl,
      target_id: call.callerHandle,
    });
  };

  const acceptVideoSwitch = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCall((prev) => (prev ? { ...prev, type: 'video' } : null));
    setVideoSwitchRequest(null);
    setIsVideoSwitchPending(false);
    setIsMinimized(false);

    if (call) {
      sendWebSocketMessage({
        type: 'video_switch_accepted',
        call_id: call.id,
        conversation_id: call.conversationId,
        sender_id: user?.id,
        target_id: call.callerHandle,
      });
    }
  };

  const declineVideoSwitch = () => {
    Haptics.selectionAsync();
    setVideoSwitchRequest(null);

    if (call) {
      sendWebSocketMessage({
        type: 'video_switch_declined',
        call_id: call.id,
        conversation_id: call.conversationId,
        sender_id: user?.id,
        target_id: call.callerHandle,
      });
    }
  };

  return (
    <CallContext.Provider
      value={{
        call,
        incomingCall,
        videoSwitchRequest,
        isVideoSwitchPending,
        videoSwitchDeclinedNotice,
        isMinimized,
        startCall,
        acceptCall,
        declineCall,
        minimizeCall,
        expandCall,
        endCall,
        toggleMute,
        toggleSpeaker,
        toggleVideo,
        toggleBluetooth,
        toggleHandRaise,
        pinParticipant,
        setViewMode,
        muteAllParticipants,
        switchToVideo,
        switchToVoice,
        requestSwitchToVideo,
        acceptVideoSwitch,
        declineVideoSwitch,
        clearVideoSwitchDeclinedNotice: () => setVideoSwitchDeclinedNotice(null),
      }}
    >
      {children}
    </CallContext.Provider>
  );
}

export function useCall() {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
}
