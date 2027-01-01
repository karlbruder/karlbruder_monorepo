import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import SignInForm from "@/features/auth/components/sign-in-form";
import { CatalogAccountForm } from "@/testing/catalog-account-frame";
import { prepareCatalogAuthOutcome, type CatalogAuthOutcome } from "@/testing/catalog-auth-api";
import { fillCatalogInput, submitCatalogForm } from "@/testing/catalog-story-play";

const noop = () => {};
const asyncNoop = async () => {};

function withCatalogAuth(outcome: CatalogAuthOutcome) {
  return function CatalogAuthDecorator(Story: () => React.ReactNode) {
    prepareCatalogAuthOutcome(outcome);
    return <CatalogAccountForm><Story /></CatalogAccountForm>;
  };
}

async function submitSignIn(canvasElement: HTMLElement) {
  fillCatalogInput(canvasElement, "sign-in-email", "athlete@example.test");
  fillCatalogInput(canvasElement, "sign-in-password", "catalog-password");
  submitCatalogForm(canvasElement);
}

const meta = {
  title: "Auth/Sign in form",
  component: SignInForm,
  parameters: { docs: { description: { component: "Email sign-in with Google as a secondary action. Catalog requests stay isolated from hosted authentication. KBUI-028 applies." } } },
  args: {
    redirectError: null,
    returnTo: "/tournaments",
    sessionExpiredNotice: false,
    onSuccess: noop,
    authLoading: false,
    authError: null,
    onGoogleSignIn: asyncNoop,
    onClearSessionLapsedNotice: noop,
  },
  decorators: [withCatalogAuth("success")],
} satisfies Meta<typeof SignInForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const SessionExpired: Story = { args: { sessionExpiredNotice: true } };
export const AuthError: Story = { args: { authError: "unableToSignYouIn" } };
export const InvalidCredentials: Story = {
  decorators: [withCatalogAuth("invalid")],
  play: async ({ canvasElement }) => {
    submitSignIn(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("#sign-in-form-error")).toBeTruthy());
  },
};
export const Unavailable: Story = {
  decorators: [withCatalogAuth("unavailable")],
  play: async ({ canvasElement }) => {
    submitSignIn(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("[role='alert']")).toBeTruthy());
  },
};
export const Pending: Story = {
  decorators: [withCatalogAuth("pending")],
  play: async ({ canvasElement }) => {
    submitSignIn(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("button[type='submit']")).toBeDisabled());
  },
};
