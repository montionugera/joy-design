import * as React from 'react';
import { Close } from '@montionugera/joy-icons/react';
import { useDialog, useMergedRef, usePresence } from './dialog-hooks.js';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

export interface ModalProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  open?: boolean;
  title?: string;
  /** Heading level for `title` (`2` | `3` | `4`, default `3`). */
  titleLevel?: 2 | 3 | 4;
  onClose?: () => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  role?: 'dialog' | 'alertdialog';
  closeLabel?: string;
  /** On close, focus goes here if connected, else to the opener. */
  returnFocusTo?: HTMLElement | null | React.RefObject<HTMLElement | null>;
  className?: string;
}

/** `ref` and `...rest` land on the dialog element (`.joy-modal`), like the Svelte twin. */
export const Modal = React.forwardRef<HTMLDivElement, ModalProps>(
  ({ open = false, title, titleLevel = 3, onClose, children, footer, role = 'dialog', closeLabel = 'Close dialog', returnFocusTo, className = '', ...rest }, ref) => {
    // Unique per instance, so several modals (or a modal plus a drawer) never share a label id.
    const titleId = `${React.useId()}-title`;
    const HeadingTag = titleLevel === 2 ? 'h2' : titleLevel === 4 ? 'h4' : 'h3';
    const dialogRef = React.useRef<HTMLDivElement | null>(null);
    const setDialogRef = useMergedRef(ref, dialogRef);
    // Only the topmost dialog answers Escape, and a popover/menu/tooltip inside claims it first
    // (preventDefault) so it closes alone; dialogs claim it too so an outer one does not also close.
    useDialog(open, dialogRef, (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    });

    // Declared after useDialog so its cleanup runs after the opener restore and wins when connected.
    const returnRef = React.useRef(returnFocusTo);
    returnRef.current = returnFocusTo;
    React.useEffect(() => {
      if (!open) return;
      return () => {
        const r = returnRef.current;
        const el = r && 'current' in r ? r.current : (r as HTMLElement | null | undefined);
        if (el && el.isConnected) el.focus();
      };
    }, [open]);

    // Default role="dialog"; only the exact value 'alertdialog' is honoured (consumer rest cannot clobber it).
    const dialogRole = role === 'alertdialog' ? 'alertdialog' : 'dialog';

    // Stays mounted with data-state="closed" for the 140ms exit animation (0 under reduced motion).
    const present = usePresence(open);
    if (!present) return null;
    const state = open ? 'open' : 'closed';

    return (
      <div
        className="joy-modal-backdrop"
        role="presentation"
        data-state={state}
        inert={!open}
        onClick={(e) => {
          if (open && e.target === e.currentTarget) onClose?.();
        }}
      >
        <div
          {...rest}
          ref={setDialogRef}
          data-state={state}
          className={cx('joy-modal', className)}
          role={dialogRole}
          aria-modal="true"
          aria-labelledby={rest['aria-labelledby'] ?? (title ? titleId : undefined)}
          aria-label={rest['aria-label'] ?? (title ? undefined : 'Dialog')}
        >
          <div className="joy-modal__header">
            {title ? (
              <HeadingTag id={titleId} className="joy-modal__title">
                {title}
              </HeadingTag>
            ) : null}
            <button
              type="button"
              className="joy-modal__close"
              onClick={() => onClose?.()}
              aria-label={closeLabel}
            >
              <Close size="1.25rem" />
            </button>
          </div>

          <div className="joy-modal__body">{children}</div>

          {footer ? <div className="joy-modal__footer">{footer}</div> : null}
        </div>
      </div>
    );
  }
);

Modal.displayName = 'Modal';
