import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { appCopy } from "@/utils/app-copy";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useLanguage } from "@/hooks/use-language";
import { accountRoutes } from "@/config/account-routes";
import EmailVerificationForm from "@/features/auth/components/email-verification-form";
import { isTournamentRegistrationPath, getReturnToPath } from "@/features/auth/utils/account-navigation";

export default function CheckEmailRoute() {
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const returnTo = getReturnToPath(searchParams) ?? "/";
  const email = searchParams.get("email");
  const signUpPath = `${accountRoutes.signUp}?returnTo=${encodeURIComponent(returnTo)}`;
  return (
    <AuthPageFrame
      language={language}
      title={appCopy(language, "Confira seu e-mail")}
      subtitle={appCopy(language, "Confira seu e-mail")}
      showTournamentRegistrationMessage={isTournamentRegistrationPath(returnTo)}
    >
      {email ? (
        <EmailVerificationForm
          language={language}
          returnTo={returnTo}
          email={email}
          onVerified={() => navigate(returnTo, { replace: true })}
        />
      ) : (
        <>
          <p className="account-auth-muted">{appCopy(language, "Não encontramos o e-mail da sua conta. Crie a conta novamente.")}</p>
          <p className="account-auth-switch">
            <Link to={signUpPath}>{appCopy(language, "Voltar para criar conta")}</Link>
          </p>
        </>
      )}
    </AuthPageFrame>
  );
}
