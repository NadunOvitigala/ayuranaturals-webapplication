import { Box, Typography } from "@mui/material";

export default function Logo({ light = false, compact = false, full = false }) {
  if (full) {
    return (
      <Box
        component="img"
        src="/ayura-naturals-logo.png"
        alt="Ayura Naturals"
        sx={{
          width: "100%",
          maxWidth: compact ? 240 : 300,
          height: "auto",
          display: "block",
          bgcolor: "#F7F7F7",
          borderRadius: 3,
          p: 1,
        }}
      />
    );
  }

  const title = light ? "#F4FAF6" : "#3D2914";
  const muted = light ? "rgba(244,250,246,0.72)" : "#5E7368";

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
      <Box
        sx={{
          width: compact ? 42 : 52,
          height: compact ? 42 : 52,
          bgcolor: "#fff",
          borderRadius: 2,
          p: 0.4,
          flexShrink: 0,
          display: "grid",
          placeItems: "center",
        }}
      >
        <Box
          component="img"
          src="/logo-mark.png"
          alt=""
          sx={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            color: title,
            fontWeight: 700,
            lineHeight: 1.15,
            fontSize: compact ? "0.98rem" : "1.05rem",
            letterSpacing: "-0.02em",
          }}
        >
          Ayura Naturals
        </Typography>
        {!compact && (
          <Typography sx={{ color: muted, fontSize: "0.75rem", lineHeight: 1.3 }}>
            Customer portal
          </Typography>
        )}
      </Box>
    </Box>
  );
}
