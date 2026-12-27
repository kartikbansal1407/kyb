import { prisma } from "@/lib/db";
import { LoginForm } from "./login-form";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const configured = await prisma.authState.findUnique({ where: { id: 1 } });

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <section
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-7 shadow-md"
        aria-labelledby="login-title"
      >
        <div className="mb-5 flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            K
          </span>
          <div>
            <span className="text-base font-bold tracking-tight text-foreground">KYB</span>
            <p className="text-xs text-muted-foreground">Local Business Ledger</p>
          </div>
        </div>

        <h1 id="login-title" className="text-xl font-bold text-foreground">
          Welcome back
        </h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">
          Sign in to your business account
        </p>

        {configured ? (
          <LoginForm />
        ) : (
          <p
            role="status"
            className="mb-4 rounded-lg border border-warning-border bg-warning-light px-3.5 py-2.5 text-sm font-medium text-warning"
          >
            KYB is not set up yet. Run the setup command on the KYB computer.
          </p>
        )}

        <p className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground">
          Forgot your password? Run the reset command in the README.
        </p>
      </section>
    </main>
  );
}
