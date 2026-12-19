import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Toast } from "@/components/toast";

afterEach(cleanup);

it("announces a success message and dismisses it on request", () => {
  const dismiss = vi.fn();
  render(<Toast variant="success" message="Changes saved" dismissLabel="Dismiss" onDismiss={dismiss} />);
  expect(screen.getByRole("status")).toHaveTextContent("Changes saved");
  expect(screen.getByRole("status")).toHaveClass("toast-top-center");
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(dismiss).toHaveBeenCalledOnce();
});

it("announces an error with its chosen position and optional action", () => {
  const retry = vi.fn();
  render(<Toast variant="error" position="bottom-right" message="Save failed" dismissLabel="Close" onDismiss={vi.fn()} action={<button onClick={retry}>Retry</button>} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Save failed");
  expect(screen.getByRole("alert")).toHaveClass("toast-bottom-right");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(retry).toHaveBeenCalledOnce();
});
