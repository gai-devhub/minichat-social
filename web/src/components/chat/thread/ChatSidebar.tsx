import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { BellOff, ChevronDown, MessageCircle, Pin, Plus, Search, Users } from 'lucide-react';
import { Avatar } from '../../common/Avatar';
import { EmptyState, LoadingBlock } from '../../common/EmptyState';
import { TypingIndicator } from '../chat-helpers';
import { clockTime, messagePreviewText } from '../../../lib/format';
import type { Conversation } from '../../../lib/types';

export type ChatFilter = 'all' | 'unread' | 'teams';

export interface ChatMenuAnchor {
  conversation: Conversation;
  x?: number;
  right?: number;
  y: number;
}

export interface ChatSidebarProps {
  sidebarRef: RefObject<HTMLElement | null>;
  isResizingSidebar: boolean;
  onStartResize: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onResizerKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  onResetSidebarWidth: () => void;
  query: string;
  onQueryChange: (value: string) => void;
  filter: ChatFilter;
  onFilterChange: (value: ChatFilter) => void;
  conversations: Conversation[];
  conversationsLoading: boolean;
  conversationsError?: string;
  selectedId?: string;
  currentUserId?: string;
  typingUserIds: Record<string, string[]>;
  draftsByChat: Record<string, string>;
  pinnedIds: string[];
  openChatMenuId?: string;
  aiChatOpen: boolean;
  aiIconSrc: string;
  onOpenNewChat: () => void;
  onSelectConversation: (conversationId: string) => void;
  onOpenContextMenu: (anchor: ChatMenuAnchor | null) => void;
  onToggleDropdownMenu: (conversation: Conversation, rect: DOMRect) => void;
  onOpenAiChat: () => void;
}

