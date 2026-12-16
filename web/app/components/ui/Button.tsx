import type { ButtonHTMLAttributes, AnchorHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "on-tomato" | "subtle" | "tomato";
type ButtonSize = "sm" | "md" | "lg";

interface BaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

type ButtonProps = BaseProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: undefined;
  };

type AnchorButtonProps = BaseProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
  };

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-ink text-white border border-ink hover:bg-secondary active:scale-[0.98]",
  secondary:
    "bg-white text-ink border border-line hover:border-ink active:scale-[0.98]",
  "on-tomato":
    "bg-ink text-white border border-ink hover:opacity-90 active:scale-[0.98]",
  subtle:
    "bg-paper text-ink border border-transparent hover:border-line active:scale-[0.98]",
  tomato:
    "bg-tomato text-ink border border-tomato hover:opacity-90 active:scale-[0.98]",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] rounded-[8px]",
  md: "h-11 px-5 text-[14px] rounded-[8px]",
  lg: "h-12 px-6 text-[15px] rounded-[10px]",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonProps | AnchorButtonProps) {
  const classes = [
    "inline-flex items-center justify-center font-medium whitespace-nowrap select-none cursor-pointer",
    "transition-[background-color,border-color,color,transform,opacity] duration-[200ms] ease-in-out",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
    "disabled:opacity-50 disabled:pointer-events-none",
    variantClasses[variant],
    sizeClasses[size],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if ("href" in props && props.href !== undefined) {
    return <a className={classes} {...(props as AnchorButtonProps)} />;
  }

  return (
    <button
      type="button"
      className={classes}
      {...(props as ButtonHTMLAttributes<HTMLButtonElement>)}
    />
  );
}
