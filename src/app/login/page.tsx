import { prisma } from "@/lib/db";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const configured = await prisma.authState.findUnique({ where: { id: 1 } });

  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <p className="brand-mark">KYB</p>
        <h1 id="login-title">Welcome to KYB</h1>
        <p className="section-desc">Local business manager</p>
        {configured ? (
          <LoginForm />
        ) : (
          <p role="status" className="setup-notice">
            KYB is not set up yet. Run the setup command on the KYB computer.
          </p>
        )}
        <p className="recovery-hint">
          Forgot your password? Run the reset command in the README.
        </p>
      </section>
    </main>
  );
}
