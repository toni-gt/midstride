// Allbody theme: dark, matching the allbodyplus.com waitlist page (deep brown, glass cards, salmon accents).
// Names are kept from the old light theme so every screen switches at once; the comments say what each one is now.
// Text pairings pass WCAG AA (4.5:1): light text on the dark surfaces, dark `white` text on the salmon fills.

export const colors = {
  blush: '#1C1210', // app background (deep brown)
  surface: '#2A1C19', // cards ("dark glass")
  pinkSoft: '#3A2622', // selected options, highlights, soft cards
  salmon: '#F0A593', // accents, progress fills
  salmonDeep: '#F0A593', // primary buttons (with dark `white` text, 8.4:1), links and accent text on dark (8.6:1)
  salmonPressed: '#D98A77', // pressed state
  ink: '#FFF4F1', // main text (15:1 on the background)
  inkSoft: '#C9A39A', // secondary text (7.6:1)
  border: '#4A3330', // dividers, card outlines
  success: '#6FCF9F',
  warning: '#F2C46B',
  danger: '#FF8A7A',
  white: '#241512', // text and icons ON salmon/green/light fills (was white in the light theme)
  light: '#FFFFFF', // true white, for text on photos and dark scrims
  peach: '#5A3A33', // decorative art only
  rose: '#7A4A40', // decorative art only
} as const;

// Header wash at the top of each tab and decorative art gradients, now in warm dark browns.
export const gradients = {
  header: ['#3A2420', '#1C1210'] as const,
  art: [
    ['#3A2622', '#5A3A33'],
    ['#3D2620', '#6B4234'],
    ['#3A2228', '#62394A'],
    ['#3B2620', '#8A5444'],
  ] as const,
};

// Serif display face from the landing page ("My glow era is here"), used for big headings.
export const fonts = { display: 'Fraunces_800ExtraBold', displayItalic: 'Fraunces_800ExtraBold_Italic' } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 36 } as const;

export const radius = { md: 12, lg: 16, xl: 24, pill: 999 } as const;

// Compact, clean type. Users' system text size still scales these.
export const type = {
  display: { fontSize: 30, lineHeight: 36, fontFamily: 'Fraunces_800ExtraBold' },
  title: { fontSize: 25, lineHeight: 31, fontFamily: 'Fraunces_800ExtraBold' },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, lineHeight: 21, fontWeight: '600' as const },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
} as const;

// Minimum comfortable tap target (above the 44pt / 48dp platform minimums).
export const TAP = 48;
