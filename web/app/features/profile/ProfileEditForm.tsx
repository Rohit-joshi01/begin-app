import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import {
  COLLEGES,
  profileEditSchema,
  STARTUP_STAGES,
  STUDY_YEARS,
  type AuthProfile,
  type OnboardingRole,
} from "@shared";
import { Button, Input } from "~/components/ui";

type FormInput = z.input<typeof profileEditSchema>;
export type ProfileEditValues = z.output<typeof profileEditSchema>;

const ROLE_OPTIONS: Array<{ id: OnboardingRole; label: string }> = [
  { id: "FOUNDER", label: "Founder" },
  { id: "JOINER", label: "Builder" },
  { id: "BOTH", label: "Both" },
];

const selectClass =
  "w-full h-11 px-3 rounded-[8px] bg-white text-ink text-[14px] border border-line focus:border-ink focus:outline-none";

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-medium text-ink mb-1.5">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-[13px] font-medium text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function toFormDefaults(profile: AuthProfile): FormInput {
  return {
    role: profile.role ?? "JOINER",
    fullName: profile.fullName,
    college: profile.college,
    city: profile.city,
    branch: profile.branch,
    year: profile.year,
    skills: profile.skills,
    hoursPerWeek: profile.hoursPerWeek ?? "",
    currentGoal: profile.currentGoal,
    bio: profile.bio,
    pastWork: profile.pastWork.map((p) => ({
      title: p.title,
      url: p.url || "",
      linkType: p.linkType || "Portfolio",
      description: p.description || "",
    })),
    startupName: profile.founderDetails?.startupName || "",
    stage: (profile.founderDetails?.stage || "") as FormInput["stage"],
  };
}

/**
 * Edit form for your own profile. Validates with the shared zod schema
 * (the same rules the backend applies) and hands clean values to onSubmit.
 */
