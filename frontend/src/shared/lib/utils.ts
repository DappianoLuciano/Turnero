import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge only knows Tailwind's own classes: it would read our custom `bg-stripes` (a background
 * *image*, see index.css) as a background *color* and drop the `bg-card` next to it, leaving a transparent
 * panel. Registering it in the right group keeps both.
 */
const twMerge = extendTailwindMerge({
  extend: { classGroups: { 'bg-image': ['bg-stripes'] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
