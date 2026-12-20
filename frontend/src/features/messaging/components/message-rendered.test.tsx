import { afterEach, expect, it, vi } from "vitest";
import "@/lib/i18n";
import { render, screen } from "@testing-library/react";
import { MessageRendered } from "@/features/messaging/components/message-rendered";
import { getMessageFile } from "@/features/messaging/api/messages";

vi.mock("@/features/messaging/api/messages", () => ({ getMessageFile: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

it("shows sanitized table content and supported formatting in the review", () => {
  const { container } = render(<MessageRendered userId="staff" language="en" html={'<table><tbody><tr><td><p style="font-size: 18px; color: red">Schedule</p></td></tr></tbody></table><script>unsafe()</script>'} />);
  expect(screen.getByRole("table")).toBeInTheDocument();
  expect(screen.getByText("Schedule")).toHaveStyle({ fontSize: "18px", color: "rgb(255, 0, 0)" });
  expect(container.querySelector("script")).toBeNull();
});

it("preserves safe container and image styles in reviewed content", async () => {
  vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: () => "blob:preview", revokeObjectURL: vi.fn() }));
  vi.mocked(getMessageFile).mockResolvedValue(new Blob(["image"], { type: "image/png" }));
  const file = { id: 1, kind: "inline" as const, file_name: "poster.png", content_type: "image/png", size_bytes: 5, cid: "poster@example.test" };
  render(<MessageRendered userId="staff" language="en" files={[file]} html={'<div style="text-align: center; background-color: black"><p style="color: white">Schedule</p><img src="cid:poster@example.test" alt="Poster" style="width: 120px; margin-left: auto; border-radius: 12px; position: fixed"></div>'} />);
  const image = await screen.findByRole("img", { name: "Poster" });
  expect(image).toHaveStyle({ width: "120px", marginLeft: "auto", borderRadius: "12px" });
  expect(image.style.position).toBe("");
  expect(image.parentElement?.getAttribute("style")).toContain("text-align: center");
  expect(image.parentElement?.getAttribute("style")).toContain("background-color: black");
});
