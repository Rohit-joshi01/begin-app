import type { ReactNode } from "react";
import { Form, Link } from "react-router";
import markUrl from "~/assets/logo/mark.svg";
import { Badge, Button } from "~/components/ui";
import tableUrl from "~/assets/scenes/table.svg";
import chairUrl from "~/assets/places/chair.svg";
import youUrl from "~/assets/characters/you.svg";
import meeraUrl from "~/assets/characters/meera.svg";
import devUrl from "~/assets/characters/dev.svg";
import sanaUrl from "~/assets/characters/sana.svg";
import kabirUrl from "~/assets/characters/kabir.svg";
import farhanUrl from "~/assets/characters/farhan.svg";

interface OnboardingShellProps {
  stepLabel: string;
  children: ReactNode;
}

export function OnboardingShell({ stepLabel, children }: OnboardingShellProps) {
  return (
    <div className="min-h-[100svh] bg-white grid grid-cols-1 lg:grid-cols-12">
      {/* Left column: header + centered form */}
      <div className="lg:col-span-6 flex flex-col justify-between p-5 sm:p-8 lg:p-10">
        <header className="flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-[6px]"
          >
            <img
              src={markUrl}
              alt=""
              aria-hidden="true"
              className="w-[22px] h-[25px] object-contain"
            />
            <span className="font-display font-semibold text-[21px] leading-none tracking-[-0.03em] text-ink">
              begin
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="text-[12px] font-medium text-secondary">
              {stepLabel}
            </span>
            <Form method="post" action="/logout">
              <Button type="submit" variant="secondary" size="sm">
                Log out
              </Button>
            </Form>
          </div>
        </header>

        <main className="my-auto py-8 sm:py-10 mx-auto w-full max-w-[440px]">
          {children}
        </main>

        <div className="h-4" aria-hidden="true" />
      </div>

      {/* Right column: coral panel (hidden on mobile so form comes first) */}
      <aside className="hidden lg:flex lg:col-span-6 p-4 lg:p-5">
        <div className="w-full rounded-[24px] bg-tomato p-10 xl:p-12 flex flex-col justify-between overflow-hidden">
          <div>
            <h2 className="font-display font-semibold text-[40px] xl:text-[46px] leading-[1.06] tracking-[-0.03em] text-ink">
              Your seat is waiting.
            </h2>
            <p className="mt-3 text-[16px] leading-relaxed text-ink/90 max-w-[400px]">
              Make a page and the people near you can find you.
            </p>
          </div>

          <div className="relative w-full max-w-[520px] h-[300px] mx-auto mt-10 select-none">
            <img
              src={kabirUrl}
              alt=""
              aria-hidden="true"
              className="absolute left-[2%] bottom-[84px] h-[116px] w-auto object-contain"
            />
            <img
              src={meeraUrl}
              alt=""
              aria-hidden="true"
              className="absolute left-[16%] bottom-[98px] h-[134px] w-auto object-contain"
            />
            <img
              src={devUrl}
              alt=""
              aria-hidden="true"
              className="absolute left-[36%] bottom-[106px] h-[146px] w-auto object-contain"
            />
            <img
              src={sanaUrl}
              alt=""
              aria-hidden="true"
              className="absolute left-[54%] bottom-[98px] h-[136px] w-auto object-contain"
            />
            <img
              src={farhanUrl}
              alt=""
              aria-hidden="true"
              className="absolute left-[69%] bottom-[86px] h-[112px] w-auto object-contain"
            />

            <img
              src={tableUrl}
              alt=""
              aria-hidden="true"
              className="absolute left-0 bottom-[16px] w-[78%] h-auto object-contain z-10"
            />

            <div className="absolute right-[2%] bottom-[8px] w-[118px] flex flex-col items-center z-20">
              <Badge variant="ink" className="mb-1 rounded-full px-3 py-1">
                Your seat
              </Badge>
              <div className="relative w-full flex justify-center">
                <img
                  src={chairUrl}
                  alt=""
                  aria-hidden="true"
                  className="w-[90px] h-auto object-contain"
                />
                <img
                  src={youUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute -top-6 left-1/2 -translate-x-1/2 h-[116px] w-auto object-contain"
                />
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
