import * as React from "react";
import { AlertCircle } from "@montionugera/joy-icons/react";
import { useOverlay } from "./useOverlay.js";
import { usePresence } from "./dialog-hooks.js";
import { trapFocus } from "./overlay-utils.js";

const cx = (...parts: Array<string | false | null | undefined>) =>
  parts.filter(Boolean).join(" ");

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export interface PopconfirmProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "title"
> {
  title?: React.ReactNode;
  okText?: string;
  cancelText?: string;
  /** Controlled open state. Leave undefined for an uncontrolled popconfirm. */
  open?: boolean;
  /**
   * Called with the next open state whenever the panel wants to open or close: trigger click,
   * Escape, outside click, confirm and cancel. Required to drive a controlled `open`
   * (the Svelte twin's bindable `open`): the panel stays rendered until the parent sets `open` to false,
   * so a controlled popconfirm without `onOpenChange` cannot be dismissed by Escape or an outside click.
   */
  onOpenChange?: (open: boolean) => void;
  className?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  children: React.ReactNode;
}

/** `ref` and `...rest` land on the root (`.joy-popconfirm`), like the Svelte twin. */
export const Popconfirm = React.forwardRef<HTMLDivElement, PopconfirmProps>(
  (
    {
      title = "Are you sure?",
      okText = "Confirm",
      cancelText = "Cancel",
      open: controlledOpen,
      onOpenChange,
      className = "",
      onConfirm,
      onCancel,
      children,
      ...rest
    },
    ref,
  ) => {
    const titleId = `${React.useId()}-title`;
    const [internalOpen, setInternalOpen] = React.useState(false);
    const isControlled = controlledOpen !== undefined;
    const isOpen = isControlled ? controlledOpen : internalOpen;
    const triggerRef = React.useRef<HTMLDivElement | null>(null);
    const panelRef = React.useRef<HTMLDivElement | null>(null);

    const setOpen = (next: boolean) => {
      if (!isControlled) setInternalOpen(next);
      onOpenChange?.(next);
    };

    // A trigger without its own focusable control (plain text, an icon) makes the wrapper the button.
    const [selfTrigger, setSelfTrigger] = React.useState(false);
    React.useEffect(() => {
      if (triggerRef.current)
        setSelfTrigger(!triggerRef.current.querySelector(FOCUSABLE));
    });

    const focusTrigger = () => {
      const trigger = triggerRef.current;
      (
        trigger?.querySelector<HTMLElement>(FOCUSABLE) ??
        (selfTrigger ? trigger : null)
      )?.focus();
    };

    const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " "))
        return;
      e.preventDefault();
      setOpen(!isOpen);
    };

    // useOverlay gives Escape + outside-click dismissal and fixed positioning (above the trigger's
    // overflow:hidden ancestors, in the popover layer). It does not focus anything, so focus the first
    // button on open and hand focus back to the trigger on every way out.
    // keepPlacementOnClose: the panel lingers 140ms with data-state="closed" and must not jump while it fades.
    useOverlay(
      isOpen,
      triggerRef,
      panelRef,
      () => {
        setOpen(false);
        focusTrigger();
      },
      true,
    );

    React.useEffect(() => {
      const panel = panelRef.current;
      if (!isOpen || !panel) return;
      panel
        .querySelector<HTMLElement>("button")
        ?.focus({ preventScroll: true });
      return trapFocus(panel);
    }, [isOpen]);

    const present = usePresence(isOpen);

    const settle = (callback?: () => void) => (e: React.MouseEvent) => {
      e.stopPropagation();
      setOpen(false);
      focusTrigger();
      callback?.();
    };
    const handleConfirm = settle(onConfirm);
    const handleCancel = settle(onCancel);

    return (
      <div {...rest} ref={ref} className={cx("joy-popconfirm", className)}>
        <div
          ref={triggerRef}
          className="joy-popconfirm__trigger"
          role={selfTrigger ? "button" : undefined}
          tabIndex={selfTrigger ? 0 : undefined}
          aria-haspopup={selfTrigger ? "dialog" : undefined}
          aria-expanded={selfTrigger ? isOpen : undefined}
          onClick={() => setOpen(!isOpen)}
          onKeyDown={handleTriggerKeyDown}
        >
          {children}
        </div>

        {present && (
          <div
            ref={panelRef}
            className="joy-popconfirm__panel"
            data-state={isOpen ? "open" : "closed"}
            inert={!isOpen}
            role="alertdialog"
            aria-labelledby={titleId}
          >
            <div className="joy-popconfirm__title">
              <span className="joy-popconfirm__icon">
                <AlertCircle size="1rem" />
              </span>
              <span id={titleId}>{title}</span>
            </div>
            <div className="joy-popconfirm__buttons">
              <button
                type="button"
                className="joy-button joy-button--ghost joy-button--sm"
                onClick={handleCancel}
              >
                {cancelText}
              </button>
              <button
                type="button"
                className="joy-button joy-button--solid joy-button--sm"
                onClick={handleConfirm}
              >
                {okText}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  },
);

Popconfirm.displayName = "Popconfirm";
