import { redirect } from "react-router";
import { getGoogleAuthRedirectUrl } from "~/lib/api.server";

export async function loader() {
  return redirect(getGoogleAuthRedirectUrl());
}
