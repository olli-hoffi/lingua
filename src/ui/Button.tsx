import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'

const STYLES: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent shadow-soft active:opacity-85',
  secondary: 'bg-surface-2 text-ink active:bg-line',
  ghost: 'bg-transparent text-accent active:bg-accent-soft',
  danger: 'bg-danger-soft text-danger active:opacity-85',
  success: 'bg-success text-on-accent active:opacity-85',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  full?: boolean
}

export function Button({ variant = 'primary', full, className = '', ...rest }: Props) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-control px-5 text-[16px] font-semibold transition-all disabled:opacity-40 ${
        STYLES[variant]
      } ${full ? 'w-full' : ''} ${className}`}
      {...rest}
    />
  )
}
