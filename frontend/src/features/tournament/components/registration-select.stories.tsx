import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegistrationSelect } from "@/features/tournament/components/registration-select";

const meta = {
  title: "Tournament/Registration select",
  component: RegistrationSelect,
  parameters: { docs: { description: { component: "Labeled native select used in registration and detail correction. Provide the field name, options and localized label. Associate an error with the control when invalid. REG-010 and KBUI-028 apply." } } },
  args: { id: "document-example", label: "Documento", children: <><option value="">Selecione</option><option value="cpf">CPF</option><option value="passport">Passaporte</option></> },
  render: args => <ExampleSelect {...args} />,
} satisfies Meta<typeof RegistrationSelect>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Invalid: Story = { args: { "aria-invalid": true, error: "Selecione um documento." } };
export const Disabled: Story = { args: { disabled: true } };
function ExampleSelect(args: React.ComponentProps<typeof RegistrationSelect>) {
  const id = useId();
  const { t } = useTranslation("common");
  return <RegistrationSelect {...args} id={id} label={t("identityDocument")}><option value="">{t("select")}</option><option value="cpf">CPF</option><option value="passport">{t("passport")}</option></RegistrationSelect>;
}
