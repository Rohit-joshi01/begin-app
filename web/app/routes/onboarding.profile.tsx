import { useEffect, useState } from "react";
import { data, Link, redirect, useFetcher } from "react-router";
import {
  COLLEGES,
  onboardingProfileSchema,
  STARTUP_STAGES,
  STUDY_YEARS,
  type OnboardingProfileInput,
  type PastWorkItem,
} from "@shared";
import type { Route } from "./+types/onboarding.profile";
import { Button, Input } from "~/components/ui";
import { buildSeoMeta } from "~/lib/seo";
import { appendSetCookies, saveOnboardingProfile } from "~/lib/api.server";
import { requireOnboardingStepLoader } from "~/features/auth/authRoute.server";
import { OnboardingShell } from "~/features/onboarding/OnboardingShell";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Complete your profile — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return requireOnboardingStepLoader(request, "profile");
}

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const rawPayload = String(formData.get("payload") || "{}");

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawPayload);
  } catch {
    return data(
      { success: false, message: "Invalid form submission." },
      { status: 400 },
    );
  }

  const parsed = onboardingProfileSchema.safeParse(parsedBody);
  if (!parsed.success) {
    return data(
      {
        success: false,
        message:
          parsed.error.issues[0]?.message || "Please check your profile fields.",
      },
      { status: 400 },
    );
  }

  const result = await saveOnboardingProfile(request, parsed.data);
  const headers = appendSetCookies(new Headers(), result.setCookieHeaders);

  if (result.loggedOut) {
    return redirect("/login", { headers });
  }

  if (result.status === 200 && result.data.success) {
    return redirect("/onboarding/companion", { headers });
  }

  return data(result.data, { status: result.status, headers });
}

