import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MessageRendered } from "@/features/messaging/components/message-rendered";

it("shows sanitized table content and supported formatting in the review", () => {
  const { container } = render(<MessageRendered userId="staff" en html={'<table><tbody><tr><td><p style="font-size: 18px; color: red">Schedule</p></td></tr></tbody></table><script>unsafe()</script>'} />);
  expect(screen.getByRole("table")).toBeInTheDocument();
  expect(screen.getByText("Schedule")).toHaveStyle({ fontSize: "18px", color: "rgb(255, 0, 0)" });
  expect(container.querySelector("script")).toBeNull();
});
