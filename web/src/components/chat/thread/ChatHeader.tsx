import type { RefObject } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { Avatar } from '../../common/Avatar';
import { TypingIndicator } from '../chat-helpers';
import type { Conversation } from '../../../lib/types';
import type { TrashBinPhase } from '../../../hooks/chat/useMessageDeleteAnimation';

export interface ChatHeaderProps {
  conversation: Conversation;
  isTyping: boolean;
  selectedMessageCount: number;
  canDeleteSelectedForEveryone: boolean;
  selectionDeleteMenuOpen: boolean;
  trashBinPhase: TrashBinPhase;
  headerDeleteBtnRef: RefObject<HTMLButtonElement | null>;
  onBack: () => void;
  onOpenInfo: () => void;
  onCancelSelection: () => void;
  onToggleSelectionDeleteMenu: () => void;
  onDeleteSelected: (scope: 'me' | 'everyone') => void;
  onStartCall: (type: 'voice' | 'video') => void;
}

export function ChatHeader({
  conversation,
  isTyping,
  selectedMessageCount,
  canDeleteSelectedForEveryone,
  selectionDeleteMenuOpen,
  trashBinPhase,
  headerDeleteBtnRef,
  onBack,
  onOpenInfo,
  onCancelSelection,
  onToggleSelectionDeleteMenu,
  onDeleteSelected,
  onStartCall,
}: ChatHeaderProps) {
  return (
    <header className="chat__thread-head">
      <div className="chat__thread-pill">
        <button
          type="button"
          className="icon-btn chat__back"
          onClick={onBack}
          aria-label="Back to conversations"
        >
          <ChevronLeft size={17} />
        </button>
        <button
          type="button"
          className="chat__thread-profile-trigger"
          onClick={onOpenInfo}
          aria-label={conversation.is_team ? 'Open team info' : 'Open contact info'}
        >
          <Avatar
            name={conversation.name}
            src={conversation.avatar_url}
            online={conversation.online}
            availabilityStatus={conversation.availability_status}
            showPresence={
              !conversation.is_team &&
              (conversation.username || '').replace(/^@/, '').toLowerCase() !== 'minichat' &&
              (conversation.availability_status || '').trim().toLowerCase() !== 'official'
            }
          />
          <div className="chat__thread-titles">
            <div className="chat__thread-name">{conversation.name}</div>
            <div className="chat__thread-sub">
              {isTyping ? (
                <TypingIndicator />
              ) : conversation.is_team ? (
                `${conversation.members.length} members`
              ) : conversation.online &&
                (conversation.availability_status || '').trim().toLowerCase() !== 'appear offline' ? (
                ['do not disturb', 'away', 'busy'].includes(
                  (conversation.availability_status || '').trim().toLowerCase(),
                ) ? (
                  conversation.availability_status
                ) : (
                  'Online'
                )
              ) : (
                conversation.profile_role || 'Conversation'
              )}
            </div>
          </div>
        </button>
        <div className="chat__head-btns">
          {selectedMessageCount > 0 || trashBinPhase !== 'hidden' ? (
            <>
              {selectedMessageCount > 0 && (
                <button
                  type="button"
                  className="chat__head-btn"
                  title="Cancel selection"
                  aria-label="Cancel selection"
                  onClick={onCancelSelection}
                >
                  <X size={17} />
                </button>
              )}
              <div className="chat__delete-wrap" onClick={(e) => e.stopPropagation()}>
                <button
                  ref={headerDeleteBtnRef}
                  type="button"
                  className={`chat__head-btn chat__head-btn--danger${trashBinPhase === 'open' ? ' is-bin-open' : ''}${trashBinPhase === 'catch' ? ' is-bin-catch' : ''}`}
                  title={`Delete ${selectedMessageCount} selected`}
                  aria-label={`Delete ${selectedMessageCount} selected`}
                  onClick={() => {
                    if (selectedMessageCount > 0) {
                      onToggleSelectionDeleteMenu();
                    }
                  }}
                >
                  <svg
                    className="chat__head-trash-svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <g className="chat__head-trash-lid">
                      <path d="M3 6h18" />
                      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                    </g>
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                  </svg>
                  {selectedMessageCount > 0 && (
                    <span className="chat__selection-badge">
                      {selectedMessageCount > 99 ? '99+' : selectedMessageCount}
                    </span>
                  )}
                </button>
                {selectionDeleteMenuOpen && (
                  <div className="chat__delete-popover" role="menu">
                    <div className="chat__delete-popover__label">
                      Delete {selectedMessageCount}{' '}
                      {selectedMessageCount === 1 ? 'message' : 'messages'}
                    </div>
                    {canDeleteSelectedForEveryone && (
                      <button
                        type="button"
                        className="chat__delete-popover__item is-danger"
                        onClick={() => onDeleteSelected('everyone')}
                      >
                        Delete for everyone
                      </button>
                    )}
                    <button
                      type="button"
                      className="chat__delete-popover__item"
                      onClick={() => onDeleteSelected('me')}
                    >
                      Delete for me
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {conversation.conversation_type !== 'saved' &&
                conversation.conversation_type !== 'channel' && (
                  <>
                    <button
                      type="button"
                      className="chat__head-btn chat__head-btn--call"
                      title="Voice call"
                      aria-label="Voice call"
                      onClick={() => onStartCall('voice')}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path className="call-wave call-wave--1" d="M14.5 5.5a4 4 0 0 1 4 4" />
                        <path className="call-wave call-wave--2" d="M14.5 2a7.5 7.5 0 0 1 7.5 7.5" />
                        <path d="M22 16.92v2.4a1.8 1.8 0 0 1-1.96 1.8 17.8 17.8 0 0 1-7.77-2.76 17.5 17.5 0 0 1-5.4-5.4A17.8 17.8 0 0 1 4.1 5.16 1.8 1.8 0 0 1 5.9 3.2h2.4a1.8 1.8 0 0 1 1.8 1.55c.11.86.32 1.7.62 2.5a1.8 1.8 0 0 1-.4 1.9l-1.02 1.02a14.4 14.4 0 0 0 5.4 5.4l1.02-1.02a1.8 1.8 0 0 1 1.9-.4c.8.3 1.64.51 2.5.62A1.8 1.8 0 0 1 22 16.92Z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="chat__head-btn chat__head-btn--video"
                      title="Video call"
                      aria-label="Video call"
                      onClick={() => onStartCall('video')}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="2.5" y="6" width="13.5" height="12" rx="3" />
                        <circle className="video-lens" cx="9.25" cy="12" r="2.25" />
                        <path d="m16 10.2 4.3-2.5a1.1 1.1 0 0 1 1.7.95v6.7a1.1 1.1 0 0 1-1.7.95L16 13.8Z" />
                      </svg>
                    </button>
                  </>
                )}
              <button
                type="button"
                className="chat__head-btn chat__head-btn--more"
                title={conversation.is_blocked ? 'Blocked' : 'Secure chat'}
                aria-label="Conversation options"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <circle className="more-dot more-dot--1" cx="12" cy="5.5" r="1.75" />
                  <circle className="more-dot more-dot--2" cx="12" cy="12" r="1.75" />
                  <circle className="more-dot more-dot--3" cx="12" cy="18.5" r="1.75" />
                </svg>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
