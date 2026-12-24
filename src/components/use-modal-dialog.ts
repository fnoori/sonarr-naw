import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Keeps a modal <dialog> in step with `open`. Attach the returned ref to the dialog.
 *
 * With cacheComponents, Next.js hides the page you leave instead of unmounting it. A dialog left
 * open there can't be seen, but the browser still treats it as modal and blocks every tap on the
 * new page. The cleanup below runs when the page is hidden and closes it, and the dialog's close
 * event then resets the owner's state, so coming back doesn't reopen it.
 */
export function useModalDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  useLayoutEffect(() => {
    const el = ref.current;
    return () => el?.close();
  }, []);

  return ref;
}
