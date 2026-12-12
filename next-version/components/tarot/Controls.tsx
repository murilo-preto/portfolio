"use client";

/** A row of mutually exclusive buttons, in the brass-bordered style of the mockup. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex overflow-hidden rounded border border-line">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`min-h-11 px-4 py-2.5 text-base transition-colors ${
              active ? "bg-[#3a2a1d] text-[#f0e4cb]" : "text-sand hover:text-parchment"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 items-center gap-2.5 text-base text-[#c9b994]"
    >
      <span
        className={`relative inline-block h-[22px] w-[38px] rounded-full transition-colors ${
          checked ? "bg-[#8a6a3e]" : "bg-line"
        }`}
      >
        <span
          className={`absolute top-[3px] h-4 w-4 rounded-full bg-[#f0e4cb] transition-[left] ${
            checked ? "left-[19px]" : "left-[3px]"
          }`}
        />
      </span>
      {children}
    </button>
  );
}

export const primaryButton =
  "min-h-11 rounded bg-brass px-5 py-3 text-[17px] text-leather-deep transition-colors hover:bg-gold disabled:opacity-40";
export const secondaryButton =
  "min-h-11 rounded border border-line px-5 py-3 text-[17px] text-parchment transition-colors hover:border-brass";