export default function OnboardingProfilePage({
  loaderData,
}: Route.ComponentProps) {
  const { user } = loaderData;
  const profile = user.profile;
  const role = profile?.role;
  const showFounderFields = role === "FOUNDER" || role === "BOTH";
  const draftKey = `begin:onboarding:profile:${user.id}`;

  const fetcher = useFetcher<{ success: boolean; message?: string }>();
  const isSubmitting = fetcher.state !== "idle";

  const [fullName, setFullName] = useState(profile?.fullName || "");
  const [college, setCollege] = useState(profile?.college || "");
  const [city, setCity] = useState(profile?.city || "");
  const [branch, setBranch] = useState(profile?.branch || "");
  const [year, setYear] = useState(profile?.year || "");
  const [skills, setSkills] = useState<string[]>(profile?.skills || []);
  const [skillDraft, setSkillDraft] = useState("");

  const [showMore, setShowMore] = useState(
    Boolean(
      profile?.hoursPerWeek ||
        profile?.currentGoal ||
        profile?.bio ||
        (profile?.pastWork && profile.pastWork.length > 0) ||
        profile?.founderDetails?.startupName,
    ),
  );
  const [hoursPerWeek, setHoursPerWeek] = useState<string>(
    profile?.hoursPerWeek ? String(profile.hoursPerWeek) : "",
  );
  const [currentGoal, setCurrentGoal] = useState(profile?.currentGoal || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [pastWork, setPastWork] = useState<PastWorkItem[]>(
    profile?.pastWork || [],
  );
  const [startupName, setStartupName] = useState(
    profile?.founderDetails?.startupName || "",
  );
  const [stage, setStage] = useState(profile?.founderDetails?.stage || "");
  const [clientError, setClientError] = useState<string | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(false);

  // Restore typed values when navigating back from step 2 -> step 1 -> step 2.
  // sessionStorage only exists in the browser, so this must run after
  // hydration; reading it during render would cause a hydration mismatch.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(draftKey);
      if (saved) {
        const d = JSON.parse(saved) as Partial<OnboardingProfileInput>;
        if (typeof d.fullName === "string") setFullName(d.fullName);
        if (typeof d.college === "string") setCollege(d.college);
        if (typeof d.city === "string") setCity(d.city);
        if (typeof d.branch === "string") setBranch(d.branch);
        if (typeof d.year === "string") setYear(d.year);
        if (Array.isArray(d.skills)) setSkills(d.skills);
        if (d.hoursPerWeek !== undefined && d.hoursPerWeek !== null) {
          setHoursPerWeek(String(d.hoursPerWeek));
        }
        if (typeof d.currentGoal === "string") setCurrentGoal(d.currentGoal);
        if (typeof d.bio === "string") setBio(d.bio);
        if (Array.isArray(d.pastWork)) setPastWork(d.pastWork);
        if (typeof d.startupName === "string") setStartupName(d.startupName);
        if (typeof d.stage === "string") setStage(d.stage);
      }
    } catch {
      // ignore storage errors
    } finally {
      setDraftHydrated(true);
    }
  }, [draftKey]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!draftHydrated) return;
    try {
      window.sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          fullName,
          college,
          city,
          branch,
          year,
          skills,
          hoursPerWeek,
          currentGoal,
          bio,
          pastWork,
          startupName,
          stage,
        }),
      );
    } catch {
      // ignore storage errors
    }
  }, [
    draftHydrated,
    draftKey,
    fullName,
    college,
    city,
    branch,
    year,
    skills,
    hoursPerWeek,
    currentGoal,
    bio,
    pastWork,
    startupName,
    stage,
  ]);

  const handleCollegeChange = (nextCollege: string) => {
    setCollege(nextCollege);
    const match = COLLEGES.find((c) => c.name === nextCollege);
    if (match) {
      setCity(match.city);
    }
  };

  const addSkill = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (skills.includes(clean)) {
      setSkillDraft("");
      return;
    }
    if (skills.length >= 15) {
      setClientError("You can add up to 15 skills.");
      return;
    }
    setSkills((prev) => [...prev, clean]);
    setSkillDraft("");
    setClientError(null);
  };

  const removeSkill = (skillToRemove: string) => {
    setSkills((prev) => prev.filter((s) => s !== skillToRemove));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const pendingSkills = skillDraft.trim()
      ? [...new Set([...skills, skillDraft.trim()])]
      : skills;

    const payload = {
      fullName,
      college,
      city,
      branch,
      year,
      skills: pendingSkills,
      hoursPerWeek: hoursPerWeek === "" ? "" : Number(hoursPerWeek),
      currentGoal,
      bio,
      pastWork: pastWork.filter((p) => p.title.trim() || p.url?.trim()),
      startupName,
      stage,
    };

    const validated = onboardingProfileSchema.safeParse(payload);
    if (!validated.success) {
      setClientError(
        validated.error.issues[0]?.message || "Please check your profile.",
      );
      return;
    }

    setClientError(null);
    try {
      window.sessionStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    fetcher.submit(
      { payload: JSON.stringify(validated.data) },
      { method: "post" },
    );
  };

  const errorMessage =
    clientError ||
    (fetcher.data && !fetcher.data.success ? fetcher.data.message : undefined);

  return (
    <OnboardingShell stepLabel="Step 2 of 3">
      <div className="flex items-center justify-between gap-3 mb-4">
        <Link
          to="/onboarding/role"
          className="text-[13px] font-medium text-secondary hover:text-ink"
        >
          ← Back
        </Link>
      </div>

      <h1 className="type-section text-[30px] leading-[36px] text-ink">
        Tell your campus about you
      </h1>
      <p className="mt-1.5 text-[14px] text-secondary">
        This helps people nearby know what you can help with.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="onb-fullName"
            className="block text-[13px] font-medium text-ink mb-1.5"
          >
            Full name
          </label>
          <Input
            id="onb-fullName"
            type="text"
            placeholder="Your name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            disabled={isSubmitting}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="onb-college"
              className="block text-[13px] font-medium text-ink mb-1.5"
            >
              College
            </label>
            <select
              id="onb-college"
              value={college}
              onChange={(e) => handleCollegeChange(e.target.value)}
              disabled={isSubmitting}
              className="w-full h-11 px-3 rounded-[8px] bg-white text-ink text-[14px] border border-line focus:border-ink focus:outline-none"
            >
              <option value="">Select your college</option>
              {COLLEGES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="onb-city"
              className="block text-[13px] font-medium text-ink mb-1.5"
            >
              City
            </label>
            <Input
              id="onb-city"
              type="text"
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="onb-branch"
              className="block text-[13px] font-medium text-ink mb-1.5"
            >
              Branch / Course
            </label>
            <Input
              id="onb-branch"
              type="text"
              placeholder="e.g. Computer Science"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div>
            <label
              htmlFor="onb-year"
              className="block text-[13px] font-medium text-ink mb-1.5"
            >
              Year of study
            </label>
            <select
              id="onb-year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              disabled={isSubmitting}
              className="w-full h-11 px-3 rounded-[8px] bg-white text-ink text-[14px] border border-line focus:border-ink focus:outline-none"
            >
              <option value="">Select year</option>
              {STUDY_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Skills tag chips */}
        <div>
          <label
            htmlFor="onb-skill-input"
            className="block text-[13px] font-medium text-ink mb-1.5"
          >
            Skills <span className="text-secondary font-normal">(at least 1)</span>
          </label>
          <div className="flex gap-2">
            <Input
              id="onb-skill-input"
              type="text"
              placeholder="Type a skill and press Enter"
              value={skillDraft}
              disabled={isSubmitting}
              onChange={(e) => setSkillDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addSkill(skillDraft);
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSubmitting || !skillDraft.trim()}
              onClick={() => addSkill(skillDraft)}
            >
              Add
            </Button>
          </div>

          {skills.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1.5 rounded-full bg-paper border border-line px-3 py-1 text-[13px] text-ink"
                >
                  <span>{skill}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${skill}`}
                    onClick={() => removeSkill(skill)}
                    className="text-secondary hover:text-ink cursor-pointer leading-none"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* Add more (optional) */}
        <div className="pt-2 border-t border-line">
          <button
            type="button"
            aria-expanded={showMore}
            onClick={() => setShowMore((prev) => !prev)}
            className="w-full py-2 flex items-center justify-between text-[13px] font-medium text-ink cursor-pointer"
          >
            <span>Add more (optional)</span>
            <span aria-hidden="true">{showMore ? "−" : "+"}</span>
          </button>

          {showMore ? (
            <div className="mt-3 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="onb-hours"
                    className="block text-[13px] font-medium text-ink mb-1.5"
                  >
                    Hours per week
                  </label>
                  <Input
                    id="onb-hours"
                    type="number"
                    min={1}
                    max={80}
                    placeholder="e.g. 8"
                    value={hoursPerWeek}
                    onChange={(e) => setHoursPerWeek(e.target.value)}
                    disabled={isSubmitting}
                  />
                </div>

                <div>
                  <label
                    htmlFor="onb-goal"
                    className="block text-[13px] font-medium text-ink mb-1.5"
                  >
                    Current goal
                  </label>
                  <Input
                    id="onb-goal"
                    type="text"
                    placeholder="e.g. Looking for a co-founder"
                    value={currentGoal}
                    onChange={(e) => setCurrentGoal(e.target.value)}
                    disabled={isSubmitting}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="onb-bio"
                  className="block text-[13px] font-medium text-ink mb-1.5"
                >
                  Bio
                </label>
                <textarea
                  id="onb-bio"
                  rows={3}
                  maxLength={300}
                  placeholder="What are you working on or curious about?"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-[8px] border border-line bg-white px-4 py-2.5 text-[14px] text-ink placeholder:text-secondary/60 focus:border-ink focus:outline-none"
                />
              </div>

              {showFounderFields ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="onb-startup"
                      className="block text-[13px] font-medium text-ink mb-1.5"
                    >
                      Startup name
                    </label>
                    <Input
                      id="onb-startup"
                      type="text"
                      placeholder="e.g. Canteen queue"
                      value={startupName}
                      onChange={(e) => setStartupName(e.target.value)}
                      disabled={isSubmitting}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="onb-stage"
                      className="block text-[13px] font-medium text-ink mb-1.5"
                    >
                      Startup stage
                    </label>
                    <select
                      id="onb-stage"
                      value={stage}
                      onChange={(e) => setStage(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full h-11 px-3 rounded-[8px] bg-white text-ink text-[14px] border border-line focus:border-ink focus:outline-none"
                    >
                      <option value="">Select stage</option>
                      {STARTUP_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : null}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] font-medium text-ink">
                    Past work
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPastWork((prev) =>
                        prev.length < 10
                          ? [
                              ...prev,
                              {
                                title: "",
                                url: "",
                                linkType: "Portfolio",
                                description: "",
                              },
                            ]
                          : prev,
                      )
                    }
                    className="text-[12px] font-medium text-ink underline cursor-pointer"
                  >
                    + Add project
                  </button>
                </div>

                <div className="space-y-2.5">
                  {pastWork.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start"
                    >
                      <div className="sm:col-span-5">
                        <Input
                          type="text"
                          placeholder="Project title"
                          aria-label={`Past work ${idx + 1} title`}
                          value={item.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPastWork((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, title: val } : p,
                              ),
                            );
                          }}
                        />
                      </div>
                      <div className="sm:col-span-6">
                        <Input
                          type="url"
                          placeholder="https://..."
                          aria-label={`Past work ${idx + 1} URL`}
                          value={item.url || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPastWork((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, url: val } : p,
                              ),
                            );
                          }}
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          aria-label={`Remove past work ${idx + 1}`}
                          onClick={() =>
                            setPastWork((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="h-11 px-2 text-secondary hover:text-ink cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="rounded-[8px] border border-tomato bg-paper px-3.5 py-2.5 text-[13px] font-medium text-ink"
          >
            {errorMessage}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitting}
          className="w-full"
        >
          {isSubmitting ? "Saving..." : "Save and continue"}
        </Button>
      </form>
    </OnboardingShell>
  );
}
