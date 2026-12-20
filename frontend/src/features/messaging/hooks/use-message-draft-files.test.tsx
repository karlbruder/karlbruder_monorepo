import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { i18n } from "@/lib/i18n";
import { useMessageDraftFiles } from "@/features/messaging/hooks/use-message-draft-files";

it("updates an existing file validation error when the language changes", async () => {
  const editor = { current: null };
  const { result, rerender } = renderHook(() => useMessageDraftFiles("staff", editor));
  await act(async () => { await result.current.addFile(new File(["x"], "test.html", { type: "text/html" }), "attachment"); });
  expect(result.current.fileError).toBe("Escolha um arquivo PDF, PNG ou JPEG.");
  await act(async () => { await i18n.changeLanguage("en"); });
  rerender();
  expect(result.current.fileError).toBe("Choose a PDF, PNG or JPEG file.");
});
