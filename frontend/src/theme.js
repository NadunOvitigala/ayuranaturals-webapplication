import { createTheme } from "@mui/material/styles";
import { BRAND_COLORS } from "./constants/brand";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: BRAND_COLORS.primary,
      light: BRAND_COLORS.primaryLight,
      dark: BRAND_COLORS.primaryDark,
      contrastText: "#FFFFFF",
    },
    secondary: {
      main: BRAND_COLORS.gold,
      dark: "#7C6230",
      contrastText: "#FFFFFF",
    },
    background: {
      default: BRAND_COLORS.skyLight,
      paper: "#FFFFFF",
    },
    success: { main: "#1F8A4C" },
    error: { main: "#C2413B" },
    warning: { main: "#B7791F" },
    text: {
      primary: BRAND_COLORS.navy,
      secondary: "#5E7368",
    },
    divider: "#DCE8E1",
  },
  typography: {
    fontFamily: '"Plus Jakarta Sans", "Segoe UI", sans-serif',
    h4: { fontWeight: 700, letterSpacing: "-0.02em", color: BRAND_COLORS.navy },
    h5: { fontWeight: 700, letterSpacing: "-0.02em" },
    h6: { fontWeight: 650 },
    button: { textTransform: "none", fontWeight: 600 },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          minHeight: 42,
          paddingInline: 18,
          boxShadow: "none",
        },
        contained: {
          "&:hover": { boxShadow: "0 8px 20px rgba(31, 107, 69, 0.22)" },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { minWidth: 40, minHeight: 40 } },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          border: "1px solid #E2EEE7",
          boxShadow: "0 1px 2px rgba(14, 42, 28, 0.04), 0 8px 24px rgba(14, 42, 28, 0.04)",
        },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          "& .MuiTableCell-head": {
            fontWeight: 650,
            fontSize: "0.75rem",
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            color: BRAND_COLORS.navyLight,
            backgroundColor: BRAND_COLORS.skyLight,
            whiteSpace: "nowrap",
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { "@media (max-width:600px)": { padding: "10px 12px" } },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          margin: 16,
          width: "calc(100% - 32px)",
          maxHeight: "calc(100% - 32px)",
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: { root: { borderRadius: 10 } },
    },
  },
});

export default theme;
