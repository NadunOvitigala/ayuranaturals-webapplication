import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Box, CircularProgress, CssBaseline, ThemeProvider } from "@mui/material";
import { Amplify } from "aws-amplify";
import { getCurrentUser, signOut } from "aws-amplify/auth";
import theme from "./theme";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Customers from "./pages/Customers";
import Bill from "./pages/Bill";
import Summary from "./pages/Summary";
import { AWS_CONFIG, isAwsConfigured } from "./constants/aws";

if (isAwsConfigured()) {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: AWS_CONFIG.userPoolId,
        userPoolClientId: AWS_CONFIG.userPoolClientId,
        loginWith: { email: true },
      },
    },
  });
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    if (!isAwsConfigured()) {
      setAuthLoading(false);
      return;
    }
    getCurrentUser()
      .then((current) => setUser(current))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const handleSignOut = async () => {
    await signOut();
    setUser(null);
  };

  if (authLoading) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
          <CircularProgress />
        </Box>
      </ThemeProvider>
    );
  }

  const email = user?.signInDetails?.loginId || user?.username || "";

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        {!user ? (
          <Login onLogin={setUser} />
        ) : (
          <Layout onSignOut={handleSignOut} userEmail={email}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/customers/:customerId/bill" element={<Bill />} />
              <Route path="/summary" element={<Summary />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        )}
      </BrowserRouter>
    </ThemeProvider>
  );
}
