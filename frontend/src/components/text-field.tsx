import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import '@/components/text-field.css'

type Props = ComponentPropsWithoutRef<'input'> & { label: ReactNode; id: string }

export function TextField({ label, id, ...input }: Props) {
  return <div className="text-field"><label htmlFor={id}>{label}</label><input id={id} {...input} /></div>
}
