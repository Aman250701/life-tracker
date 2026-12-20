export interface PaletteOption {
  hex: string;
  label: string;
  cellClass: string;
  chipClass: string;
  dotClass: string;
  swatchClass: string;
}

/**
 * Curated Tailwind-class palette so era/milestone colors never depend on inline
 * style attributes, keeping strict `style-src 'self'` CSP 100% clean.
 */
export const COLOR_PALETTE: PaletteOption[] = [
  {
    hex: '#10b981',
    label: 'Emerald',
    cellClass: 'bg-emerald-500/35 border-emerald-400/50',
    chipClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
    dotClass: 'bg-emerald-400',
    swatchClass: 'bg-emerald-500',
  },
  {
    hex: '#3b82f6',
    label: 'Blue',
    cellClass: 'bg-blue-500/35 border-blue-400/50',
    chipClass: 'border-blue-500/40 bg-blue-500/10 text-blue-200',
    dotClass: 'bg-blue-400',
    swatchClass: 'bg-blue-500',
  },
  {
    hex: '#8b5cf6',
    label: 'Violet',
    cellClass: 'bg-violet-500/35 border-violet-400/50',
    chipClass: 'border-violet-500/40 bg-violet-500/10 text-violet-200',
    dotClass: 'bg-violet-400',
    swatchClass: 'bg-violet-500',
  },
  {
    hex: '#f59e0b',
    label: 'Amber',
    cellClass: 'bg-amber-500/35 border-amber-400/50',
    chipClass: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
    dotClass: 'bg-amber-400',
    swatchClass: 'bg-amber-500',
  },
  {
    hex: '#f43f5e',
    label: 'Rose',
    cellClass: 'bg-rose-500/35 border-rose-400/50',
    chipClass: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
    dotClass: 'bg-rose-400',
    swatchClass: 'bg-rose-500',
  },
  {
    hex: '#06b6d4',
    label: 'Cyan',
    cellClass: 'bg-cyan-500/35 border-cyan-400/50',
    chipClass: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200',
    dotClass: 'bg-cyan-400',
    swatchClass: 'bg-cyan-500',
  },
  {
    hex: '#ec4899',
    label: 'Pink',
    cellClass: 'bg-pink-500/35 border-pink-400/50',
    chipClass: 'border-pink-500/40 bg-pink-500/10 text-pink-200',
    dotClass: 'bg-pink-400',
    swatchClass: 'bg-pink-500',
  },
  {
    hex: '#84cc16',
    label: 'Lime',
    cellClass: 'bg-lime-500/35 border-lime-400/50',
    chipClass: 'border-lime-500/40 bg-lime-500/10 text-lime-200',
    dotClass: 'bg-lime-400',
    swatchClass: 'bg-lime-500',
  },
];

export function resolvePalette(hex: string): PaletteOption {
  const normalized = hex.toLowerCase();
  return (
    COLOR_PALETTE.find((item) => item.hex === normalized) ?? COLOR_PALETTE[0]!
  );
}
