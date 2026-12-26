"use client";

import { useActionState, useState } from "react";
import { loginAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="space-y-3">
      <Input
        label="Password"
        error={state.error}
        id="password"
        name="password"
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        required
        autoFocus
      />
      <div className="flex items-end justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="text-xs font-medium text-muted-foreground hover:text-primary underline underline-offset-4"
        >
          {showPassword ? "Hide" : "Show"}
        </button>
        <Button variant="primary" type="submit" disabled={pending} className="w-full">
          {pending ? "Checking…" : "Log in"}
        </Button>
      </div>
    </form>
  );
}
