export function Card({ children, className = '', title, subtitle, action }) {
  return (
    <div
      className={`rounded-2xl border border-white/15 bg-[#14141a]/90 text-zinc-100 backdrop-blur-md shadow-[0_12px_36px_-12px_rgba(0,0,0,0.75)] ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-4">
          <div>
            {title && <h2 className="text-base font-semibold text-white">{title}</h2>}
            {subtitle && <p className="text-xs text-zinc-400">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}
