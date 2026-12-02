// Allbody theme: light pink and salmon.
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

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 36 } as const;

export const radius = { md: 12, lg: 16, xl: 24, pill: 999 } as const;

// Compact, clean type. Users' system text size still scales these.
export const type = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const },
  title: { fontSize: 23, lineHeight: 29, fontWeight: '700' as const },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, lineHeight: 21, fontWeight: '600' as const },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
} as const;

// Minimum comfortable tap target (above the 44pt / 48dp platform minimums).
export const TAP = 48;
