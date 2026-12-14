/** The only place colours are defined. Flat colours, no gradients. */
export const colors = {
  navy: '#1F3A6B', // estimated, confirm from Elementor
  crimson: '#D6294A', // estimated, confirm from Elementor
  background: '#F5F7FA',
  surface: '#FFFFFF',
  border: '#E5E7EB',
  textPrimary: '#1F2937',
  textMuted: '#6B7280',
};

/** Makes every colour available to CSS, for example `var(--navy)` or `var(--textMuted)`. */
export function applyTokens() {
  for (const [name, value] of Object.entries(colors)) {
    document.documentElement.style.setProperty(`--${name}`, value);
  }
}
