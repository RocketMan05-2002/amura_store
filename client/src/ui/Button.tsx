import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';

type Variant = 'primary' | 'outline' | 'danger' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    children?: ReactNode;
}

export function Button({ variant = 'primary', className, children, type = 'button', ...rest }: ButtonProps) {
    const cls = [styles.base, styles[variant], className].filter(Boolean).join(' ');
    return (
        <button type={type} className={cls} {...rest}>
            {children}
        </button>
    );
}
