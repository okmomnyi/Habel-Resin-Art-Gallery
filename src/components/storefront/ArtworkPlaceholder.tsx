type Props = { label?: string; className?: string; index?: number };

/** An intentionally labeled art-direction placeholder, never presented as a real product photo. */
export function ArtworkPlaceholder({ label = "Artwork photography placeholder", className = "", index = 0 }: Props) {
  const swatches = [
    "bg-[#d7d1c4]",
    "bg-[#c9d0c7]",
    "bg-[#d7cbbb]",
    "bg-[#c9c4bb]",
  ];
  return (
    <div role="img" className={`relative isolate flex h-full min-h-64 items-center justify-center overflow-hidden bg-[#e8e3da] ${className}`} aria-label={label}>
      <div className={`absolute inset-[8%] ${swatches[index % swatches.length]} opacity-80`} />
      <div className="absolute left-[17%] top-[18%] h-[52%] w-[45%] rounded-[48%_52%_56%_44%] bg-[#b49a70]/35 blur-[1px]" />
      <div className="absolute bottom-[15%] right-[13%] h-[43%] w-[39%] rounded-[53%_47%_40%_60%] bg-[#789a94]/40" />
      <div className="absolute left-1/2 top-1/2 h-[70%] w-[1px] -translate-x-1/2 -translate-y-1/2 rotate-[34deg] bg-white/70" />
      <span className="absolute bottom-3 left-3 bg-white/85 px-2.5 py-1 text-[9px] uppercase tracking-[0.16em] text-[#77766f]">{label}</span>
    </div>
  );
}
