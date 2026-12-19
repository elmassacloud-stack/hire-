import React from 'react';
import { LucideIcon } from 'lucide-react';

export type StatCardTone =
  | 'navy'
  | 'emerald'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'indigo'
  | 'teal';

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  valueSuffix?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: LucideIcon;
  tone?: StatCardTone;
  progressPercent?: number;
  onClick?: () => void;
  className?: string;
}

const TONE_STYLES: Record<
  StatCardTone,
  {
    container: string;
    topAccent: string;
    label: string;
    value: string;
    subtitle: string;
    iconBox: string;
    progressTrack: string;
    progressBar: string;
  }
> = {
  navy: {
    container:
      'bg-gradient-to-br from-[#0F2942] via-[#173B5E] to-[#0D2136] dark:from-[#122642] dark:via-[#0F223B] dark:to-[#0A1628] border-[#214B73] dark:border-sky-400/25 text-white shadow-sm',
    topAccent: 'bg-gradient-to-r from-[#8CCCF0] via-[#38BDF8] to-[#0EA5E9]',
    label: 'text-sky-100/90',
    value: 'text-white',
    subtitle: 'text-sky-200/80',
    iconBox:
      'bg-white/12 text-[#8CCCF0] ring-1 ring-white/15 dark:bg-sky-400/15 dark:ring-sky-400/25',
    progressTrack: 'bg-white/15',
    progressBar: 'bg-gradient-to-r from-sky-300 to-cyan-200',
  },
  emerald: {
    container:
      'bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#065F46] dark:from-[#063E30] dark:via-[#05523D] dark:to-[#042E24] border-emerald-500/40 dark:border-emerald-400/25 text-white shadow-sm',
    topAccent: 'bg-gradient-to-r from-emerald-300 via-teal-300 to-emerald-400',
    label: 'text-emerald-100/90',
    value: 'text-white',
    subtitle: 'text-emerald-200/80',
    iconBox:
      'bg-white/12 text-emerald-200 ring-1 ring-white/15 dark:bg-emerald-400/15 dark:ring-emerald-400/25',
    progressTrack: 'bg-white/15',
    progressBar: 'bg-gradient-to-r from-emerald-300 to-teal-200',
  },
  sky: {
    container:
      'bg-gradient-to-br from-[#0C4A6E] via-[#0369A1] to-[#075985] dark:from-[#0A3A57] dark:via-[#094C73] dark:to-[#072C44] border-sky-400/40 dark:border-sky-400/25 text-white shadow-sm',
    topAccent: 'bg-gradient-to-r from-sky-200 via-cyan-300 to-sky-400',
    label: 'text-sky-100/90',
    value: 'text-white',
    subtitle: 'text-sky-200/80',
    iconBox:
      'bg-white/12 text-sky-200 ring-1 ring-white/15 dark:bg-sky-400/15 dark:ring-sky-400/25',
    progressTrack: 'bg-white/15',
    progressBar: 'bg-gradient-to-r from-sky-300 to-cyan-200',
  },
  amber: {
    container:
      'bg-gradient-to-br from-[#78350F] via-[#B45309] to-[#92400E] dark:from-[#5C290B] dark:via-[#7C370D] dark:to-[#451D07] border-amber-400/40 dark:border-amber-400/25 text-white shadow-sm',
    topAccent: 'bg-gradient-to-r from-amber-200 via-amber-300 to-orange-300',
    label: 'text-amber-100/90',
    value: 'text-white',
    subtitle: 'text-amber-200/85',
    iconBox:
      'bg-white/12 text-amber-200 ring-1 ring-white/15 dark:bg-amber-400/15 dark:ring-amber-400/25',
    progressTrack: 'bg-white/15',
    progressBar: 'bg-gradient-to-r from-amber-300 to-yellow-200',
  },
  rose: {
    container:
      'bg-gradient-to-br from-[#881337] via-[#BE123C] to-[#9F1239] dark:from-[#630F29] dark:via-[#831234] dark:to-[#4C0A1E] border-rose-400/40 dark:border-rose-400/25 text-white shadow-sm',
    topAccent: 'bg-gradient-to-r from-rose-200 via-pink-300 to-rose-400',
    label: 'text-rose-100/90',
    value: 'text-white',
    subtitle: 'text-rose-200/80',
    iconBox:
      'bg-white/12 text-rose-200 ring-1 ring-white/15 dark:bg-rose-400/15 dark:ring-rose-400/25',
    progressTrack: 'bg-white/15',
    progressBar: 'bg-gradient-to-r from-rose-300 to-pink-200',
  },
  indigo: {
    container:
      'bg-gradient-to-br from-[#312E81] via-[#4338CA] to-[#3730A3] dark:from-[#252263] dark:via-[#312B85] dark:to-[#1E1B4B] border-indigo-400/40 dark:border-indigo-400/25 text-white shadow-sm',
    topAccent: 'bg-gradient-to-r from-violet-300 via-indigo-300 to-purple-400',
    label: 'text-indigo-100/90',
    value: 'text-white',
    subtitle: 'text-indigo-200/80',
    iconBox:
      'bg-white/12 text-indigo-200 ring-1 ring-white/15 dark:bg-indigo-400/15 dark:ring-indigo-400/25',
    progressTrack: 'bg-white/15',
    progressBar: 'bg-gradient-to-r from-indigo-300 to-violet-200',
  },
  teal: {
    container:
      'bg-gradient-to-br from-[#134E4A] via-[#0F766E] to-[#115E59] dark:from-[#0E3A37] dark:via-[#11524C] dark:to-[#0A2B28] border-teal-400/40 dark:border-teal-400/25 text-white shadow-sm',
    topAccent: 'bg-gradient-to-r from-teal-200 via-cyan-300 to-teal-400',
    label: 'text-teal-100/90',
    value: 'text-white',
    subtitle: 'text-teal-200/80',
    iconBox:
      'bg-white/12 text-teal-200 ring-1 ring-white/15 dark:bg-teal-400/15 dark:ring-teal-400/25',
    progressTrack: 'bg-white/15',
    progressBar: 'bg-gradient-to-r from-teal-300 to-cyan-200',
  },
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  valueSuffix,
  subtitle,
  icon: Icon,
  tone = 'navy',
  progressPercent,
  onClick,
  className = '',
}) => {
  const styles = TONE_STYLES[tone];
  const interactiveClasses = onClick
    ? 'cursor-pointer hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg dark:hover:shadow-slate-950/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400'
    : 'hover:shadow-md';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`relative overflow-hidden rounded-2xl border transition-all duration-200 ${styles.container} ${interactiveClasses} ${className}`}
    >
      {/* Crisp hairline top accent */}
      <div className={`h-[3px] w-full ${styles.topAccent}`} />

      {/* Subtle ambient depth glow */}
      <div className="pointer-events-none absolute -top-10 -end-10 w-28 h-28 rounded-full bg-white/[0.07] blur-2xl" />

      <div className="relative p-4 sm:p-5 flex flex-col justify-between h-full">
        <div className="flex items-start justify-between gap-3">
          <span className={`text-xs font-bold leading-snug tracking-tight ${styles.label}`}>
            {label}
          </span>
          {Icon && (
            <div
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 ${styles.iconBox}`}
            >
              <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
          )}
        </div>

        <div className="mt-3.5 flex items-baseline gap-2 flex-wrap">
          <div
            className={`text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums leading-none ${styles.value}`}
          >
            {value}
          </div>
          {valueSuffix && <div className="text-xs font-bold">{valueSuffix}</div>}
        </div>

        {typeof progressPercent === 'number' && (
          <div className={`w-full h-1.5 rounded-full overflow-hidden mt-3.5 ${styles.progressTrack}`}>
            <div
              className={`h-full rounded-full transition-all duration-300 ${styles.progressBar}`}
              style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
            />
          </div>
        )}

        {subtitle && (
          <div className={`text-[11px] sm:text-xs font-semibold mt-2.5 leading-snug ${styles.subtitle}`}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
