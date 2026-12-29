import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { useUnsavedFormGuard } from "@/hooks/use-unsaved-form-guard";
import { useState } from "react";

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

it("does not block navigation after a temporary editor is closed", () => {
  function TemporaryEditor() {
    const [open, setOpen] = useState(true);
    useUnsavedFormGuard("Unsaved changes");
    return <>{open && <form><label>Draft<input /></label><button type="button" onClick={() => setOpen(false)}>Close</button></form>}<Link to="/next">Next</Link></>;
  }
  window.history.replaceState({ idx: 0 }, "", "/editor");
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<BrowserRouter><Routes><Route path="/editor" element={<TemporaryEditor />} /><Route path="/next" element={<h1>Next page</h1>} /></Routes></BrowserRouter>);
  fireEvent.change(screen.getByLabelText("Draft"), { target: { value: "draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("link", { name: "Next" }));
  expect(screen.getByRole("heading", { name: "Next page" })).toBeInTheDocument();
  expect(confirm).not.toHaveBeenCalled();
});

it("does not treat a confirmation checkbox as an unsaved draft", () => {
  function Confirmation() {
    useUnsavedFormGuard("Unsaved changes");
    return <><form data-unsaved-ignore><label><input type="checkbox" />Verified</label></form><Link to="/next">Next</Link></>;
  }
  window.history.replaceState({ idx: 0 }, "", "/editor");
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<BrowserRouter><Routes><Route path="/editor" element={<Confirmation />} /><Route path="/next" element={<h1>Next page</h1>} /></Routes></BrowserRouter>);
  fireEvent.click(screen.getByLabelText("Verified"));
  fireEvent.click(screen.getByRole("link", { name: "Next" }));
  expect(screen.getByRole("heading", { name: "Next page" })).toBeInTheDocument();
  expect(confirm).not.toHaveBeenCalled();
});

it("allows navigation after searching without treating the query as a draft", () => {
  function Search() {
    useUnsavedFormGuard("Unsaved changes");
    return <><form role="search"><label>Search<input /></label></form><Link to="/next">Next</Link></>;
  }
  window.history.replaceState({ idx: 0 }, "", "/editor");
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<BrowserRouter><Routes><Route path="/editor" element={<Search />} /><Route path="/next" element={<h1>Next page</h1>} /></Routes></BrowserRouter>);
  fireEvent.change(screen.getByLabelText("Search"), { target: { value: "registration" } });
  fireEvent.click(screen.getByRole("link", { name: "Next" }));
  expect(screen.getByRole("heading", { name: "Next page" })).toBeInTheDocument();
  expect(confirm).not.toHaveBeenCalled();
});
