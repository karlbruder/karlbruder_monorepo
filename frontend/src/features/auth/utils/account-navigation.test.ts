import { describe, expect, it } from "vitest";
import { getReturnToPath } from "@/features/auth/utils/account-navigation";

describe("getReturnToPath", () => {
  it.each([
    "/",
    "/account/password",
    "/tournaments/registration?tournament_id=42&source=landing#details",
    "/tournaments/registration?label=two%20words&next=%2Fregistrations",
  ])("preserves the internal path and its query exactly: %s", (path) => {
    expect(getReturnToPath(new URLSearchParams({ returnTo: path }))).toBe(path);
  });

  it.each([
    "", "https://external.invalid", "//external.invalid", "javascript:alert(1)",
    "registrations", "/\\external.invalid", "/\\\\external.invalid", "/path\\child",
    "/\n/external.invalid", "/\t/external.invalid", "/\r/external.invalid",
    "/path\u0000", "/path\u007f", "/path with spaces", " /registrations",
  ])("rejects unsafe or ambiguous navigation input: %j", (path) => {
    expect(getReturnToPath(new URLSearchParams({ returnTo: path }))).toBeNull();
  });

  it("returns no destination when the parameter is absent", () => {
    expect(getReturnToPath(new URLSearchParams())).toBeNull();
  });
});
