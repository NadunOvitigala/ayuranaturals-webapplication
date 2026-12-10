import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, CircularProgress, Paper, Stack, Typography } from "@mui/material";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import AddIcon from "@mui/icons-material/Add";
import StatCard from "../components/StatCard";
import { BRAND } from "../constants/brand";
import { listAllBills, listCustomers } from "../utils/api";
import { customerBalances, formatMoney, periodStats } from "../utils/billing";
import { formatDate, formatLongDate, monthRange } from "../utils/dates";

export default function Dashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [customers, setCustomers] = useState([]);
  const [bills, setBills] = useState([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [customerResult, billResult] = await Promise.all([listCustomers(), listAllBills()]);
        if (cancelled) return;
        setCustomers(customerResult.customers || []);
        setBills(billResult.bills || []);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const range = monthRange();
  const stats = periodStats(customers, bills, range.from, range.to);
  const recent = [...customers].slice(0, 5);
  const owing = customerBalances(customers, bills)
    .filter((row) => row.due > 0.009)
    .sort((a, b) => b.due - a.due)
    .slice(0, 5);
  const rate = stats.charges > 0 ? `${Math.round((stats.collected / stats.charges) * 100)}%` : "—";

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: "1.6rem", md: "2rem" } }}>
            Welcome back
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {formatLongDate()} · {BRAND.name}
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate("/customers?new=1")}>
          Add customer
        </Button>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}
      {loading ? (
        <Box sx={{ display: "grid", placeItems: "center", minHeight: 240 }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
            }}
          >
            <StatCard label="Customers this month" value={stats.customersAdded} hint="Added in the current month" icon={<PeopleAltOutlinedIcon />} />
            <StatCard label="Charges" value={formatMoney(stats.charges)} hint="Treatment and product charges" icon={<ReceiptLongOutlinedIcon />} />
            <StatCard label="Collected" value={formatMoney(stats.collected)} hint={`Collection rate ${rate}`} icon={<PaymentsOutlinedIcon />} />
            <StatCard label="Balance" value={formatMoney(stats.balance)} hint="Charges minus collections" icon={<AccountBalanceWalletOutlinedIcon />} />
          </Box>

          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", lg: "1.2fr 0.8fr" } }}>
            <Paper sx={{ p: { xs: 2, md: 2.5 } }}>
              <Typography variant="h6">Recent customers</Typography>
              <Stack spacing={1.25} sx={{ mt: 2 }}>
                {recent.length === 0 && (
                  <Typography color="text.secondary">No customers yet. Add the first customer to start a bill.</Typography>
                )}
                {recent.map((customer) => (
                  <Stack
                    key={customer.customerId}
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    spacing={2}
                    sx={{ py: 1, borderBottom: "1px solid", borderColor: "divider" }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 650 }} noWrap>
                        {customer.fullName}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {customer.phoneNumber} · {formatDate(customer.addedDate)}
                      </Typography>
                    </Box>
                    <Button size="small" onClick={() => navigate(`/customers/${customer.customerId}/bill`)}>
                      Bill
                    </Button>
                  </Stack>
                ))}
              </Stack>
            </Paper>

            <Paper sx={{ p: { xs: 2, md: 2.5 } }}>
              <Typography variant="h6">Balances due</Typography>
              <Stack spacing={1.25} sx={{ mt: 2 }}>
                {owing.length === 0 && <Typography color="text.secondary">No outstanding balances.</Typography>}
                {owing.map((row) => (
                  <Stack key={row.customer.customerId} direction="row" justifyContent="space-between" alignItems="center">
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 650 }} noWrap>
                        {row.customer.fullName}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {row.customer.phoneNumber}
                      </Typography>
                    </Box>
                    <Typography sx={{ fontWeight: 700, color: "error.main" }}>{formatMoney(row.due)}</Typography>
                  </Stack>
                ))}
              </Stack>
              <Button sx={{ mt: 2 }} onClick={() => navigate("/summary")}>
                Open summary
              </Button>
            </Paper>
          </Box>
        </>
      )}
    </Stack>
  );
}
