export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  ...props
}) {
  const variants = {
    primary:
      'bg-[#E50914]/90 text-white border border-white/25 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_8px_22px_-6px_rgba(229,9,20,0.65)] hover:bg-[#E50914] hover:-translate-y-0.5 focus:ring-red-500',
    secondary:
      'bg-white/10 text-white border border-white/20 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_6px_18px_-6px_rgba(0,0,0,0.6)] hover:bg-white/20 hover:-translate-y-0.5 focus:ring-red-500',
    danger:
      'bg-rose-700/90 text-white border border-white/25 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_8px_20px_-6px_rgba(225,29,72,0.55)] hover:bg-rose-600 hover:-translate-y-0.5 focus:ring-rose-500',
    ghost:
      'bg-white/5 text-zinc-200 border border-white/15 backdrop-blur-sm hover:bg-white/15 hover:text-white focus:ring-red-500',
  };

  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-base',
  };

  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-offset-[#0b0b0f] disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
