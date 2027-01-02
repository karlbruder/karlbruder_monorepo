import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import SignUpForm from "@/features/auth/components/sign-up-form";
import { CatalogAccountForm } from "@/testing/catalog-account-frame";
import { prepareCatalogAuthOutcome, type CatalogAuthOutcome } from "@/testing/catalog-auth-api";
import { fillCatalogInput, submitCatalogForm } from "@/testing/catalog-story-play";

const asyncNoop = async () => {};

function withCatalogAuth(outcome: CatalogAuthOutcome) {
  return function CatalogAuthDecorator(Story: () => React.ReactNode) {
    prepareCatalogAuthOutcome(outcome);
    return <CatalogAccountForm><Story /></CatalogAccountForm>;
  };
}

async function submitSignUp(canvasElement: HTMLElement) {
  fillCatalogInput(canvasElement, "sign-up-email", "athlete@example.test");
  fillCatalogInput(canvasElement, "sign-up-password", "catalog-password");
  submitCatalogForm(canvasElement);
}

const meta = {
  title: "Auth/Sign up form",
  component: SignUpForm,
  parameters: { docs: { description: { component: "Account creation with email and password. Catalog requests stay isolated from hosted authentication. KBUI-028 applies." } } },
  args: {
    returnTo: "/tournaments",
    onSuccess: () => {},
    authLoading: false,
    authError: null,
    onGoogleSignIn: asyncNoop,
  },
  decorators: [withCatalogAuth("success")],
} satisfies Meta<typeof SignUpForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const AuthError: Story = { args: { authError: "unableToSignYouIn" } };
export const Unavailable: Story = {
  decorators: [withCatalogAuth("unavailable")],
  play: async ({ canvasElement }) => {
    submitSignUp(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("[role='alert']")).toBeTruthy());
  },
};
export const Pending: Story = {
  decorators: [withCatalogAuth("pending")],
  play: async ({ canvasElement }) => {
    submitSignUp(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("button[type='submit']")).toBeDisabled());
  },
};
