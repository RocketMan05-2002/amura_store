import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import styles from './Field.module.css';

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
    label: string;
}

export function TextField({ label, id, ...rest }: TextFieldProps) {
    return (
        <label className={styles.field} htmlFor={id}>
            <span className={styles.label}>{label}</span>
            <input id={id} className={styles.input} {...rest} />
        </label>
    );
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
    label: string;
}

export function TextArea({ label, id, ...rest }: TextAreaProps) {
    return (
        <label className={styles.field} htmlFor={id}>
            <span className={styles.label}>{label}</span>
            <textarea id={id} className={styles.textarea} {...rest} />
        </label>
    );
}

interface SelectOption {
    value: string;
    label: string;
}
interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
    label: string;
    options: SelectOption[];
    placeholder?: string;
}

export function SelectField({ label, id, options, placeholder, ...rest }: SelectFieldProps) {
    return (
        <label className={styles.field} htmlFor={id}>
            <span className={styles.label}>{label}</span>
            <select id={id} className={styles.input} {...rest}>
                {placeholder && (
                    <option value="" disabled>
                        {placeholder}
                    </option>
                )}
                {options.map((o) => (
                    <option key={o.value} value={o.value}>
                        {o.label}
                    </option>
                ))}
            </select>
        </label>
    );
}

interface CheckboxProps extends InputHTMLAttributes<HTMLInputElement> {
    label: string;
}

export function Checkbox({ label, id, ...rest }: CheckboxProps) {
    return (
        <div className={styles.checkboxRow}>
            <input id={id} type="checkbox" className={styles.checkbox} {...rest} />
            <label className={styles.checkboxLabel} htmlFor={id}>
                {label}
            </label>
        </div>
    );
}
