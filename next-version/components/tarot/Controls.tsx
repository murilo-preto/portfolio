"use client";

import Icon from "./Icon";

// Every control on the dark desk shares one shape: 44 px tall, a 1 px line
// border, a 4 px radius, leather-deep fill, body type at UI size. A chosen
// option is lit leather with a brass edge; brass fill is kept for the one
// action that moves the reading forward.

const box = "min-h-11 rounded border border-line bg-leather-deep text-ui";

/** A named control: the field name in spaced capitals above it. */
export function Field({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <span className="label text-sand" aria-hidden="true">
        {label}
      </span>
      {children}
    </div>
  );
}

/** A row of mutually exclusive buttons. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`${box} flex overflow-hidden p-0.5 ${className}`}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`flex-1 whitespace-nowrap rounded-[3px] px-4 transition-colors duration-200 ${
              active
                ? "bg-leather-lit text-parchment-bright shadow-[inset_0_-1px_0_var(--color-brass)]"
                : "text-sand hover:text-parchment"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** A native select in the desk's style, with the section's own chevron. */
export function Select({
  className = "",
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={`relative ${className}`}>
      <select
        {...props}
        className={`${box} w-full appearance-none pl-3 pr-9 text-parchment transition-colors hover:border-frame`}
      >
        {children}
      </select>
      <Icon
        name="chevron"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sand"
      />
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
      className="group flex min-h-11 items-center gap-2.5 text-ui text-sand-light"
    >
      <span
        className={`relative inline-block h-[22px] w-[38px] rounded-full border transition-colors duration-200 ${
          checked ? "border-brass bg-brass-deep" : "border-line bg-leather-deep"
        }`}
      >
        <span
          className={`absolute top-[2px] h-4 w-4 rounded-full bg-parchment-bright shadow-[0_1px_2px_rgba(0,0,0,0.4)] transition-[left] duration-200 ${
            checked ? "left-[18px]" : "left-[2px]"
          }`}
        />
      </span>
      <span className="group-hover:text-parchment">{children}</span>
    </button>
  );
}

const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded px-5 py-2.5 text-ui transition-[color,background-color,border-color,box-shadow] duration-200 disabled:pointer-events-none disabled:opacity-40";

/** The one action that moves the reading forward. */
export const primaryButton = `${button} bg-brass text-leather-deep hover:bg-gold`;
/** Other ways on: start over, change course. */
export const secondaryButton = `${button} border border-line bg-leather-deep text-parchment hover:border-brass`;
/** Asides: keeping a copy, side trips. */
export const quietButton = `${button} px-3 text-sand hover:text-parchment`;
