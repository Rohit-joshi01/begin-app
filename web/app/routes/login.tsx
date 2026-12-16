import type { Route } from "./+types/login";
import { buildSeoMeta } from "~/lib/seo";
import { AuthShell } from "~/features/auth/AuthShell";
import { PasswordAuthForm } from "~/features/auth/PasswordAuthForm";
import {
  guestOnlyLoader,
  passwordAuthAction,
} from "~/features/auth/authRoute.server";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Log in — Begin",
    description: "Log in to Begin with your email and password or Google.",
    path: location.pathname,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return guestOnlyLoader(request);
}

export async function action({ request }: Route.ActionArgs) {
  return passwordAuthAction(request, "login");
}

export default function LoginPage() {
  return (
    <AuthShell
      topPrompt="New to begin?"
      topActionLabel="Sign up"
      topActionTo="/signup"
    >
      <PasswordAuthForm
        mode="login"
        heading="Welcome back"
        subtext="Sign in with your email and password."
        submitLabel="Log in"
        loadingLabel="Logging in..."
      />
    </AuthShell>
  );
}
