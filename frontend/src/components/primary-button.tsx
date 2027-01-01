import type { ComponentPropsWithoutRef } from 'react'
import '@/components/primary-button.css'

export function PrimaryButton(props: ComponentPropsWithoutRef<'button'>) {
  return <button {...props} className={['primary-button', props.className].filter(Boolean).join(' ')} />
}
