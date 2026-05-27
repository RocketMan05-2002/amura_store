import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import styles from './Modal.module.css';

interface ModalProps {
    title: string;
    onClose: () => void;
    children: ReactNode;
    footer?: ReactNode;
    footerSpread?: boolean;
}

export function Modal({ title, onClose, children, footer, footerSpread }: ModalProps) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    return (
        <div className={styles.overlay} onMouseDown={onClose}>
            <div className={styles.dialog} role="dialog" aria-modal onMouseDown={(e) => e.stopPropagation()}>
                <div className={styles.header}>
                    <h2 className={styles.title}>{title}</h2>
                    <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
                        <X size={18} />
                    </button>
                </div>
                <div className={styles.body}>{children}</div>
                {footer && (
                    <div className={`${styles.footer} ${footerSpread ? styles.footerSpread : ''}`}>{footer}</div>
                )}
            </div>
        </div>
    );
}
