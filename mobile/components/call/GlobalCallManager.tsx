import React, { useEffect } from 'react';
import { useCall } from '@/context/call-context';
import { playCallSound, stopCallSound } from '@/services/callSoundService';
import { VoiceCallModal } from './VoiceCallModal';
import { VideoCallModal } from './VideoCallModal';
import { IncomingCallModal } from './IncomingCallModal';

export function GlobalCallManager() {
  const {
    call,
    incomingCall,
    videoSwitchRequest,
    isVideoSwitchPending,
    videoSwitchDeclinedNotice,
    clearVideoSwitchDeclinedNotice,
    isMinimized,
    acceptCall,
    declineCall,
    minimizeCall,
    endCall,
    toggleMute,
    toggleVideo,
    toggleHandRaise,
    pinParticipant,
    setViewMode,
    muteAllParticipants,
    switchToVoice,
    requestSwitchToVideo,
    acceptVideoSwitch,
    declineVideoSwitch,
  } = useCall();

  // Drive incoming & outgoing ringing tones across full-screen and minimized call states
  useEffect(() => {
    if (incomingCall) {
      void playCallSound('incoming');
      return;
    }
    if (call && call.status !== 'connected') {
      void playCallSound('ringing');
      return;
    }
    stopCallSound();
  }, [incomingCall, call?.id, call?.status]);

  useEffect(() => {
    return () => {
      stopCallSound();
    };
  }, []);

  // 1. Incoming Call Ringing Screen (Answer / Decline)
  if (incomingCall) {
    return (
      <IncomingCallModal
        visible={true}
        callerName={incomingCall.callerName}
        callerHandle={incomingCall.callerHandle}
        callerAvatarUrl={incomingCall.callerAvatarUrl}
        teamName={incomingCall.teamName}
        teamUsername={incomingCall.teamUsername}
        teamAvatarUrl={incomingCall.teamAvatarUrl}
        callType={incomingCall.type}
        onAccept={acceptCall}
        onDecline={declineCall}
      />
    );
  }

  // 2. Active In-Call / Outgoing Calling Screen
  if (!call || isMinimized) return null;

  if (call.type === 'voice') {
    return (
      <VoiceCallModal
        visible={true}
        onClose={endCall}
        onMinimize={minimizeCall}
        callerName={call.callerName}
        callerHandle={call.callerHandle}
        callerAvatarUrl={call.callerAvatarUrl}
        callStatus={call.status}
        durationSeconds={call.durationSeconds}
        onSwitchToVideo={requestSwitchToVideo}
        videoSwitchRequest={videoSwitchRequest}
        isVideoSwitchPending={isVideoSwitchPending}
        videoSwitchDeclinedNotice={videoSwitchDeclinedNotice}
        onDismissDeclinedNotice={clearVideoSwitchDeclinedNotice}
        onAcceptVideoSwitch={acceptVideoSwitch}
        onDeclineVideoSwitch={declineVideoSwitch}
        isGroup={call.isGroup}
        participants={call.participants}
        pinnedParticipantId={call.pinnedParticipantId}
        handRaised={call.handRaised}
        maxParticipants={call.maxParticipants}
        isMuted={call.isMuted}
        onToggleMute={toggleMute}
        onToggleHandRaise={toggleHandRaise}
        onPinParticipant={pinParticipant}
        onMuteAll={muteAllParticipants}
      />
    );
  }

  return (
    <VideoCallModal
      visible={true}
      onClose={endCall}
      onMinimize={minimizeCall}
      callerName={call.callerName}
      callerHandle={call.callerHandle}
      callerAvatarUrl={call.callerAvatarUrl}
      callStatus={call.status}
      durationSeconds={call.durationSeconds}
      onSwitchToVoice={switchToVoice}
      isGroup={call.isGroup}
      participants={call.participants}
      pinnedParticipantId={call.pinnedParticipantId}
      viewMode={call.viewMode}
      handRaised={call.handRaised}
      maxParticipants={call.maxParticipants}
      isMuted={call.isMuted}
      isVideoOff={call.isVideoOff}
      onToggleMute={toggleMute}
      onToggleVideo={toggleVideo}
      onToggleHandRaise={toggleHandRaise}
      onPinParticipant={pinParticipant}
      onSetViewMode={setViewMode}
      onMuteAll={muteAllParticipants}
    />
  );
}
