import { Box, Typography } from "@mui/material";

export default function Logo({ light = false, compact = false }) {
  const title = light ? "#F4FAF6" : "#1F6B45";
  const muted = light ? "rgba(244,250,246,0.72)" : "#5E7368";
  const leaf = light ? "#D8F3E2" : "#1F6B45";
  const plate = light ? "rgba(255,255,255,0.12)" : "#E5F3EB";
  const vein = light ? "#0E2A1C" : "#F4FAF6";

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
      <Box sx={{ width: compact ? 36 : 44, height: compact ? 36 : 44, flexShrink: 0 }}>
        <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
          <rect width="48" height="48" rx="14" fill={plate} />
          <path
            d="M24 10c6.2 6 10.5 11.4 10.5 18.2a10.5 10.5 0 1 1-21 0C13.5 21.4 17.8 16 24 10z"
            fill={leaf}
          />
          <path
            d="M24 16.5c2 4.6 3 8 3 12"
            stroke={vein}
            strokeWidth="1.7"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            color: title,
            fontWeight: 700,
            lineHeight: 1.15,
            fontSize: compact ? "0.98rem" : "1.12rem",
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
