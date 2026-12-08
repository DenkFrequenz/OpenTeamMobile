import {
  useEffect,
  useRef,
  type MouseEvent,
  type PointerEvent,
  type KeyboardEvent,
} from "react";

/** Touch, mouse and keyboard all open the same menu; moving cancels the hold. */
export function useLongPress(open: () => void, activate: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => cancel, []);
  return {
    onPointerDown(e: PointerEvent) {
      held.current = false;
      cancel();
      if (!e.isPrimary || e.button !== 0) return;
      origin.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        held.current = true;
        timer.current = null;
        open();
      }, 500);
    },
    onPointerMove(e: PointerEvent) {
      if (
        Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) >
        10
      )
        cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(e: MouseEvent) {
      e.preventDefault();
      cancel();
      held.current = true;
      open();
    },
    onKeyDown(e: KeyboardEvent) {
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        cancel();
        open();
      }
    },
    onClick(e: MouseEvent) {
      if (held.current) {
        e.preventDefault();
        held.current = false;
        return;
      }
      activate();
    },
  };
}
