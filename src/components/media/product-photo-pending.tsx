/** A shared, decorative asset keeps missing supplier photos honest and light. */
export function ProductPhotoPending({
  label,
  className = "",
  compact = false,
}: {
  label: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      aria-label={label}
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-[#eceae5] bg-[url('/media/placeholders/product-photo-pending.webp')] bg-cover bg-center px-5 text-center ${className}`}
      role="img"
    >
      {compact ? null : (
        <>
          <span
            aria-hidden="true"
            className="absolute top-5 left-5 text-[0.65rem] font-semibold tracking-[0.22em] text-[#2a3441]/70"
          >
            TOOLOR
          </span>
          <span className="relative max-w-[18rem] rounded-full border border-white/70 bg-white/85 px-5 py-3 text-[0.7rem] font-semibold tracking-[0.12em] text-[#233149] uppercase shadow-[0_8px_30px_rgba(30,43,64,0.08)] sm:text-xs">
            {label}
          </span>
        </>
      )}
    </div>
  );
}
