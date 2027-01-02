import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import EmailVerificationForm from "@/features/auth/components/email-verification-form";
import { CatalogAccountForm } from "@/testing/catalog-account-frame";
import { prepareCatalogAuthOutcome, type CatalogAuthOutcome } from "@/testing/catalog-auth-api";
import { fillCatalogInput, submitCatalogForm } from "@/testing/catalog-story-play";

function withCatalogAuth(outcome: CatalogAuthOutcome) {
  return function CatalogAuthDecorator(Story: () => React.ReactNode) {
    prepareCatalogAuthOutcome(outcome);
    return <CatalogAccountForm><Story /></CatalogAccountForm>;
  };
}

const meta = {
  title: "Auth/Email verification form",
  component: EmailVerificationForm,
  parameters: { docs: { description: { component: "Email code confirmation after sign-up. Catalog requests stay isolated from hosted authentication. KBUI-028 and KBUI-031 apply." } } },
  args: { email: "athlete@example.test", returnTo: "/tournaments", onVerified: () => {} },
  decorators: [withCatalogAuth("success")],
} satisfies Meta<typeof EmailVerificationForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const InvalidCode: Story = {
  decorators: [withCatalogAuth("invalid")],
  play: async ({ canvasElement }) => {
    fillCatalogInput(canvasElement, "email-verification-code", "000000");
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("#email-verification-form-error")).toBeTruthy());
  },
};
export const Unavailable: Story = {
  decorators: [withCatalogAuth("unavailable")],
  play: async ({ canvasElement }) => {
    fillCatalogInput(canvasElement, "email-verification-code", "000000");
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("[role='alert']")).toBeTruthy());
  },
};
export const Pending: Story = {
  decorators: [withCatalogAuth("pending")],
  play: async ({ canvasElement }) => {
    fillCatalogInput(canvasElement, "email-verification-code", "000000");
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("button[type='submit']")).toBeDisabled());
  },
};
