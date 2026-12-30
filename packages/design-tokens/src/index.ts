export const designTokens = {
  palette: {
    bgOuter: '#09182d',
    bgShell: '#143b6f',
    bgHeader: '#0d284d',
    panelSolid: '#205492',
    panelInset: '#102e55',
    panelEdge: '#5b96db',
    gold: '#ffca2b',
    goldInk: '#472b02',
    green: '#4ec464',
    red: '#ef5d65',
    purple: '#7b5fd0',
    textPrimary: '#ffffff',
    textSecondary: '#c6ddf7',
  },
  motion: {
    pressMs: 90,
    tabMs: 180,
    modalMs: 220,
    springEasing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  },
  layout: {
    shellMaxWidthPx: 500,
    minTouchTargetPx: 44,
  },
} as const;
