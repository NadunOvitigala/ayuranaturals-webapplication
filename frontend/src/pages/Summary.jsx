import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import StatCard from "../components/StatCard";
import { listAllBills, listCustomers } from "../utils/api";
import { customerBalances, formatMoney, periodStats } from "../utils/billing";
import { formatDate, monthRange, todayISO, yearRange } from "../utils/dates";

export default function Summary() {
  const navigate = useNavigate();
  const initial = monthRange();
  const [preset, setPreset] = useState("month");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [customers, setCustomers] = useState([]);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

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
  }, [refreshKey]);

  const applyPreset = (value) => {
    if (!value) return;
    setPreset(value);
    if (value === "today") {
      const today = todayISO();
      setFrom(today);
      setTo(today);
    } else if (value === "month") {
      const range = monthRange();
      setFrom(range.from);
      setTo(range.to);
    } else if (value === "year") {
      const range = yearRange();
      setFrom(range.from);
      setTo(range.to);
    } else if (value === "all") {
      setFrom("");
      setTo("");
    }
  };

  const stats = useMemo(() => periodStats(customers, bills, from, to), [customers, bills, from, to]);
  const owing = useMemo(
    () =>
      customerBalances(customers, bills)
        .filter((row) => row.due > 0.009)
        .sort((a, b) => b.due - a.due),
    [customers, bills]
  );
  const rate = stats.charges > 0 ? `${Math.round((stats.collected / stats.charges) * 100)}%` : "—";
  const rangeLabel = preset === "all" || (!from && !to) ? "All dates" : `${formatDate(from)} – ${formatDate(to)}`;

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={2}>
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: "1.6rem", md: "2rem" } }}>
            Summary
          </Typography>
          <Typography color="text.secondary">{rangeLabel}</Typography>
        </Box>
        <Button startIcon={<RefreshIcon />} onClick={() => setRefreshKey((value) => value + 1)}>
          Refresh
        </Button>
      </Stack>

      <Paper sx={{ p: 2 }}>
        <Stack spacing={2}>
          <ToggleButtonGroup
            exclusive
            value={preset}
            onChange={(_, value) => applyPreset(value)}
            size="small"
            sx={{ flexWrap: "wrap" }}
          >
            <ToggleButton value="today">Today</ToggleButton>
            <ToggleButton value="month">This month</ToggleButton>
            <ToggleButton value="year">This year</ToggleButton>
            <ToggleButton value="all">All time</ToggleButton>
          </ToggleButtonGroup>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              type="date"
              label="From"
              value={from}
              onChange={(event) => {
                setPreset("custom");
                setFrom(event.target.value);
              }}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <TextField
              type="date"
              label="To"
              value={to}
              onChange={(event) => {
                setPreset("custom");
                setTo(event.target.value);
              }}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
          </Stack>
        </Stack>
      </Paper>

      {error && <Alert severity="error">{error}</Alert>}
      {loading ? (
        <Box sx={{ display: "grid", placeItems: "center", minHeight: 220 }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" } }}>
            <StatCard label="Customers added" value={stats.customersAdded} hint="New records in this period" icon={<PeopleAltOutlinedIcon />} />
            <StatCard label="Charges" value={formatMoney(stats.charges)} hint="Billed in this period" icon={<ReceiptLongOutlinedIcon />} />
            <StatCard label="Collected" value={formatMoney(stats.collected)} hint={`Collection rate ${rate}`} icon={<PaymentsOutlinedIcon />} />
            <StatCard label="Period balance" value={formatMoney(stats.balance)} hint="Charges minus collections" icon={<AccountBalanceWalletOutlinedIcon />} />
          </Box>

          <Paper sx={{ overflow: "hidden" }}>
            <Box sx={{ p: 2.5, pb: 1 }}>
              <Typography variant="h6">Outstanding balances</Typography>
              <Typography variant="body2" color="text.secondary">
                Full balance still owed, including dates outside this filter. {owing.length} customer{owing.length === 1 ? "" : "s"}.
              </Typography>
            </Box>
            {owing.length === 0 ? (
              <Typography sx={{ px: 2.5, pb: 2.5 }} color="text.secondary">Every recorded bill is settled.</Typography>
            ) : (
              <>
                <Box sx={{ display: { xs: "none", md: "block" } }}>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Customer</TableCell>
                        <TableCell>Phone</TableCell>
                        <TableCell align="right">Charges</TableCell>
                        <TableCell align="right">Paid</TableCell>
                        <TableCell align="right">Due</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {owing.map((row) => (
                        <TableRow key={row.customer.customerId} hover>
                          <TableCell sx={{ fontWeight: 650 }}>{row.customer.fullName}</TableCell>
                          <TableCell>{row.customer.phoneNumber}</TableCell>
                          <TableCell align="right">{formatMoney(row.charges)}</TableCell>
                          <TableCell align="right">{formatMoney(row.paid)}</TableCell>
                          <TableCell align="right" sx={{ color: "error.main", fontWeight: 700 }}>{formatMoney(row.due)}</TableCell>
                          <TableCell align="right">
                            <Button size="small" onClick={() => navigate(`/customers/${row.customer.customerId}/bill`)}>Open bill</Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
                <Stack spacing={1.25} sx={{ display: { xs: "flex", md: "none" }, p: 2 }}>
                  {owing.map((row) => (
                    <Paper key={row.customer.customerId} variant="outlined" sx={{ p: 1.5, boxShadow: "none" }}>
                      <Typography sx={{ fontWeight: 700 }}>{row.customer.fullName}</Typography>
                      <Typography variant="body2" color="text.secondary">{row.customer.phoneNumber}</Typography>
                      <Typography sx={{ color: "error.main", fontWeight: 700, my: 0.5 }}>{formatMoney(row.due)} due</Typography>
                      <Button size="small" onClick={() => navigate(`/customers/${row.customer.customerId}/bill`)}>Open bill</Button>
                    </Paper>
                  ))}
                </Stack>
              </>
            )}
          </Paper>
        </>
      )}
    </Stack>
  );
}
