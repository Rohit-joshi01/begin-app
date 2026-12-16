import type { FitReason } from "@shared";
import type { ReactNode } from "react";
import { PersonAvatar } from "./PersonAvatar";
import { joinParts, linkDomain } from "./params";

export interface ProfileFields {
  fullName: string;
  year: string;
  branch: string;
  college: string;
  bio: string;
  hoursPerWeek: number | null;
  currentGoal: string;
  skills: string[];
  pastWork: Array<{ title: string; url: string }>;
}

function Label({ children }: { children: ReactNode }) {
  return <div className="text-[13px] text-secondary">{children}</div>;
}

/**
 * The profile panel. Used for other people on /app/people and for your own
 * profile on /app/profile, so you see yourself the way others do.
 * Sections with no data are left out rather than filled with placeholders.
 */
export function PersonProfile({
  person,
  fit = [],
  actions,
  pinActions = false,
  headingLevel = "h2",
}: {
  person: ProfileFields;
  fit?: FitReason[];
  actions?: ReactNode;
  /** Keep the actions visible at the bottom when shown in a scrolling side panel (desktop). */
  pinActions?: boolean;
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;
  const subtitle = joinParts(person.year, person.branch, person.college);

  return (
    <article className="rounded-[20px] bg-paper p-5 sm:p-10">
      <header className="flex items-center gap-4 sm:gap-6">
        <PersonAvatar fullName={person.fullName} size="lg" tone="ink" />
        <div className="min-w-0">
          <Heading className="font-display text-[26px] leading-[32px] sm:text-[34px] sm:leading-[40px] tracking-[-0.02em] text-ink break-words">
            {person.fullName}
          </Heading>
          {subtitle ? <p className="mt-1 text-[15px] sm:text-[16px] text-secondary">{subtitle}</p> : null}
        </div>
      </header>

      {fit.length > 0 ? (
        <section aria-label="Why you might fit" className="mt-6 sm:mt-7 rounded-[12px] bg-white p-4 sm:p-5">
          <Label>Why you might fit</Label>
          <p className="mt-1.5 text-[15px] leading-[24px] text-ink">
            {fit.map((reason) => reason.text).join(" ")}
          </p>
        </section>
      ) : null}

      {person.bio ? (
        <p className="mt-6 sm:mt-7 text-[16px] leading-[26px] text-ink whitespace-pre-line">{person.bio}</p>
      ) : null}

      {person.hoursPerWeek || person.currentGoal ? (
        <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {person.hoursPerWeek ? (
            <div>
              <dt><Label>Time each week</Label></dt>
              <dd className="mt-0.5 text-[16px] text-ink">
                {`About ${person.hoursPerWeek} ${person.hoursPerWeek === 1 ? "hour" : "hours"}`}
              </dd>
            </div>
          ) : null}
          {person.currentGoal ? (
            <div>
              <dt><Label>Right now</Label></dt>
              <dd className="mt-0.5 text-[16px] text-ink">{person.currentGoal}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {person.skills.length > 0 ? (
        <section className="mt-6">
          <Label>Can help with</Label>
          <ul className="mt-2 flex flex-wrap gap-2">
            {person.skills.map((skill) => (
              <li key={skill} className="rounded-full bg-[#EDEDEA] px-3.5 py-1.5 text-[14px] text-ink">
                {skill}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {person.pastWork.length > 0 ? (
        <section className="mt-6">
          <Label>Past work</Label>
          <ul className="mt-1">
            {person.pastWork.map((item, index) => {
              const domain = linkDomain(item.url || "");
              return (
                <li key={`${item.title}-${index}`} className="flex items-baseline justify-between gap-4 py-1.5">
                  <span className="text-[16px] text-ink min-w-0 break-words">{item.title}</span>
                  {domain ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-[14px] text-secondary underline-offset-2 hover:underline hover:text-ink"
                    >
                      {domain}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {actions ? (
        <div
          className={[
            "mt-8 flex flex-wrap gap-3",
            pinActions
              ? "lg:sticky lg:bottom-0 lg:z-10 lg:-mx-10 lg:-mb-10 lg:px-10 lg:py-5 lg:bg-paper lg:border-t lg:border-line/70"
              : "",
          ].join(" ")}
        >
          {actions}
        </div>
      ) : null}
    </article>
  );
}
