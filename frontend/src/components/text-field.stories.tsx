import { useId, type ComponentProps } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { TextField } from '@/components/text-field'

const meta = {
  title: 'Components/Text field', component: TextField,
  parameters: { docs: { description: { component: 'A labeled single-line input for account forms. Supply a stable id and connect errors with aria-describedby. KBUI form controls and KBWD focus rules apply.' } } },
  args: { id: 'example-email', label: 'E-mail', type: 'email' },
  render: args => <ExampleField {...args} />,
} satisfies Meta<typeof TextField>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const Invalid: Story = { args: { 'aria-invalid': true, defaultValue: 'invalid' }, render: args => <InvalidField {...args} /> }
export const Disabled: Story = { args: { disabled: true, label: 'A long label for a disabled input' } }

function ExampleField(args: ComponentProps<typeof TextField>) {
  const id = useId()
  return <TextField {...args} id={id} />
}
function InvalidField(args: ComponentProps<typeof TextField>) {
  const id = useId()
  const errorId = `${id}-error`
  return <><TextField {...args} id={id} aria-describedby={errorId} /><p id={errorId} role="alert">Enter a valid email address.</p></>
}
