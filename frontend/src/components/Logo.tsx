interface LogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  tagline?: string;
}

const SIZE_MAP = {
  sm: { box: "w-7 h-7", text: "text-[15px]", tag: "text-[11px]" },
  md: { box: "w-8 h-8", text: "text-base", tag: "text-xs" },
  lg: { box: "w-10 h-10", text: "text-lg", tag: "text-xs" },
};

export function Logo({ size = "md", showWordmark = true, tagline }: LogoProps) {
  const s = SIZE_MAP[size];

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className={`${s.box} shrink-0`}>
        <svg viewBox="0 0 32 32" fill="none" className="w-full h-full">
          <rect
            x="1"
            y="1"
            width="30"
            height="30"
            rx="8"
            fill="#1c1a18"
            stroke="#efe9de"
            strokeOpacity="0.14"
            strokeWidth="1"
          />
          <rect x="6" y="9" width="20" height="14" rx="2.5" fill="#262421" />
          <path d="M13.5 12.2L20.5 16L13.5 19.8V12.2Z" fill="#ef6f5e" />
        </svg>
      </div>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className={`${s.text} font-medium tracking-[-0.02em] text-[#efe9de]`}>
            mira<span className="text-[#ef6f5e]">.</span>watch
          </span>
          {tagline && (
            <span className={`${s.tag} text-[#8a847a] font-normal mt-0.5`}>{tagline}</span>
          )}
        </div>
      )}
    </div>
  );
}
