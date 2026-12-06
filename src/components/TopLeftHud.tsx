import { ArrowUpRight } from 'lucide-react';
import {
  getRiverReviewYear,
  type OpticsScientist,
  type TimelineCue,
} from '../data/opticsScientists';

interface TopLeftHudProps {
  cue: TimelineCue;
  currentTime: number;
  featuredScientist: OpticsScientist | undefined;
  visible: boolean;
  onInspectScientist: (id: string) => void;
}

export function TopLeftHud({
  cue,
  currentTime,
  featuredScientist,
  visible,
  onInspectScientist,
}: TopLeftHudProps) {
  if (!visible) return null;

  // Hide top-left HUD cleanly during warp vortex, gravitational lensing, and finale rainbow halo (matching video 1:28.5-1:48)
  const isPostRiver =
    cue.phenomenon === 'warp-vortex' ||
    cue.phenomenon === 'gravitational-lensing' ||
    cue.phenomenon === 'finale-rainbow-halo';

  if (isPostRiver) return null;

  const yearLabel =
    cue.phenomenon === 'river-review' ? getRiverReviewYear(currentTime) : cue.yearDisplay;

  const showScientistCard =
    cue.phenomenon !== 'time-rewind' &&
    cue.phenomenon !== 'river-review' &&
    cue.phenomenon !== 'transition-pulse' &&
    Boolean(cue.cardName || featuredScientist);

  const displayCountryRole =
    cue.cardCountryRole ||
    (featuredScientist ? `${featuredScientist.country} · ${featuredScientist.title}` : '');
  const displayName = cue.cardName || featuredScientist?.name || '';
  const displayLifespan = cue.cardLifespan || featuredScientist?.lifespan || '';
  const displayTag = cue.cardTag || featuredScientist?.coreAchievement || '';

  return (
    <aside
      aria-label="光学群星闪耀时当前时代与科学家"
      className="pointer-events-none fixed top-6 left-7 z-20 max-w-[360px] sm:max-w-[440px] transition-opacity duration-500"
    >
      {/* Subtle radial contrast scrim strictly behind the top-left editorial text */}
      <div
        className="pointer-events-none absolute -inset-6 -z-10 rounded-2xl"
        style={{
          background:
            'radial-gradient(ellipse at top left, rgba(2, 4, 9, 0.8) 0%, rgba(2, 4, 9, 0.34) 58%, rgba(2, 4, 9, 0) 82%)',
        }}
      />

      {/* Unified Brand Title matching optics_stars_complete_ad95ed88.mp4 */}
      <div className="flex items-baseline gap-2 star-text-shadow">
        <h1 className="font-editorial text-lg sm:text-xl font-semibold tracking-[0.12em] text-[#FFFDF7]">
          光学群星闪耀时
        </h1>
        {cue.headerSubtitle && (
          <>
            <span aria-hidden="true" className="text-[#F5D38E]/70 text-xs">
              ·
            </span>
            <span className="font-editorial text-sm tracking-[0.1em] text-[#F5D38E]">
              {cue.headerSubtitle}
            </span>
          </>
        )}
      </div>

      {/* Iconic slender gold underline */}
      <div className="mt-2 mb-2.5 h-[1px] w-10 bg-[#F5D38E]/80" />

      {/* Chronological Year Readout */}
      {yearLabel && (
        <div className="font-numeric text-base sm:text-lg font-medium tracking-wide text-[#FFFDF7] star-text-shadow">
          {yearLabel}
        </div>
      )}

      {/* Spotlight Scientist Details */}
      {showScientistCard && (
        <div key={cue.id} className="mt-3 space-y-1.5">
          {displayCountryRole && (
            <p className="text-xs tracking-wide text-[#D5CFC2]/88 star-text-shadow">
              {displayCountryRole}
            </p>
          )}

          <h2
            className={`font-editorial font-semibold tracking-[0.06em] text-[#FFFDF7] gold-title-glow leading-tight ${
              displayName.length > 10 ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
            }`}
          >
            {displayName}
          </h2>

          {displayLifespan && (
            <p className="font-numeric text-xs tracking-wider text-[#B8B2A6] star-text-shadow">
              {displayLifespan}
            </p>
          )}

          {displayTag && (
            <p className="pt-1 text-[13px] leading-relaxed text-[#F5D38E] star-text-shadow">
              {displayTag}
            </p>
          )}

          {featuredScientist && (
            <div className="pt-1 pointer-events-auto">
              <button
                type="button"
                onClick={() => onInspectScientist(featuredScientist.id)}
                className="group inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#E5DFD3] hover:text-[#F5D38E] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5D38E] whitespace-nowrap"
              >
                <span>展开具体实验与贡献档案</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#F5D38E] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
