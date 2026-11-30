// Midstride theme: light pink and salmon.
// Every text pairing used here passes WCAG AA (4.5:1). Never put white text on `salmon` (2.3:1).

export const colors = {
  blush: '#FFF4F1', // app background
  surface: '#FFFFFF', // cards
  pinkSoft: '#FDE2DC', // selected options, highlights
  salmon: '#F4907D', // accents, progress fills (dark text only)
  salmonDeep: '#B9472F', // primary buttons with white text (5.2:1), links
  salmonPressed: '#9A3A26', // pressed state (7.0:1)
  ink: '#3B2522', // main text
  inkSoft: '#6E4F4A', // secondary text
  border: '#F2C9BF', // dividers, card outlines
  success: '#2E7D5B',
  warning: '#9A6200',
  danger: '#B42318',
  white: '#FFFFFF',
  peach: '#FFD3C2', // decorative art only
  rose: '#F7B5A8', // decorative art only
} as const;

// Soft header wash used at the top of each tab (decorative; text sits on blush-level contrast).
export const gradients = {
  header: ['#FDE2DC', '#FFF4F1'] as const,
  art: [
    ['#FDE2DC', '#F7B5A8'],
    ['#FFE8DC', '#FFC2AA'],
    ['#FBE0E4', '#F2A7B0'],
    ['#FFEDE5', '#F4907D'],
  ] as const,
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { md: 12, lg: 16, xl: 24, pill: 999 } as const;

// Large, readable type for a 45-65 audience. Users' system text size still scales these.
export const type = {
  display: { fontSize: 32, lineHeight: 40, fontWeight: '700' as const },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '700' as const },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  body: { fontSize: 17, lineHeight: 26, fontWeight: '400' as const },
  bodyStrong: { fontSize: 17, lineHeight: 26, fontWeight: '600' as const },
  small: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
} as const;

// Minimum comfortable tap target.
export const TAP = 56;
