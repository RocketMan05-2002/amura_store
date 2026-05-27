import { Button } from './Button';
import styles from './SearchBar.module.css';

interface SearchBarProps {
    value: string;
    onChange: (v: string) => void;
    onSearch: () => void;
    placeholder?: string;
}

export function SearchBar({ value, onChange, onSearch, placeholder = 'Search by name prefix' }: SearchBarProps) {
    return (
        <div className={styles.row}>
            <input
                className={styles.input}
                placeholder={placeholder}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            />
            <Button variant="outline" onClick={onSearch}>
                Search
            </Button>
        </div>
    );
}
