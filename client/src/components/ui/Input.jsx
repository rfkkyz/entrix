import { forwardRef } from 'react';

export const Input = forwardRef(function Input(
  { label, error, helperText, className = '', ...props },
  ref
) {
  return (
    <div className="space-y-1">
      {label && (
        <label className="block text-sm font-medium text-zinc-200">{label}</label>
      )}
      <input
        ref={ref}
        className={`w-full rounded-xl border bg-[#18181f] px-3 py-2 text-sm text-white placeholder:text-zinc-500 shadow-sm transition focus:outline-none focus:ring-2 ${
          error
            ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/30'
            : 'border-white/20 focus:border-red-500 focus:ring-red-500/30'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-rose-400">{error}</p>}
      {!error && helperText && <p className="text-xs text-zinc-400">{helperText}</p>}
    </div>
  );
});
