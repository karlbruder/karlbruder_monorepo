import { CompetitionRequestError } from "@/features/brackets/api/competition";
import { competitionErrors } from "@/locales/competition-errors";
import { competitionErrorKeys } from "@/features/brackets/utils/competition-error-keys";

export function competitionErrorKey(error: unknown): keyof typeof competitionErrors.en {
  let key: keyof typeof competitionErrors.en = "unknown";
  if (error instanceof CompetitionRequestError) {
    const code = error.code ?? "";
    if (Object.hasOwn(competitionErrorKeys, code)) key = competitionErrorKeys[code];
    else if (code === "PAIRING_AUTHORIZATION_REQUIRED") key = "pairingAuthorizationRequired";
    else if (error.status === 401 || error.status === 403) key = "unauthorized";
  }
  return key;
}
