import { Search, X } from "lucide-react";
import type { InputHTMLAttributes, Ref } from "react";

interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
  label: string;
  ref?: Ref<HTMLInputElement>;
}

export default function SearchField({
  value,
  onChange,
  label,
  className = "",
  ref,
  ...rest
}: SearchFieldProps) {
  return (
    <div className={`relative ${className}`}>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted"
      />
      <input
        ref={ref}
        type="search"
        enterKeyHint="search"
        aria-label={label}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-2xl border border-line bg-card pr-12 pl-11 text-fg outline-none transition-colors placeholder:text-muted focus:border-accent [&::-webkit-search-cancel-button]:hidden"
        {...rest}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-fg"
        >
          <X className="size-4.5" />
        </button>
      )}
    </div>
  );
}
