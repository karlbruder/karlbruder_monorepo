export type CatalogAuthOutcome = "success" | "invalid" | "unavailable" | "pending";

let catalogAuthOutcome: CatalogAuthOutcome = "success";

export function prepareCatalogAuthOutcome(outcome: CatalogAuthOutcome) {
  catalogAuthOutcome = outcome;
}

function catalogAuthError(code: string, message: string, name = "AuthApiError", status = 400) {
  return { __isAuthError: true, name, message, status, code };
}

async function catalogAuthResult() {
  if (catalogAuthOutcome === "pending") await new Promise(() => {});
  if (catalogAuthOutcome === "unavailable") {
    return { data: { user: null, session: null }, error: catalogAuthError("unexpected_failure", "Service temporarily unavailable", "AuthRetryableFetchError", 503) };
  }
  if (catalogAuthOutcome === "invalid") {
    return { data: { user: null, session: null }, error: catalogAuthError("invalid_credentials", "Invalid login credentials") };
  }
  return { data: { user: { id: "catalog", email: "athlete@example.test" }, session: { access_token: "catalog-token" } }, error: null };
}

export async function getSession() {
  return { data: { session: null }, error: null };
}

export function onAuthStateChange() {
  return { data: { subscription: { unsubscribe() {} } } };
}

export async function signInWithOAuth() {
  return { data: { provider: "google", url: null }, error: null };
}

export async function signOut() {
  return { error: null };
}

export async function signUp() {
  return catalogAuthResult();
}

export async function signInWithPassword() {
  return catalogAuthResult();
}

export async function resetPasswordForEmail() {
  const result = await catalogAuthResult();
  return { data: {}, error: result.error };
}

export async function updateUser() {
  return catalogAuthResult();
}

export async function verifyOtp() {
  if (catalogAuthOutcome === "invalid") {
    return { data: { user: null, session: null }, error: catalogAuthError("otp_expired", "Token has expired or is invalid") };
  }
  return catalogAuthResult();
}

export async function resend() {
  const result = await catalogAuthResult();
  return { data: {}, error: result.error };
}
