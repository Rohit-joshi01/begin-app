import type { Route } from "./+types/signup";
import { buildSeoMeta } from "~/lib/seo";
import { AuthShell } from "~/features/auth/AuthShell";
import { PasswordAuthForm } from "~/features/auth/PasswordAuthForm";
import {
  guestOnlyLoader,
  passwordAuthAction,
} from "~/features/auth/authRoute.server";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Sign up — Begin",
    description: "Join your campus on Begin. Make a page and find your people.",
    path: location.pathname,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return guestOnlyLoader(request);
}

export async function action({ request }: Route.ActionArgs) {
  return passwordAuthAction(request, "signup");
}

export default function SignupPage() {
  return (
    <AuthShell
      topPrompt="Already on begin?"
      topActionLabel="Log in"
      topActionTo="/login"
    >
      <PasswordAuthForm
        mode="signup"
        heading="Join your campus"
        subtext="Make a page. Find your people."
        submitLabel="Create account"
        loadingLabel="Creating account..."
      />
    </AuthShell>
  );
}
