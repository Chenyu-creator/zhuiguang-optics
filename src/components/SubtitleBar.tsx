interface SubtitleBarProps {
  text: string;
  visible: boolean;
  dockCollapsed: boolean;
}

export function SubtitleBar({ text, visible, dockCollapsed }: SubtitleBarProps) {
  if (!visible || !text) return null;

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 w-[min(92vw,760px)] text-center transition-all duration-300 ${
        dockCollapsed ? 'bottom-12' : 'bottom-[162px] sm:bottom-[150px]'
      }`}
    >
      <p
        key={text}
        className="inline-block px-4 py-1.5 font-editorial text-sm sm:text-lg font-medium tracking-[0.06em] leading-relaxed text-[#FFFDF7] star-text-shadow"
      >
        {text}
      </p>
    </div>
  );
}
