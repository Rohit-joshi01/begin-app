import { personInitials } from "./params";

const SIZES = {
  md: "w-[52px] h-[52px] text-[17px]",
  lg: "w-[72px] h-[72px] sm:w-[86px] sm:h-[86px] text-[24px] sm:text-[28px]",
};

export function PersonAvatar({
  fullName,
  size = "md",
  tone = "paper",
}: {
  fullName: string;
  size?: keyof typeof SIZES;
  tone?: "paper" | "ink";
}) {
  return (
    <span
      aria-hidden="true"
      className={[
        "shrink-0 rounded-full inline-flex items-center justify-center font-semibold select-none",
        tone === "ink" ? "bg-ink text-white" : "bg-paper text-secondary",
        SIZES[size],
      ].join(" ")}
    >
      {personInitials(fullName)}
    </span>
  );
}
