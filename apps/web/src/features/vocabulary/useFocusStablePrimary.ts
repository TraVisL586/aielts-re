import { useEffect, useRef, useState, type FocusEvent } from "react";

/** Button and ClayButton mount different nodes. Defer their swap until focus leaves the group. */
export function useFocusStablePrimary(preferredPrimary: boolean) {
  const groupRef = useRef<HTMLDivElement>(null);
  const [focusedPrimary, setFocusedPrimary] = useState<boolean | null>(null);

  useEffect(() => {
    if (focusedPrimary === null) return;
    const group = groupRef.current;
    if (!group) {
      setFocusedPrimary(null);
      return;
    }
    const sync = () => {
      if (!group.contains(document.activeElement)) setFocusedPrimary(null);
    };
    sync();
    document.addEventListener("focusin", sync);
    const observer = typeof MutationObserver !== "undefined" ? new MutationObserver(sync) : null;
    observer?.observe(group, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "hidden"],
    });
    return () => {
      document.removeEventListener("focusin", sync);
      observer?.disconnect();
    };
  }, [focusedPrimary]);

  return {
    primary: focusedPrimary ?? preferredPrimary,
    focusProps: {
      ref: groupRef,
      onFocus(event: FocusEvent<HTMLElement>) {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusedPrimary(preferredPrimary);
      },
      onBlur(event: FocusEvent<HTMLElement>) {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusedPrimary(null);
      },
    },
  };
}