export function ChatSidebar({
  sidebarRef,
  isResizingSidebar,
  onStartResize,
  onResizerKeyDown,
  onResetSidebarWidth,
  query,
  onQueryChange,
  filter,
  onFilterChange,
  conversations,
  conversationsLoading,
  conversationsError,
  selectedId,
  currentUserId,
  typingUserIds,
  draftsByChat,
  pinnedIds,
  openChatMenuId,
  aiChatOpen,
  aiIconSrc,
  onOpenNewChat,
  onSelectConversation,
  onOpenContextMenu,
  onToggleDropdownMenu,
  onOpenAiChat,
}: ChatSidebarProps) {
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const filterWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filterMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!filterWrapRef.current?.contains(event.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [filterMenuOpen]);

  return (
    <aside ref={sidebarRef} className="chat__sidebar">
      <div
        className={`chat__sidebar-resizer${isResizingSidebar ? ' is-dragging' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize conversations list"
        tabIndex={0}
        onPointerDown={onStartResize}
        onKeyDown={onResizerKeyDown}
        onDoubleClick={onResetSidebarWidth}
      />
      <div className="chat__sidebar-head">
        <div className="chat__title-row">
          <h1 className="chat__title">Messages</h1>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenNewChat}
            title="Start a conversation"
            aria-label="Start a conversation"
          >
            <Plus size={17} />
          </button>
        </div>
        <div className="chat__search-row">
          <label className="chat__search">
            <Search size={15} />
            <input
              className="input"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search conversations"
            />
          </label>
          <div className="chat__filter-wrap" ref={filterWrapRef}>
            <button
              type="button"
              className={`chat__filter-btn${filterMenuOpen ? ' is-open' : ''}`}
              onClick={() => setFilterMenuOpen((open) => !open)}
              aria-label="Filter conversations"
              aria-expanded={filterMenuOpen}
              title={`Filter: ${filter === 'all' ? 'All' : filter === 'unread' ? 'Unread' : 'Teams'}`}
            >
              <svg viewBox="0 0 16 13" width="16" height="13" aria-hidden="true">
                <rect x="0" y="0" width="16" height="2.8" rx="1.4" className={filter === 'all' ? 'is-active' : ''} />
                <rect x="0" y="5.1" width="16" height="2.8" rx="1.4" className={filter === 'unread' ? 'is-active' : ''} />
                <rect x="0" y="10.2" width="16" height="2.8" rx="1.4" className={filter === 'teams' ? 'is-active' : ''} />
              </svg>
            </button>
            {filterMenuOpen && (
              <div className="chat__filter-menu" role="menu" aria-label="Conversation filter">
                {(
                  [
                    ['all', 'All'],
                    ['unread', 'Unread'],
                    ['teams', 'Teams'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={filter === value}
                    className={`chat__filter-option${filter === value ? ' is-active' : ''}`}
                    onClick={() => {
                      onFilterChange(value);
                      setFilterMenuOpen(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="chat__list">
        {conversationsError && (
          <div className="error-banner" role="alert">
            {conversationsError}
          </div>
        )}
        {conversationsLoading ? (
          <LoadingBlock height={220} />
        ) : conversations.length ? (
          conversations.map((conversation) => {
            const lastMessage = conversation.messages.at(-1);
            const timeLabel = lastMessage?.created_at
              ? clockTime(lastMessage.created_at)
              : conversation.updated_at
                ? clockTime(conversation.updated_at)
                : '';
            return (
              <div
                role="button"
                tabIndex={0}
                key={conversation.id}
                className={`list__row${selectedId === conversation.id ? ' is-active' : ''}`}
                onClick={() => onSelectConversation(conversation.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectConversation(conversation.id);
                  }
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  onOpenContextMenu({
                    conversation,
                    x: Math.min(event.clientX, window.innerWidth - 230),
                    y: Math.min(event.clientY, window.innerHeight - 360),
                  });
                }}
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
                <span className="list__body">
                  <span className="list__title">
                    <span className="list__title-text">{conversation.name}</span>
                    {conversation.is_team && <Users size={13} />}
                  </span>
                  <span className="list__meta">
                    {(typingUserIds[conversation.id] ?? []).some((id) => id !== currentUserId) ? (
                      <TypingIndicator />
                    ) : draftsByChat[conversation.id]?.trim() ? (
                      <>
                        <strong className="list__draft-label">Draft: </strong>
                        {draftsByChat[conversation.id].replace(/\s+/g, ' ').trim()}
                      </>
                    ) : (
                      messagePreviewText(lastMessage, 'No messages yet')
                    )}
                  </span>
                </span>
                <span className="list__aside">
                  {timeLabel && <span className="list__time">{timeLabel}</span>}
                  <span className="list__aside-icons">
                    {pinnedIds.includes(conversation.id) && (
                      <Pin size={12} className="list__pin-icon" aria-label="Pinned" />
                    )}
                    {conversation.is_muted && (
                      <BellOff size={12} className="list__mute-icon" aria-label="Muted" />
                    )}
                    <span className="list__aside-slot">
                      {conversation.unread_count > 0 && (
                        <span className="nav__badge">{conversation.unread_count}</span>
                      )}
                      <button
                        type="button"
                        className={`list__menu-btn${openChatMenuId === conversation.id ? ' is-open' : ''}`}
                        aria-label={`Chat options for ${conversation.name}`}
                        aria-haspopup="menu"
                        aria-expanded={openChatMenuId === conversation.id}
                        onClick={(event) => {
                          event.stopPropagation();
                          onToggleDropdownMenu(
                            conversation,
                            event.currentTarget.getBoundingClientRect(),
                          );
                        }}
                        onKeyDown={(event) => event.stopPropagation()}
                      >
                        <ChevronDown size={14} />
                      </button>
                    </span>
                  </span>
                </span>
              </div>
            );
          })
        ) : (
          <EmptyState
            icon={<MessageCircle size={22} />}
            title={
              query
                ? 'No matching chats'
                : filter === 'unread'
                  ? 'All caught up'
                  : filter === 'teams'
                    ? 'No team chats'
                    : 'No messages yet'
            }
            body={
              query
                ? 'Try a different name or keyword.'
                : filter === 'unread'
                  ? 'You have no unread conversations.'
                  : 'Your conversations will appear here.'
            }
          />
        )}
      </div>
      <button
        type="button"
        className={`chat__ai-fab${aiChatOpen ? ' is-active' : ''}`}
        onClick={onOpenAiChat}
        title="Open chat with Gil"
        aria-label="Open chat with Gil"
      >
        <img src={aiIconSrc} alt="" aria-hidden="true" />
      </button>
    </aside>
  );
}
