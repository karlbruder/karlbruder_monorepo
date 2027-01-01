import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { EditDialog } from '@/components/edit-dialog'

function DialogExample() {
  const [open, setOpen] = useState(false)
  return <><button type="button" onClick={() => setOpen(true)}>Edit</button>{open && <EditDialog title="Edit details" closeLabel="Close" onClose={() => setOpen(false)}><p>Make changes, then close the dialog.</p><button type="button" onClick={() => setOpen(false)}>Done</button></EditDialog>}</>
}
const meta = { title: 'Components/Edit dialog', component: DialogExample, parameters: { docs: { description: { component: 'Opens a native modal dialog and restores focus on close. Escape and the close button dismiss it unless busy. KBUI-017 applies.' } } } } satisfies Meta<typeof DialogExample>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
