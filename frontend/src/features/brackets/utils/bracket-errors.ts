import { BracketRequestError } from "@/features/brackets/api/bracket";
import { bracketErrors } from "@/locales/bracket-errors";
import { bracketErrorKeys } from "@/features/brackets/utils/bracket-error-keys";

export function bracketErrorKey(error: unknown): keyof typeof bracketErrors.en {
  let key: keyof typeof bracketErrors.en = "unknown";
  if (error instanceof BracketRequestError) {
    const code = error.code ?? "";
    if (Object.hasOwn(bracketErrorKeys, code)) key = bracketErrorKeys[code];
    else if (code === "PAIRING_AUTHORIZATION_REQUIRED") key = "pairingAuthorizationRequired";
    else if (error.status === 401 || error.status === 403) key = "unauthorized";
  }
  return key;
}