export function ProfileEditForm({
  profile,
  submitting,
  serverError,
  onSubmit,
  onCancel,
}: {
  profile: AuthProfile;
  submitting: boolean;
  serverError?: string;
  onSubmit: (values: ProfileEditValues) => void;
  onCancel: () => void;
}) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<FormInput, unknown, ProfileEditValues>({
    resolver: zodResolver(profileEditSchema),
    defaultValues: toFormDefaults(profile),
  });
  const pastWork = useFieldArray({ control, name: "pastWork" });
  const [skillDraft, setSkillDraft] = useState("");

  const role = useWatch({ control, name: "role" });
  const skills = useWatch({ control, name: "skills" }) ?? [];
  const showFounderFields = role === "FOUNDER" || role === "BOTH";

  const addSkill = () => {
    const clean = skillDraft.trim().replace(/\s+/g, " ");
    if (!clean) return;
    const exists = skills.some((s) => s.toLowerCase() === clean.toLowerCase());
    if (!exists && skills.length < 15) {
      setValue("skills", [...skills, clean], { shouldValidate: true, shouldDirty: true });
    }
    setSkillDraft("");
  };

  const collegeField = register("college");

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="rounded-[20px] border border-line p-5 sm:p-8 space-y-5">
      <fieldset>
        <legend className="block text-[13px] font-medium text-ink mb-2">How you're joining</legend>
        <div className="flex flex-wrap gap-2">
          {ROLE_OPTIONS.map((option) => (
            <label
              key={option.id}
              className={[
                "cursor-pointer rounded-full border px-4 py-2 text-[14px]",
                role === option.id ? "border-ink bg-ink text-white" : "border-line text-ink hover:border-ink",
              ].join(" ")}
            >
              <input type="radio" value={option.id} {...register("role")} className="sr-only" />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Field id="pf-name" label="Full name" error={errors.fullName?.message}>
        <Input id="pf-name" {...register("fullName")} />
      </Field>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field id="pf-college" label="College" error={errors.college?.message}>
          <select
            id="pf-college"
            className={selectClass}
            {...collegeField}
            onChange={(e) => {
              collegeField.onChange(e);
              const match = COLLEGES.find((c) => c.name === e.target.value);
              if (match) setValue("city", match.city);
            }}
          >
            <option value="">Select your college</option>
            {COLLEGES.map((c) => (
              <option key={c.name} value={c.name}>{c.name}</option>
            ))}
          </select>
        </Field>
        <Field id="pf-city" label="City" error={errors.city?.message}>
          <Input id="pf-city" {...register("city")} />
        </Field>
        <Field id="pf-branch" label="Branch / Course" error={errors.branch?.message}>
          <Input id="pf-branch" placeholder="e.g. Computer Science" {...register("branch")} />
        </Field>
        <Field id="pf-year" label="Year of study" error={errors.year?.message}>
          <select id="pf-year" className={selectClass} {...register("year")}>
            <option value="">Select year</option>
            {STUDY_YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </Field>
      </div>

      <Field id="pf-skill" label="Skills" error={errors.skills?.message}>
        <div className="flex gap-2">
          <Input
            id="pf-skill"
            placeholder="Type a skill and press Enter"
            value={skillDraft}
            maxLength={40}
            onChange={(e) => setSkillDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addSkill();
              }
            }}
          />
          <Button type="button" variant="secondary" onClick={addSkill} disabled={!skillDraft.trim()}>
            Add
          </Button>
        </div>
        {skills.length > 0 ? (
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {skills.map((skill) => (
              <li key={skill} className="inline-flex items-center gap-1.5 rounded-full bg-paper border border-line px-3 py-1 text-[13px] text-ink">
                {skill}
                <button
                  type="button"
                  aria-label={`Remove ${skill}`}
                  onClick={() => setValue("skills", skills.filter((s) => s !== skill), { shouldValidate: true, shouldDirty: true })}
                  className="text-secondary hover:text-ink cursor-pointer leading-none"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </Field>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field id="pf-hours" label="Hours per week" error={errors.hoursPerWeek?.message}>
          <Input id="pf-hours" type="number" min={1} max={80} placeholder="e.g. 8" {...register("hoursPerWeek")} />
        </Field>
        <Field id="pf-goal" label="Right now (current goal)" error={errors.currentGoal?.message}>
          <Input id="pf-goal" maxLength={140} placeholder="e.g. Looking for a co-founder" {...register("currentGoal")} />
        </Field>
      </div>

      <Field id="pf-bio" label="Bio" error={errors.bio?.message}>
        <textarea
          id="pf-bio"
          rows={3}
          maxLength={300}
          className="w-full rounded-[8px] border border-line bg-white px-4 py-2.5 text-[14px] text-ink focus:border-ink focus:outline-none"
          {...register("bio")}
        />
      </Field>

      {showFounderFields ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field id="pf-startup" label="Startup name" error={errors.startupName?.message}>
            <Input id="pf-startup" maxLength={100} {...register("startupName")} />
          </Field>
          <Field id="pf-stage" label="Startup stage" error={errors.stage?.message}>
            <select id="pf-stage" className={selectClass} {...register("stage")}>
              <option value="">Select stage</option>
              {STARTUP_STAGES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
      ) : null}

      <fieldset>
        <div className="flex items-center justify-between mb-2">
          <legend className="text-[13px] font-medium text-ink">Past work</legend>
          {pastWork.fields.length < 10 ? (
            <button
              type="button"
              onClick={() =>
                pastWork.append({
                  title: "",
                  url: "",
                  linkType: "Portfolio",
                  description: "",
                })
              }
              className="text-[12px] font-medium text-ink underline cursor-pointer"
            >
              + Add project
            </button>
          ) : null}
        </div>
        <div className="space-y-2.5">
          {pastWork.fields.map((field, index) => (
            <div key={field.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
              <div className="sm:col-span-5">
                <Input
                  placeholder="Project title"
                  aria-label={`Past work ${index + 1} title`}
                  error={errors.pastWork?.[index]?.title?.message}
                  {...register(`pastWork.${index}.title`)}
                />
              </div>
              <div className="sm:col-span-6">
                <Input
                  type="url"
                  placeholder="https://..."
                  aria-label={`Past work ${index + 1} URL`}
                  error={errors.pastWork?.[index]?.url?.message}
                  {...register(`pastWork.${index}.url`)}
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  aria-label={`Remove past work ${index + 1}`}
                  onClick={() => pastWork.remove(index)}
                  className="h-11 px-2 text-secondary hover:text-ink cursor-pointer"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      {serverError ? (
        <p role="alert" className="rounded-[8px] border border-tomato bg-paper px-3.5 py-2.5 text-[13px] font-medium text-ink">
          {serverError}
        </p>
      ) : null}

      <div className="flex gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : "Save changes"}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
