import { BracketsHome } from "@/features/brackets/components/brackets-home";
import { ApplicationFooter } from "@/components/application-footer";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";

export default function BracketsRoute() {
  const { session, authReady } = useAuthSession();

  return (
    <div className="application-page">
      <main className="brackets-page">
        <BracketsHome
          authReady={authReady}
          viewerId={session?.user.id}
          viewerRole={session?.user.app_metadata?.karlbruder_role}
        />
      </main>

      <ApplicationFooter />
    </div>
  );
}
