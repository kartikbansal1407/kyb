import { prisma } from "@/lib/db";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const configured = await prisma.authState.findUnique({ where: { id: 1 } });

  return (
    <main className="flex min-h-screen items-center justify-center bg-secondary px-4 py-8">
      <section
        className="w-full max-w-md rounded-xl border border-background bg-white p-8 shadow-lg"
        aria-labelledby="login-title"
      >
        <div className="flex items-center gap-2 mb-2">
          <span className="font-bold text-primary text-xl tracking-tight">KYB</span>
        </div>
        <h1 id="login-title" className="text-xl font-bold text-foreground mb-1">Welcome back</h1>
        <p className="text-sm text-muted-foreground mb-6">Sign in to your business account</p>
        {configured ? (
          <LoginForm />
        ) : (
          <p role="status" className="rounded-lg bg-warning/10 border border-warning/20 px-3 py-2 text-sm font-medium text-warning mb-4">
            KYB is not set up yet. Run the setup command on the KYB computer.
          </p>
        )}
        <p className="text-xs text-muted-foreground mt-6">
          Forgot your password? Run the reset command in the README.
        </p>
      </section>
    </main>
  );
}
