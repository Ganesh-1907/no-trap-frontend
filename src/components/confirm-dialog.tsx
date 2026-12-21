import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";

export type ConfirmRequest = {
  title: string;
  description?: string | undefined;
  /** The action's own name ("Send", "Delete"), not a bare "OK". */
  confirmLabel?: string | undefined;
  destructive?: boolean | undefined;
  onConfirm: () => void;
};

/**
 * One accessible confirmation for every "Are you sure?" in the app (replaces `window.confirm`). It is a Radix alert
 * dialog: focus starts on Cancel, Escape cancels, focus is trapped, and it returns to the control that opened it.
 *
 * `const { ask, dialog } = useConfirmDialog();` then render `{dialog}` once and call `ask({...})` from a handler.
 */
export function useConfirmDialog(): { ask: (request: ConfirmRequest) => void; dialog: ReactNode } {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  // Keep the last request's text on screen while the dialog fades out.
  const last = useRef<ConfirmRequest | null>(null);
  if (request) last.current = request;
  const shown = request ?? last.current;

  // There is no trigger element to hand focus back to, so remember what had focus when the question was asked.
  const opener = useRef<HTMLElement | null>(null);
  const ask = useCallback((next: ConfirmRequest) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setRequest(next);
  }, []);

  const dialog = (
    <AlertDialog open={request !== null} onOpenChange={(open) => !open && setRequest(null)}>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const back = opener.current;
          if (back && back.isConnected && back !== document.body) {
            back.focus();
            return;
          }
          // The control that asked is gone (a deleted row, a removed person): keep focus inside the page, on the
          // main region (focusable, outline-less), so keyboard and screen-reader users do not restart from the top.
          const main = document.getElementById("main") ?? document.querySelector<HTMLElement>("h1, h2");
          if (main) {
            if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
            main.focus();
          }
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{shown?.title}</AlertDialogTitle>
          {shown?.description ? (
            <AlertDialogDescription>{shown.description}</AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={shown?.destructive ? buttonVariants({ variant: "destructive" }) : undefined}
            onClick={() => {
              const current = request;
              setRequest(null);
              current?.onConfirm();
            }}
          >
            {shown?.confirmLabel ?? "Confirm"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { ask, dialog };
}
