import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Toast } from '@/components/toast'

const meta = { title: 'Components/Toast', component: Toast,
  parameters: { docs: { description: { component: 'Transient feedback, announced as status or alert. Supply a translated dismiss label. KBUI feedback and focus rules apply.' } } },
  args: { message: '', variant: 'success', dismissLabel: '', onDismiss: () => {} },
} satisfies Meta<typeof Toast>
export default meta
type Story = StoryObj<typeof meta>
export const Success: Story = { render: args => <Dismissible {...args} /> }
export const Error: Story = { args: { variant: 'error', message: '' }, render: args => <Dismissible {...args} /> }
function Dismissible(args: React.ComponentProps<typeof Toast>) {
  const [open, setOpen] = useState(true)
  const { t } = useTranslation(["common", "registration"])
  return open ? <Toast {...args} message={t(args.variant === "success" ? "registrationDetailsSaved" : "couldNotSaveRegistrationDetails", { ns: "registration" })} dismissLabel={t("close")} onDismiss={() => setOpen(false)} /> : <button onClick={() => setOpen(true)}>{t("retry")}</button>
}
