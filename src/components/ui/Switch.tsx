import React from 'react';
import { motion } from 'framer-motion';
import { soundEngine } from '../../audio/soundEngine';

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}

/** Apple iOS / macOS System Settings spring toggle switch. */
export function Switch({ checked, onChange, disabled = false, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        soundEngine.playToggle(!checked);
        onChange(!checked);
      }}
      className={`relative inline-flex h-[22px] w-[38px] shrink-0 cursor-pointer items-center rounded-full border p-[2px] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? 'justify-end border-jade bg-jade shadow-[inset_0_1px_1px_rgba(255,255,255,0.22)]'
          : 'justify-start border-white/[0.12] bg-white/[0.10]'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 540, damping: 34 }}
        className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      />
    </button>
  );
}
