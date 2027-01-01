import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { PasswordUpdateForm } from "@/features/auth/components/password-update-form";
import { CatalogPasswordForm } from "@/testing/catalog-account-frame";
import { prepareCatalogAuthOutcome, type CatalogAuthOutcome } from "@/testing/catalog-auth-api";
import { fillCatalogInput, submitCatalogForm } from "@/testing/catalog-story-play";

function withCatalogAuth(outcome: CatalogAuthOutcome) {
  return function CatalogAuthDecorator(Story: () => React.ReactNode) {
    prepareCatalogAuthOutcome(outcome);
    return <CatalogPasswordForm><Story /></CatalogPasswordForm>;
  };
}

const meta = {
  title: "Auth/Password update form",
  component: PasswordUpdateForm,
  parameters: { docs: { description: { component: "New password entry with confirmation. Catalog requests stay isolated from hosted authentication. KBUI-028 applies." } } },
  args: { onSuccess: () => {} },
  decorators: [withCatalogAuth("success")],
} satisfies Meta<typeof PasswordUpdateForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const PasswordMismatch: Story = {
  play: async ({ canvasElement }) => {
    fillCatalogInput(canvasElement, "matching-password", "catalog-password");
    fillCatalogInput(canvasElement, "matching-password-repeat", "different-password");
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("#password-update-form-error")).toBeTruthy());
  },
};
export const Unavailable: Story = {
  decorators: [withCatalogAuth("unavailable")],
  play: async ({ canvasElement }) => {
    fillCatalogInput(canvasElement, "matching-password", "catalog-password");
    fillCatalogInput(canvasElement, "matching-password-repeat", "catalog-password");
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("[role='alert']")).toBeTruthy());
  },
};
export const Pending: Story = {
  decorators: [withCatalogAuth("pending")],
  play: async ({ canvasElement }) => {
    fillCatalogInput(canvasElement, "matching-password", "catalog-password");
    fillCatalogInput(canvasElement, "matching-password-repeat", "catalog-password");
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("button[type='submit']")).toBeDisabled());
  },
};
