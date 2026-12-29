import { NativeSelect } from '../../../components/ui/fields'
import classNames from 'classnames';

const Select = <T extends { value: string; label: string }>({
  label,
  value,
  options,
  onSelect,
  className = ''
}: {
  label: string;
  value: string;
  options: T[];
  onSelect: (data: string) => void;
  className?: string;
}) => {
  return (
    <div className="flex min-w-0 flex-row items-center">
      <NativeSelect
        aria-label={label}
        value={value}
        onChange={e => {
          const value = e.target.value;
          onSelect(value);
        }}
        className={classNames(
          className,
          `px-2 py-1 rounded-md bg-[var(--input-background)] hover:bg-[var(--activityBar-background)] text-[var(--input-foreground)]`
        )}
      >
        {options.map(item => {
          return (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          );
        })}
      </NativeSelect>
    </div>
  );
};

export default Select;
