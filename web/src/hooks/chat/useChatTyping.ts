import { useCallback, useEffect, useRef } from 'react';

type SendTyping = (conversationId: string, isTyping: boolean) => void;

/**
 * Debounced typing indicator hook matching mobile's useChatTyping (1400ms auto-stop).
 */
export function useChatTyping(conversationId: string | undefined, sendTyping: SendTyping) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(false);
  const sendTypingRef = useRef(sendTyping);
  sendTypingRef.current = sendTyping;

  const updateTypingState = useCallback(
    (isTyping: boolean) => {
      if (!conversationId) return;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      if (isTyping) {
        if (!activeRef.current) {
          activeRef.current = true;
          sendTypingRef.current(conversationId, true);
        }
        timerRef.current = setTimeout(() => {
          activeRef.current = false;
          sendTypingRef.current(conversationId, false);
          timerRef.current = null;
        }, 1400);
      } else if (activeRef.current) {
        activeRef.current = false;
        sendTypingRef.current(conversationId, false);
      }
    },
    [conversationId],
  );

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      if (activeRef.current && conversationId) sendTypingRef.current(conversationId, false);
      activeRef.current = false;
    },
    [conversationId],
  );

  return updateTypingState;
}
