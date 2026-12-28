import { useEffect, useRef } from 'react';
import { Ban, Bell, BellOff, Download, Info, MessageCircle, Pin, Trash2, X, XCircle } from 'lucide-react';
import type { Conversation } from '../../../lib/types';
import type { ChatMenuAnchor } from './ChatSidebar';

export interface ChatContextMenuProps {
  menu: ChatMenuAnchor | null;
  selectedId?: string;
  pinnedIds: string[];
  onClose: () => void;
  onCloseActiveChat: () => void;
  onToggleUnread: (conversation: Conversation) => void;
  onTogglePin: (conversationId: string) => void;
  onToggleBlock: (conversation: Conversation) => void;
  onToggleMute: (conversation: Conversation) => void;
  onOpenInfo: (conversation: Conversation) => void;
  onExport: (conversation: Conversation) => void;
  onClear: (conversation: Conversation) => void;
  onDelete: (conversation: Conversation) => void;
}

export function ChatContextMenu({
  menu,
  selectedId,
  pinnedIds,
  onClose,
  onCloseActiveChat,
  onToggleUnread,
  onTogglePin,
  onToggleBlock,
  onToggleMute,
  onOpenInfo,
  onExport,
  onClear,
  onDelete,
}: ChatContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const { conversation } = menu;

  return (
    <div
      ref={menuRef}
      className="chat-context-menu"
      role="menu"
      style={
        menu.right !== undefined
          ? { right: menu.right, top: menu.y }
          : { left: menu.x, top: menu.y }
      }
    >
      {selectedId === conversation.id && (
        <button
          type="button"
          role="menuitem"
          className="chat-context-menu__item"
          onClick={() => {
            onClose();
            onCloseActiveChat();
          }}
        >
          <X size={15} />
          <span>Close Chat</span>
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        className="chat-context-menu__item"
        onClick={() => onToggleUnread(conversation)}
      >
        <MessageCircle size={15} />
        <span>{conversation.unread_count > 0 ? 'Mark as read' : 'Mark as unread'}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="chat-context-menu__item"
        onClick={() => {
          onTogglePin(conversation.id);
          onClose();
        }}
      >
        <Pin size={15} />
        <span>{pinnedIds.includes(conversation.id) ? 'Unpin' : 'Pin'}</span>
      </button>
      {!conversation.is_team && (
        <button
          type="button"
          role="menuitem"
          className="chat-context-menu__item"
          onClick={() => onToggleBlock(conversation)}
        >
          <Ban size={15} />
          <span>
            {conversation.is_blocked
              ? `Unblock ${conversation.name.split(' ')[0]}`
              : `Block ${conversation.name.split(' ')[0]}`}
          </span>
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        className="chat-context-menu__item"
        onClick={() => onToggleMute(conversation)}
      >
        {conversation.is_muted ? <Bell size={15} /> : <BellOff size={15} />}
        <span>{conversation.is_muted ? 'Unmute' : 'Mute'}</span>
      </button>
      <div className="chat-context-menu__sep" role="separator" />
      <button
        type="button"
        role="menuitem"
        className="chat-context-menu__item"
        onClick={() => {
          onOpenInfo(conversation);
          onClose();
        }}
      >
        <Info size={15} />
        <span>{conversation.is_team ? 'Team info' : 'Contact info'}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="chat-context-menu__item"
        onClick={() => onExport(conversation)}
      >
        <Download size={15} />
        <span>Export chat</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="chat-context-menu__item"
        onClick={() => onClear(conversation)}
      >
        <XCircle size={15} />
        <span>Clear chat</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="chat-context-menu__item is-danger"
        onClick={() => onDelete(conversation)}
      >
        <Trash2 size={15} />
        <span>Delete chat</span>
      </button>
    </div>
  );
}
