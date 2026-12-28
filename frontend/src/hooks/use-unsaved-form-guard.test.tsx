import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { useUnsavedFormGuard } from "@/hooks/use-unsaved-form-guard";

function Editor() {
  useUnsavedFormGuard("Unsaved changes");
  return <><form><label>Draft<input name="draft" /></label></form><Link to="/next">Next</Link></>;
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("keeps an edited form when navigation is cancelled", () => {
  window.history.replaceState({ idx: 0 }, "", "/editor");
  vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<BrowserRouter><Routes><Route path="/editor" element={<Editor />} /><Route path="/next" element={<h1>Next page</h1>} /></Routes></BrowserRouter>);
  fireEvent.change(screen.getByLabelText("Draft"), { target: { value: "Keep me" } });
  fireEvent.click(screen.getByRole("link", { name: "Next" }));
  expect(window.confirm).toHaveBeenCalledWith("Unsaved changes");
  expect(screen.getByLabelText("Draft")).toHaveValue("Keep me");
  expect(window.location.pathname).toBe("/editor");
});

it("restores the current history entry when Back is cancelled", async () => {
  window.history.replaceState({ idx: 0 }, "", "/previous");
  window.history.pushState({ idx: 1 }, "", "/editor");
  vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<BrowserRouter><Routes><Route path="/editor" element={<Editor />} /><Route path="/previous" element={<h1>Previous page</h1>} /></Routes></BrowserRouter>);
  fireEvent.change(screen.getByLabelText("Draft"), { target: { value: "Keep me" } });
  window.history.back();
  await waitFor(() => expect(window.confirm).toHaveBeenCalledWith("Unsaved changes"));
  await waitFor(() => expect(window.location.pathname).toBe("/editor"));
  expect(screen.getByLabelText("Draft")).toHaveValue("Keep me");
});
