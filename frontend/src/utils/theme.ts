import { createTheme } from '@mui/material/styles';

declare module '@mui/material/styles' {
  interface Palette {
    black: Palette['primary'];
  }
  interface PaletteOptions {
    black?: PaletteOptions['primary'];
  }
}

export const theme = createTheme({
  palette: {
    primary: {
      main: '#0d9488',
      light: '#f0fdfa',
      contrastText: '#ffffff',
    },
    secondary: {
      main: '#0f172a',
    },
    black: {
      main: '#000000',
    },
    error: {
      main: '#ef4444',
      light: '#fef2f2',
    },
    background: {
      default: '#ffffff',
      paper: '#ffffff',
    },
  },

  typography: {
    fontFamily: 'Inter, system-ui, sans-serif',
    h6: { fontWeight: 700 },
    subtitle1: { fontWeight: 600 },
    button: {
      textTransform: 'none',
      fontWeight: 700,
    },
  },

});
