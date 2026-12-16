import type { PublicPerson } from "@shared";
import { Link } from "react-router";
import { PersonAvatar } from "./PersonAvatar";
import { joinParts } from "./params";

/**
 * One person in the list. The right-hand line is the first fit reason
 * (tomato), else their current goal (grey), else nothing.
 */
export function PersonRow({
  person,
  to,
  selected,
}: {
  person: PublicPerson;
  to: string;
  selected: boolean;
}) {
  const fit = person.fit[0];
  const line = fit?.short || person.currentGoal;

  return (
    <li className="border-b border-line last:border-b-0">
      <Link
        to={to}
        preventScrollReset
        aria-current={selected ? "true" : undefined}
        className={[
          "flex items-center gap-4 px-3 sm:px-4 py-4 my-1 rounded-[12px]",
          "transition-colors duration-[200ms] hover:bg-paper",
          "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink",
          selected ? "bg-paper" : "",
        ].join(" ")}
      >
        <PersonAvatar fullName={person.fullName} />
        <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <div className="text-[17px] font-medium text-ink truncate">{person.fullName}</div>
            <div className="text-[14px] text-secondary truncate">
              {joinParts(person.branch, person.college)}
            </div>
          </div>
          {line ? (
            <div
              className={[
                "mt-1 sm:mt-0 text-[14px] truncate sm:max-w-[45%] sm:text-right",
                fit ? "text-tomato font-medium" : "text-secondary",
              ].join(" ")}
            >
              {line}
            </div>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
