import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useManageTournamentDocument } from "@/features/tournament/staff/hooks/use-staff-tournament-documents";
import { apiFetch } from "@/lib/api-client";
import { endSessionScope } from "@/lib/session-scope";
import { uploadFileToPresignedUrl } from "@/features/tournament/api/presigned-upload";
vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }));
vi.mock("@/features/tournament/api/presigned-upload", () => ({ uploadFileToPresignedUrl: vi.fn() }));

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...renderHook(() => useManageTournamentDocument("staff-1", 7, 42), { wrapper }), client };
}

describe("staff tournament document changes", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => endSessionScope());

  it("renames and removes by document identity and invalidates current views", async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response(null, { status: 204 }));
    const { result, client } = setup();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await act(async () => { await result.current.mutateAsync({ action: "rename", title: " Rules " }); });
    expect(apiFetch).toHaveBeenCalledWith("/staff/tournaments/7/documents/42", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ title: "Rules" }) }), expect.objectContaining({ expectedAccountId: "staff-1" }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["staff-policy-documents", "staff-1", 7] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["additional-tournament-documents", "staff-1", 7] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["tournaments"] });
    await act(async () => { await result.current.mutateAsync({ action: "remove" }); });
    expect(apiFetch).toHaveBeenLastCalledWith("/staff/tournaments/7/documents/42", expect.objectContaining({ method: "DELETE" }), expect.objectContaining({ expectedAccountId: "staff-1" }));
  });

  it("stages a policy replacement and publishes a version for the same document", async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(Response.json({ storage_key: "staged", upload_url: "https://upload.test", required_headers: {} })).mockResolvedValueOnce(Response.json({ id: 3 }));
    const { result } = setup();
    const file = new File(["file"], "rules.pdf", { type: "application/pdf" });
    await act(async () => { await result.current.mutateAsync({ action: "replace", purpose: "rules", file }); });
    expect(apiFetch).toHaveBeenNthCalledWith(1, "/staff/tournaments/7/policy-documents/rules/upload-url", expect.objectContaining({ method: "POST" }), expect.anything());
    expect(uploadFileToPresignedUrl).toHaveBeenCalledWith("https://upload.test", file, {});
    expect(apiFetch).toHaveBeenNthCalledWith(2, "/staff/tournaments/7/documents/42/versions", expect.objectContaining({ method: "POST", body: JSON.stringify({ storage_key: "staged", original_file_name: "rules.pdf" }) }), expect.anything());
  });

  it("does not publish a staged upload after the account changes", async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(Response.json({ storage_key: "staged", upload_url: "https://upload.test", required_headers: {} }));
    vi.mocked(uploadFileToPresignedUrl).mockImplementationOnce(async () => { endSessionScope(); });
    const { result } = setup();
    await act(async () => { await expect(result.current.mutateAsync({ action: "replace", file: new File(["x"], "guide.pdf") })).rejects.toMatchObject({ name: "AbortError" }); });
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });
});
