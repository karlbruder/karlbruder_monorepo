import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from '@storybook/react-vite'
import { PrimaryButton } from '@/components/primary-button'

const meta = { title: 'Components/Primary button', component: PrimaryButton,
  parameters: { docs: { description: { component: 'Full-width account form action. Use a native button type and communicate pending state in its label. KBUI controls and KBWD focus rules apply.' } } },
  args: { children: '', type: 'button' },
  render: args => <LocalizedButton {...args} />,
} satisfies Meta<typeof PrimaryButton>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const Pending: Story = { args: { children: '', disabled: true } }
export const LongLabel: Story = { args: { children: 'long' } }

function LocalizedButton(args: React.ComponentProps<typeof PrimaryButton>) {
  const { t } = useTranslation("common");
  return <PrimaryButton {...args}>{t(args.disabled ? "signingIn" : args.children === "long" ? "signInToContinueWithTournament" : "signIn")}</PrimaryButton>;
}
