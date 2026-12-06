import { useMemo, useState } from 'react';
import { X, Search, ArrowUpRight } from 'lucide-react';
import {
  OPTICS_SCIENTISTS,
  OPTICS_ERAS,
  TOTAL_SCIENTIST_COUNT,
  type OpticalBranch,
  type OpticsScientist,
} from '../data/opticsScientists';

interface DirectoryDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectScientist: (scientist: OpticsScientist) => void;
}

export function DirectoryDrawer({ open, onClose, onSelectScientist }: DirectoryDrawerProps) {
  const [branchFilter, setBranchFilter] = useState<'all' | OpticalBranch>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OPTICS_SCIENTISTS.filter((sci) => {
      if (branchFilter !== 'all' && sci.branch !== branchFilter) return false;
      if (!q) return true;
      return (
        sci.name.toLowerCase().includes(q) ||
        sci.englishName.toLowerCase().includes(q) ||
        sci.country.toLowerCase().includes(q) ||
        sci.coreAchievement.toLowerCase().includes(q) ||
        sci.concreteWork.toLowerCase().includes(q) ||
        sci.keyExperimentOrFormula.toLowerCase().includes(q)
      );
    });
  }, [branchFilter, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="光学群星名录"
      className="fixed inset-0 z-50 flex justify-end bg-black/62"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-full flex flex-col border-l border-white/12 bg-[#070B16] text-[#F5F2EB] shadow-[-20px_0_60px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-white/10">
          <div>
            <h2 className="font-editorial text-xl font-semibold tracking-wider text-[#FFFDF7]">
              光学群星名录
            </h2>
            <p className="mt-0.5 text-xs text-[#A8A196]">
              收录 {TOTAL_SCIENTIST_COUNT} 位具名光学科学家独立星轨 · 点击定位星轨
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭群星名录"
            className="rounded-lg border border-white/12 p-2 text-[#B8B1A5] hover:text-[#FFFDF7] hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Branch Segmented Filters */}
        <div className="px-6 py-4 space-y-3 border-b border-white/10 bg-[#050810]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8D867B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索科学家、实验或光学关键词（如：三棱镜、双缝、激光、光纤）"
              className="w-full rounded-lg border border-white/12 bg-white/[0.04] pl-9 pr-3 py-2 text-xs sm:text-sm text-[#FFFDF7] placeholder:text-[#7E786E] focus:outline-none focus:border-[#F5D38E]/60"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setBranchFilter('all')}
              className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                branchFilter === 'all'
                  ? 'bg-[#F5D38E] text-[#060912] font-semibold'
                  : 'bg-white/[0.05] text-[#C8C1B4] hover:text-[#FFFDF7]'
              }`}
            >
              全部 ({OPTICS_SCIENTISTS.length})
            </button>
            {OPTICS_ERAS.map((era) => (
              <button
                key={era.id}
                type="button"
                onClick={() => setBranchFilter(era.id)}
                className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  branchFilter === era.id
                    ? 'bg-[#F5D38E] text-[#060912] font-semibold'
                    : 'bg-white/[0.05] text-[#C8C1B4] hover:text-[#FFFDF7]'
                }`}
              >
                {era.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Scientist List */}
        <div className="optics-scroll flex-1 overflow-y-auto divide-y divide-white/[0.07]">
          {filtered.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-[#8D867B]">
              未找到匹配的光学科学家或实验关键词，请尝试清除筛选条件。
            </div>
          ) : (
            filtered.map((sci) => (
              <button
                key={sci.id}
                type="button"
                onClick={() => onSelectScientist(sci)}
                className="group w-full text-left px-6 py-4 hover:bg-white/[0.045] transition-colors cursor-pointer"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span className="font-editorial text-base font-semibold text-[#FFFDF7] group-hover:text-[#F5D38E] transition-colors truncate">
                      {sci.name}
                    </span>
                    <span className="text-xs text-[#9F988C] truncate">
                      {sci.country}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-numeric text-xs text-[#F5D38E]/85">
                      {sci.discoveryYearLabel}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#8D867B] group-hover:text-[#F5D38E] transition-colors" />
                  </div>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-[#D2CBC0]/90">
                  {sci.coreAchievement}
                </p>

                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#8E877C]">
                  <span>{sci.branchLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-numeric truncate">{sci.keyExperimentOrFormula}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
