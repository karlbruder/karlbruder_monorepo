import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { EditDialog } from '@/components/edit-dialog'

function DialogExample() {
  const [open, setOpen] = useState(false)
  const { t } = useTranslation("common")
  return <><button type="button" onClick={() => setOpen(true)}>{t("edit")}</button>{open && <EditDialog title={t("detailsEligibility")} closeLabel={t("close")} onClose={() => setOpen(false)}><p>{t("eligibilityReviewNotice")}</p><button type="button" onClick={() => setOpen(false)}>{t("close")}</button></EditDialog>}</>
}
const meta = { title: 'Components/Edit dialog', component: DialogExample, parameters: { docs: { description: { component: 'Opens a native modal dialog and restores focus on close. Escape and the close button dismiss it unless busy. KBUI-017 applies.' } } } } satisfies Meta<typeof DialogExample>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
