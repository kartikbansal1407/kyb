"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { login } from "@/lib/login";
import { requireSession, SESSION_COOKIE } from "@/lib/session";

export async function loginAction(
  _previousState: { error?: string },
  formData: FormData
): Promise<{ error?: string }> {
  const result = await login(formData);
  if (!result.error) redirect("/dashboard");
  return result;
}

export async function logoutAction(): Promise<void> {
  await requireSession();
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
