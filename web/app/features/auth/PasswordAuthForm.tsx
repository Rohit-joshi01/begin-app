import { useState } from "react";
import { useFetcher, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  loginAuthSchema,
  signupAuthSchema,
  type LoginAuthInput,
  type SignupAuthInput,
} from "@shared";
import { Button, Input } from "~/components/ui";

interface PasswordAuthFormProps {
  mode: "signup" | "login";
  heading: string;
  subtext: string;
  submitLabel: string;
  loadingLabel: string;
}

export function PasswordAuthForm({
  mode,
  heading,
  subtext,
  submitLabel,
  loadingLabel,
}: PasswordAuthFormProps) {
  const fetcher = useFetcher<{ success: boolean; message?: string }>();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);

  const schema = mode === "signup" ? signupAuthSchema : loginAuthSchema;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupAuthInput | LoginAuthInput>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const isSubmitting = fetcher.state !== "idle";
  const queryError = searchParams.get("error") || undefined;
  const serverError =
    fetcher.data && !fetcher.data.success
      ? fetcher.data.message
      : queryError;

  const onSubmit = (values: SignupAuthInput | LoginAuthInput) => {
    if (isSubmitting) return;
    fetcher.submit(
      { email: values.email, password: values.password },
      { method: "post" },
    );
  };

  return (
    <div>
      <h1 className="type-section text-[32px] leading-[38px] text-ink text-center">
        {heading}
      </h1>
      <p className="mt-2 text-[14px] text-secondary text-center">{subtext}</p>

      <div className="mt-7">
        <a
          href="/auth/google"
          className="w-full h-11 px-4 rounded-[8px] border border-line bg-white text-ink text-[14px] font-medium inline-flex items-center justify-center gap-2.5 hover:border-ink transition-colors duration-[200ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.02 21.18 7.21 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.02 14.03c-.25-.74-.39-1.53-.39-2.35s.14-1.61.39-2.35V6.19H1.01C.37 7.47 0 8.91 0 10.68s.37 3.21 1.01 4.49l4.01-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.02 2.82 1.01 6.91l4.01 3.14c.98-2.95 3.73-5.3 6.98-5.3Z"
            />
          </svg>
          <span>Continue with Google</span>
        </a>
      </div>

      <div className="my-5 flex items-center gap-3" aria-hidden="true">
        <div className="h-px flex-1 bg-line" />
        <span className="text-[12px] text-secondary">or</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <label
            htmlFor={`auth-email-${mode}`}
            className="block text-[13px] font-medium text-ink mb-1.5"
          >
            College email
          </label>
          <Input
            id={`auth-email-${mode}`}
            type="email"
            autoComplete="email"
            placeholder="name@college.edu"
            disabled={isSubmitting}
            error={errors.email?.message}
            {...register("email")}
          />
        </div>

        <div>
          <label
            htmlFor={`auth-password-${mode}`}
            className="block text-[13px] font-medium text-ink mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <Input
              id={`auth-password-${mode}`}
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder={
                mode === "signup" ? "At least 8 characters" : "Your password"
              }
              disabled={isSubmitting}
              error={errors.password?.message}
              className="pr-16"
              {...register("password")}
            />
            <button
              type="button"
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-2.5 h-6 px-2 text-[12px] font-medium text-secondary hover:text-ink cursor-pointer"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {serverError ? (
          <p
            role="alert"
            className="rounded-[8px] border border-tomato bg-paper px-3.5 py-2.5 text-[13px] font-medium text-ink"
          >
            {serverError}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitting}
          className="w-full"
        >
          {isSubmitting ? loadingLabel : submitLabel}
        </Button>
      </form>

      <p className="mt-4 text-[12px] text-secondary text-center">
        You decide what others can see on your profile.
      </p>
    </div>
  );
}
