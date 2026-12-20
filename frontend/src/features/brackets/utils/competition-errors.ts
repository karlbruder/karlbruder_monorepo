import { CompetitionRequestError } from "@/features/brackets/api/competition";
import { i18n } from "@/lib/i18n";
import { competitionErrorKeys } from "@/features/brackets/utils/competition-error-keys";

export function competitionErrorMessage(error: unknown, en: boolean): string {
  let key = "unknown";
  if (error instanceof CompetitionRequestError) {
    const code = error.code ?? "";
    if (Object.hasOwn(competitionErrorKeys, code)) key = competitionErrorKeys[code];
    else if (code === "PAIRING_AUTHORIZATION_REQUIRED") key = "pairingAuthorizationRequired";
    else if (error.status === 401 || error.status === 403) key = "unauthorized";
  }
  return i18n.t(key, { lng: en ? "en" : "pt", ns: "competitionErrors" });
}
