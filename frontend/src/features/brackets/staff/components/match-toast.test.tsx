import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { MatchToast } from "@/features/brackets/staff/components/match-toast";

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

it.each([false, true])("dismisses feedback after five seconds without restarting on unrelated renders (error: %s)", error => {
  const feedback = { error, text: "Saved" };
  const onDismiss = vi.fn();
  const { rerender } = render(<LanguageProvider><MatchToast feedback={feedback} onDismiss={onDismiss} /></LanguageProvider>);
  expect(screen.getByRole(error ? "alert" : "status")).toHaveTextContent("Saved");
  act(() => vi.advanceTimersByTime(4000));
  rerender(<LanguageProvider><MatchToast feedback={feedback} onDismiss={onDismiss} /></LanguageProvider>);
  act(() => vi.advanceTimersByTime(999));
  expect(onDismiss).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

it("keeps a toast open during hover or keyboard focus and resumes when both end", () => {
  const onDismiss = vi.fn();
  render(<LanguageProvider><MatchToast feedback={{ error: false, text: "Saved" }} onDismiss={onDismiss} /></LanguageProvider>);
  const toast = screen.getByRole("status");
  const close = screen.getByRole("button");
  fireEvent.mouseEnter(toast);
  act(() => vi.advanceTimersByTime(10000));
  expect(onDismiss).not.toHaveBeenCalled();
  fireEvent.focus(close);
  fireEvent.mouseLeave(toast);
  act(() => vi.advanceTimersByTime(10000));
  expect(onDismiss).not.toHaveBeenCalled();
  fireEvent.blur(close, { relatedTarget: document.body });
  act(() => vi.advanceTimersByTime(5000));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

it("starts a fresh dismissal period for a repeated notification", () => {
  const onDismiss = vi.fn();
  const { rerender } = render(<LanguageProvider><MatchToast feedback={{ error: false, text: "Saved" }} onDismiss={onDismiss} /></LanguageProvider>);
  act(() => vi.advanceTimersByTime(4000));
  rerender(<LanguageProvider><MatchToast feedback={{ error: false, text: "Saved" }} onDismiss={onDismiss} /></LanguageProvider>);
  act(() => vi.advanceTimersByTime(4000));
  expect(onDismiss).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1000));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

it("announces an error and allows immediate dismissal", () => {
  const onDismiss = vi.fn();
  render(<LanguageProvider><MatchToast feedback={{ error: true, text: "Could not update the video" }} onDismiss={onDismiss} /></LanguageProvider>);
  expect(screen.getByRole("alert")).toHaveTextContent("Could not update the video");
  fireEvent.click(screen.getByRole("button"));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

it("keeps the saving loader visible until success, then dismisses the saved notice", () => {
  const onDismiss = vi.fn();
  const { rerender } = render(<LanguageProvider><MatchToast feedback={{ error: false, pending: true, text: "Salvando…" }} onDismiss={onDismiss} /></LanguageProvider>);
  expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("status").querySelector("svg")).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(10000));
  expect(onDismiss).not.toHaveBeenCalled();
  rerender(<LanguageProvider><MatchToast feedback={{ error: false, text: "Salvo" }} onDismiss={onDismiss} /></LanguageProvider>);
  expect(screen.getByRole("status")).not.toHaveAttribute("aria-busy");
  expect(screen.getByRole("status")).toHaveTextContent("Salvo");
  expect(screen.getByRole("status").querySelector("svg")).not.toBeInTheDocument();
  act(() => vi.advanceTimersByTime(5000));
  expect(onDismiss).toHaveBeenCalledOnce();
});
