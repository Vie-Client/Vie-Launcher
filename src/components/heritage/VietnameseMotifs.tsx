import React from 'react';
import vieLogoUrl from '../../assets/vie-logo.png';

/**
 * Authentic Vie Client dragon logo imported directly from client assets.
 */
export function VieMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src={vieLogoUrl}
      alt="Vie"
      width={size}
      height={size}
      className={`shrink-0 select-none object-contain ${className}`}
      draggable={false}
    />
  );
}

/** Hairline horizontal divider with subtle dot accent. */
export function LacVietDivider({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`} aria-hidden="true">
      <div className="h-px flex-1 bg-line-subtle" />
      <span className="h-1 w-1 shrink-0 rounded-full bg-bronze/60" />
      <div className="h-px flex-1 bg-line-subtle" />
    </div>
  );
}

/** Clean minimal loading spinner. */
export function LotusSpinner({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`animate-spin text-bronze ${className}`}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.2" />
      <path d="M12 2.5 A9.5 9.5 0 0 1 21.5 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/* Backwards-compatible aliases */
export const LacVietCrest = VieMark;
export const LacLongDragonCrest = VieMark;
export function DongSonEngraving({ className = '' }: { className?: string }) {
  return <div className={className} aria-hidden="true" />;
}
export const DongSonDrumBackdrop = DongSonEngraving;
