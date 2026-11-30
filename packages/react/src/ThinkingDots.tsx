import * as React from "react";

const cx = (...parts: Array<string | false | null | undefined>) =>
  parts.filter(Boolean).join(" ");

export interface ThinkingDotsProps extends React.HTMLAttributes<HTMLSpanElement> {
  size?: "sm" | "md";
  label?: string;
}

export const ThinkingDots = React.forwardRef<
  HTMLSpanElement,
  ThinkingDotsProps
>(({ size = "sm", label = "Thinking...", className = "", ...rest }, ref) => (
  <span
    ref={ref}
    className={cx("joy-thinking-dots", `joy-thinking-dots--${size}`, className)}
    role="status"
    aria-live="polite"
    {...rest}
  >
    <span className="joy-thinking-dots__dot" aria-hidden="true" />
    <span className="joy-thinking-dots__dot" aria-hidden="true" />
    <span className="joy-thinking-dots__dot" aria-hidden="true" />
    <span className="joy-thinking-dots__label">{label}</span>
  </span>
));

ThinkingDots.displayName = "ThinkingDots";
