import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import "@/lib/i18n";
import type { AppLanguage } from "@/lib/i18n";
import { useMessageDraftFiles } from "@/features/messaging/hooks/use-message-draft-files";

it("updates an existing file validation error when the language changes", async () => {
  const editor = { current: null };
  const { result, rerender } = renderHook(
    ({ language }: { language: AppLanguage }) => useMessageDraftFiles("staff", language, editor),
    { initialProps: { language: "pt" as AppLanguage } },
  );
  await act(async () => { await result.current.addFile(new File(["x"], "test.html", { type: "text/html" }), "attachment"); });
  expect(result.current.fileError).toBe("Escolha um arquivo PDF, PNG ou JPEG.");
  rerender({ language: "en" });
  expect(result.current.fileError).toBe("Choose a PDF, PNG or JPEG file.");
});
