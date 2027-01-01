import type { Meta, StoryObj } from '@storybook/react-vite'
import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/text-field'
import { PrimaryButton } from '@/components/primary-button'

function AccountFields() {
  const { t } = useTranslation('common')
  return <form onSubmit={event => event.preventDefault()}><TextField id="pattern-email" label={t('email')} type="email" required /><TextField id="pattern-password" label={t('password')} type="password" required /><PrimaryButton type="submit">{t('signIn')}</PrimaryButton></form>
}
const meta = { title: 'Patterns/Account fields', component: AccountFields, parameters: { docs: { description: { component: 'The labeled fields and submit action used by sign-in. This isolated composition makes no requests. KBUI form and validation rules apply.' } } } } satisfies Meta<typeof AccountFields>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
