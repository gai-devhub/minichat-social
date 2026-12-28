import { useCallback, useRef, useState, type RefObject } from 'react';
import { deleteMessage } from '../../services/chats';
import type { Conversation, Message } from '../../lib/types';
import { formatReplyPreviewText } from '../../components/chat/thread/replyUtils';

export interface FlyingBubbleGhost {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
  mine: boolean;
  label: string;
}

export type TrashBinPhase = 'hidden' | 'open' | 'catch';

interface UseMessageDeleteAnimationOptions {
  selected: Conversation | undefined;
  currentMessages: Message[];
  scrollRef: RefObject<HTMLDivElement | null>;
  removeThreadMessages: (ids: string[]) => void;
  notify: (message: string) => void;
  notifyError: (message: string) => void;
}

export function useMessageDeleteAnimation({
  selected,
  currentMessages,
  scrollRef,
  removeThreadMessages,
  notify,
  notifyError,
}: UseMessageDeleteAnimationOptions) {
  const [throwingIds, setThrowingIds] = useState<string[]>([]);
  const [flyingBubbles, setFlyingBubbles] = useState<FlyingBubbleGhost[]>([]);
  const [trashBinPhase, setTrashBinPhase] = useState<TrashBinPhase>('hidden');
  const headerDeleteBtnRef = useRef<HTMLButtonElement>(null);

  const animateThrowToBinAndDelete = useCallback(
    async (ids: string[], scope: 'me' | 'everyone', showToast = false) => {
      if (!selected || ids.length === 0) return;
      const container = scrollRef.current;
      const containerRect = container?.getBoundingClientRect();
      const binRect = headerDeleteBtnRef.current?.getBoundingClientRect();
      const targetX = binRect
        ? binRect.left + binRect.width / 2
        : containerRect
          ? containerRect.right - 34
          : window.innerWidth - 48;
      const targetY = binRect
        ? binRect.top + binRect.height / 2
        : containerRect
          ? containerRect.top + 32
          : 48;

      const ghosts: FlyingBubbleGhost[] = [];
      for (const id of ids) {
        const rowEl = container?.querySelector(`[data-message-id="${id}"]`) as HTMLElement | null;
        const bubbleEl = (rowEl?.querySelector('.bubble-clean') as HTMLElement | null) ?? rowEl;
        const msg = currentMessages.find((m) => m.id === id);
        if (bubbleEl) {
          const rect = bubbleEl.getBoundingClientRect();
          ghosts.push({
            id,
            left: rect.left,
            top: rect.top,
            width: Math.max(rect.width, 64),
            height: Math.max(rect.height, 36),
            dx: Math.round(targetX - (rect.left + rect.width / 2)),
            dy: Math.round(targetY - (rect.top + rect.height / 2)),
            mine: Boolean(msg ? (msg.is_me ?? msg.sender === 'me') : true),
            label: msg
              ? formatReplyPreviewText(msg.text, msg.media_type, msg.media_url) || 'Message'
              : 'Message',
          });
        }
      }

      setThrowingIds(ids);
      setFlyingBubbles(ghosts);
      setTrashBinPhase('open');

      const maxDelay = Math.min(Math.max(ghosts.length - 1, 0) * 35, 140);
      const catchTimer = window.setTimeout(() => {
        setTrashBinPhase('catch');
      }, 520 + maxDelay);

      try {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 640 + maxDelay));
        const results = await Promise.allSettled(
          ids.map((id) => deleteMessage(selected.id, id, scope)),
        );
        const deletedIds: string[] = [];
        let firstError: unknown = null;
        results.forEach((result, index) => {
          if (result.status === 'fulfilled') {
            deletedIds.push(ids[index]);
          } else if (!firstError) {
            firstError = result.reason;
          }
        });

        if (deletedIds.length > 0) {
          removeThreadMessages(deletedIds);
        }

        if (firstError) {
          notifyError(
            firstError instanceof Error
              ? firstError.message
              : ids.length === 1
                ? 'Could not delete message'
                : 'Some selected messages could not be deleted',
          );
        } else if (showToast) {
          notify(
            deletedIds.length === 1 ? 'Message deleted' : `${deletedIds.length} messages deleted`,
          );
        }
      } catch (error) {
        notifyError(
          error instanceof Error
            ? error.message
            : ids.length === 1
              ? 'Could not delete message'
              : 'Could not delete selected messages',
        );
      } finally {
        window.clearTimeout(catchTimer);
        setFlyingBubbles([]);
        setThrowingIds([]);
        window.setTimeout(() => setTrashBinPhase('hidden'), 280);
      }
    },
    [selected, currentMessages, scrollRef, removeThreadMessages, notify, notifyError],
  );

  return {
    throwingIds,
    flyingBubbles,
    trashBinPhase,
    headerDeleteBtnRef,
    animateThrowToBinAndDelete,
  };
}
