import { useState } from "react";
import { confirmSignIn, getCurrentUser, signIn, signOut } from "aws-amplify/auth";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import MailOutlineIcon from "@mui/icons-material/MailOutline";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import Logo from "../components/Logo";
import { BRAND, BRAND_COLORS } from "../constants/brand";
import { isAwsConfigured } from "../constants/aws";

const FEATURES = [
  { icon: <PeopleAltOutlinedIcon />, label: "Customer records" },
  { icon: <ReceiptLongOutlinedIcon />, label: "Bills and payments" },
  { icon: <VerifiedUserOutlinedIcon />, label: "Staff-only access" },
];

function messageFor(error) {
  const name = error?.name || "";
  if (name === "NotAuthorizedException") return "Incorrect email or password.";
  if (name === "UserNotFoundException") return "No staff account found for this email.";
  if (name === "UserAlreadyAuthenticatedException") return "ALREADY";
  return error?.message || "Sign in failed. Please try again.";
}

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const finish = async () => {
    const current = await getCurrentUser();
    onLogin(current);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!isAwsConfigured()) {
      setError("The portal is not connected to login yet.");
      return;
    }
    setLoading(true);
    try {
      if (needsNewPassword) {
        if (newPassword.length < 8) {
          setError("Use at least 8 characters for the new password.");
          setLoading(false);
          return;
        }
        await confirmSignIn({ challengeResponse: newPassword });
        await finish();
        return;
      }

      const result = await signIn({ username: email.trim().toLowerCase(), password });
      if (result.nextStep?.signInStep === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") {
        setNeedsNewPassword(true);
        setError("Choose a new password to finish signing in.");
        return;
      }
      await finish();
    } catch (err) {
      if (messageFor(err) === "ALREADY") {
        await finish();
        return;
      }
      if (err?.name === "UserAlreadyAuthenticatedException") {
        await signOut();
        setError("Please sign in again.");
        return;
      }
      setError(messageFor(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", bgcolor: BRAND_COLORS.skyLight }}>
      <Box
        sx={{
          display: { xs: "none", md: "flex" },
          flex: 1.1,
          flexDirection: "column",
          justifyContent: "space-between",
          p: 7,
          color: "#F4FAF6",
          background: `linear-gradient(160deg, ${BRAND_COLORS.navy} 0%, ${BRAND_COLORS.navyLight} 48%, ${BRAND_COLORS.primaryDark} 100%)`,
        }}
      >
        <Logo full />
        <Box>
          <Typography variant="overline" sx={{ letterSpacing: "0.16em", color: "rgba(244,250,246,0.7)" }}>
            Staff portal
          </Typography>
          <Typography variant="h3" sx={{ color: "#fff", fontWeight: 700, letterSpacing: "-0.03em", mt: 1, maxWidth: 460 }}>
            Customers, bills, and the clinic summary in one place.
          </Typography>
          <Typography sx={{ mt: 2, maxWidth: 440, color: "rgba(244,250,246,0.78)", lineHeight: 1.6 }}>
            {BRAND.tagline}
          </Typography>
          <Stack spacing={1.5} sx={{ mt: 4 }}>
            {FEATURES.map((feature) => (
              <Stack key={feature.label} direction="row" spacing={1.5} alignItems="center">
                <Box
                  sx={{
                    width: 36,
                    height: 36,
                    borderRadius: 2,
                    display: "grid",
                    placeItems: "center",
                    bgcolor: "rgba(255,255,255,0.1)",
                  }}
                >
                  {feature.icon}
                </Box>
                <Typography sx={{ fontWeight: 600 }}>{feature.label}</Typography>
              </Stack>
            ))}
          </Stack>
        </Box>
        <Typography variant="body2" sx={{ color: "rgba(244,250,246,0.65)" }}>
          {BRAND.phone} · {BRAND.websiteLabel}
        </Typography>
      </Box>

      <Box sx={{ flex: 0.9, display: "flex", alignItems: "center", justifyContent: "center", p: { xs: 2.5, md: 6 } }}>
        <Box component="form" onSubmit={submit} sx={{ width: "100%", maxWidth: 420 }}>
          <Box sx={{ display: { xs: "block", md: "none" }, mb: 3 }}>
            <Logo full compact />
          </Box>
          <Typography variant="h4" sx={{ fontSize: { xs: "1.8rem", md: "2rem" } }}>
            Sign in
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
            Use the staff email and password for {BRAND.name}.
          </Typography>
          {error && (
            <Alert severity={needsNewPassword ? "info" : "error"} sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <Stack spacing={2}>
            <TextField
              label="Email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={needsNewPassword}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <MailOutlineIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              label={needsNewPassword ? "New password" : "Password"}
              type="password"
              autoComplete={needsNewPassword ? "new-password" : "current-password"}
              value={needsNewPassword ? newPassword : password}
              onChange={(event) =>
                needsNewPassword ? setNewPassword(event.target.value) : setPassword(event.target.value)
              }
              required
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <LockOutlinedIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            <Button type="submit" variant="contained" size="large" disabled={loading} sx={{ minHeight: 48 }}>
              {loading ? <CircularProgress size={22} color="inherit" /> : needsNewPassword ? "Update password" : "Sign in"}
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 3 }}>
            Authorized staff only. Customer records stay inside this portal.
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
