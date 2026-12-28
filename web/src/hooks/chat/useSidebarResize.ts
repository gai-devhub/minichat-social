import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

export function useSidebarResize() {
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(null);
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  const getSidebarBounds = useCallback(() => {
    const rawDefault = chatRef.current
      ? parseFloat(getComputedStyle(chatRef.current).getPropertyValue('--chat-sidebar-default'))
      : NaN;
    const minWidth = Number.isFinite(rawDefault) && rawDefault > 0 ? rawDefault : 320;
    const maxWidth = Math.round(minWidth * 1.5);
    return { minWidth, maxWidth };
  }, []);

  const clampSidebarWidth = useCallback(
    (width: number) => {
      const { minWidth, maxWidth } = getSidebarBounds();
      return Math.min(Math.max(width, minWidth), maxWidth);
    },
    [getSidebarBounds],
  );

  const startSidebarResize = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || window.innerWidth <= 960 || !sidebarRef.current) return;
      event.preventDefault();

      const startX = event.clientX;
      const startWidth = sidebarRef.current.getBoundingClientRect().width;
      setIsResizingSidebar(true);

      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const onPointerMove = (moveEvent: PointerEvent) => {
        const nextWidth = clampSidebarWidth(startWidth + (moveEvent.clientX - startX));
        setSidebarWidth(Math.round(nextWidth));
      };

      const stopResize = () => {
        setIsResizingSidebar(false);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', stopResize);
        window.removeEventListener('pointercancel', stopResize);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', stopResize);
      window.addEventListener('pointercancel', stopResize);
    },
    [clampSidebarWidth],
  );

  const onSidebarResizerKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (
        event.key !== 'ArrowLeft' &&
        event.key !== 'ArrowRight' &&
        event.key !== 'Home' &&
        event.key !== 'End'
      ) {
        return;
      }
      event.preventDefault();
      const { minWidth, maxWidth } = getSidebarBounds();
      if (event.key === 'Home') {
        setSidebarWidth(minWidth);
        return;
      }
      if (event.key === 'End') {
        setSidebarWidth(maxWidth);
        return;
      }
      const currentWidth =
        sidebarWidth ?? sidebarRef.current?.getBoundingClientRect().width ?? minWidth;
      const delta = event.key === 'ArrowRight' ? 8 : -8;
      setSidebarWidth(Math.round(clampSidebarWidth(currentWidth + delta)));
    },
    [clampSidebarWidth, getSidebarBounds, sidebarWidth],
  );

  const resetSidebarWidth = useCallback(() => setSidebarWidth(null), []);

  return {
    chatRef,
    sidebarRef,
    sidebarWidth,
    isResizingSidebar,
    startSidebarResize,
    onSidebarResizerKeyDown,
    resetSidebarWidth,
  };
}
