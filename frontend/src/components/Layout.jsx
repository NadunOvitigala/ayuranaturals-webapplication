import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AppBar,
  Avatar,
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import AssessmentOutlinedIcon from "@mui/icons-material/AssessmentOutlined";
import LogoutIcon from "@mui/icons-material/Logout";
import MenuIcon from "@mui/icons-material/Menu";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import Logo from "./Logo";
import { BRAND, BRAND_COLORS } from "../constants/brand";

const DRAWER_WIDTH = 268;

const NAV = [
  { label: "Dashboard", path: "/", icon: <DashboardIcon /> },
  { label: "Customers", path: "/customers", icon: <PeopleAltOutlinedIcon /> },
  { label: "Summary", path: "/summary", icon: <AssessmentOutlinedIcon /> },
];

function pageTitle(pathname) {
  if (pathname.includes("/bill")) return "Customer bill";
  if (pathname.startsWith("/customers")) return "Customers";
  if (pathname.startsWith("/summary")) return "Summary";
  return "Dashboard";
}

function isActive(pathname, path) {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

export default function Layout({ children, onSignOut, userEmail }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const initial = (userEmail || "A").slice(0, 1).toUpperCase();

  const go = (path) => {
    navigate(path);
    if (isMobile) setOpen(false);
  };

  const drawer = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", color: "#fff" }}>
      <Box sx={{ px: 2.5, py: 2.5 }}>
        <Logo light />
      </Box>
      <Divider sx={{ borderColor: "rgba(255,255,255,0.08)", mx: 2 }} />
      <List sx={{ px: 1.5, py: 2, flex: 1 }}>
        {NAV.map((item) => {
          const active = isActive(location.pathname, item.path);
          return (
            <ListItemButton
              key={item.path}
              onClick={() => go(item.path)}
              sx={{
                borderRadius: 2.5,
                mb: 0.75,
                py: 1.2,
                color: active ? "#fff" : "rgba(255,255,255,0.75)",
                bgcolor: active ? "primary.main" : "transparent",
                "&:hover": { bgcolor: active ? "primary.dark" : "rgba(255,255,255,0.08)" },
              }}
            >
              <ListItemIcon sx={{ color: "inherit", minWidth: 40 }}>{item.icon}</ListItemIcon>
              <ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: active ? 700 : 500 }} />
            </ListItemButton>
          );
        })}
      </List>
      <Box sx={{ px: 2, pb: 1 }}>
        <ListItemButton
          component="a"
          href={BRAND.website}
          target="_blank"
          rel="noopener noreferrer"
          sx={{
            borderRadius: 2,
            bgcolor: "rgba(255,255,255,0.06)",
            "&:hover": { bgcolor: "rgba(255,255,255,0.1)" },
          }}
        >
          <ListItemIcon sx={{ color: "primary.light", minWidth: 36 }}>
            <OpenInNewIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary={BRAND.websiteLabel}
            secondary="Public website"
            primaryTypographyProps={{ fontSize: "0.85rem", fontWeight: 650, color: "#fff" }}
            secondaryTypographyProps={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.55)" }}
          />
        </ListItemButton>
      </Box>
      <Divider sx={{ borderColor: "rgba(255,255,255,0.08)", mx: 2 }} />
      <Box sx={{ p: 1.5 }}>
        <ListItemButton
          onClick={onSignOut}
          sx={{
            borderRadius: 2.5,
            color: "rgba(255,255,255,0.78)",
            "&:hover": { bgcolor: "rgba(194, 65, 59, 0.22)", color: "#FECACA" },
          }}
        >
          <ListItemIcon sx={{ color: "inherit", minWidth: 40 }}>
            <LogoutIcon />
          </ListItemIcon>
          <ListItemText primary="Sign out" />
        </ListItemButton>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
      <AppBar
        position="fixed"
        elevation={0}
        color="inherit"
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
          bgcolor: "rgba(244,250,246,0.92)",
          backdropFilter: "blur(10px)",
          borderBottom: "1px solid #E2EEE7",
        }}
      >
        <Toolbar sx={{ minHeight: 68 }}>
          {isMobile && (
            <IconButton edge="start" onClick={() => setOpen(true)} aria-label="Open menu" sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" sx={{ flex: 1, fontSize: "1.05rem" }}>
            {pageTitle(location.pathname)}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mr: 1.25, display: { xs: "none", sm: "block" } }}>
            {userEmail}
          </Typography>
          <Avatar sx={{ bgcolor: BRAND_COLORS.primary, width: 36, height: 36, fontSize: "0.9rem" }}>{initial}</Avatar>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: 0 }}>
        <Drawer
          variant={isMobile ? "temporary" : "permanent"}
          open={isMobile ? open : true}
          onClose={() => setOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            "& .MuiDrawer-paper": {
              width: DRAWER_WIDTH,
              boxSizing: "border-box",
              border: "none",
              background: `linear-gradient(180deg, ${BRAND_COLORS.navy} 0%, ${BRAND_COLORS.navyLight} 100%)`,
            },
          }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          mt: "68px",
          p: { xs: 2, md: 3 },
          pb: { xs: "calc(20px + env(safe-area-inset-bottom))", md: 4 },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}
