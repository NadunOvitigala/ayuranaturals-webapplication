import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import AddIcon from "@mui/icons-material/Add";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import CustomerDialog from "../components/CustomerDialog";
import {
  createCustomer,
  deleteCustomer,
  listAllBills,
  listCustomers,
  searchCustomers,
  updateCustomer,
} from "../utils/api";
import { customerBalances, formatMoney } from "../utils/billing";
import { formatDate } from "../utils/dates";

export default function Customers() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const openedQuery = useRef(false);
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState([]);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const handle = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const [customerResult, billResult] = await Promise.all([
          query.trim() ? searchCustomers(query.trim()) : listCustomers(),
          listAllBills(),
        ]);
        if (cancelled) return;
        setCustomers(customerResult.customers || []);
        setBills(billResult.bills || []);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, query.trim() ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, refreshKey]);

  useEffect(() => {
    if (openedQuery.current || loading) return;
    if (params.get("new") === "1") {
      openedQuery.current = true;
      setEditing(null);
      setFormError("");
      setDialogOpen(true);
      navigate("/customers", { replace: true });
      return;
    }
    const editId = params.get("edit");
    if (!editId) return;
    const found = customers.find((customer) => String(customer.customerId) === editId);
    if (!found) return;
    openedQuery.current = true;
    setEditing(found);
    setFormError("");
    setDialogOpen(true);
    navigate("/customers", { replace: true });
  }, [params, customers, loading, navigate]);

  const rows = customerBalances(customers, bills);

  const openCreate = () => {
    setEditing(null);
    setFormError("");
    setDialogOpen(true);
  };

  const save = async (values) => {
    setSaving(true);
    setFormError("");
    try {
      if (editing?.customerId) {
        await updateCustomer({ ...values, customerId: editing.customerId });
        setSuccess({ message: "Customer updated." });
      } else {
        const created = await createCustomer(values);
        setSuccess({
          message: `${created.customer.fullName} was added. Customer ID ${created.customer.customerCode}.`,
          customerId: created.customer.customerId,
        });
      }
      setDialogOpen(false);
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setError("");
    try {
      await deleteCustomer(pendingDelete.customerId);
      setPendingDelete(null);
      setSuccess({ message: "Customer deleted." });
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: "1.6rem", md: "2rem" } }}>
            Customers
          </Typography>
          <Typography color="text.secondary">Search, add, and open a bill.</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
          Add customer
        </Button>
      </Stack>

      <TextField
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search by customer ID, name, phone, NIC, or email"
        fullWidth
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
        }}
      />

      {success && (
        <Alert
          severity="success"
          onClose={() => setSuccess(null)}
          action={
            success.customerId ? (
              <Button color="inherit" size="small" onClick={() => navigate(`/customers/${success.customerId}/bill`)}>
                Add bill
              </Button>
            ) : null
          }
        >
          {success.message}
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}

      <Paper sx={{ p: { xs: 1.5, md: 0 }, overflow: "hidden" }}>
        {loading && customers.length === 0 ? (
          <Box sx={{ display: "grid", placeItems: "center", minHeight: 220 }}>
            <CircularProgress />
          </Box>
        ) : rows.length === 0 ? (
          <Box sx={{ p: 4, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 650 }}>
              {query.trim() ? "No customers match that search." : "No customers yet."}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
              {query.trim() ? "Try a customer ID, name, phone number, or NIC." : "Add a customer to record a visit or a product sale."}
            </Typography>
            {!query.trim() && (
              <Button variant="contained" onClick={openCreate}>
                Add customer
              </Button>
            )}
          </Box>
        ) : (
          <>
            <Box sx={{ display: { xs: "none", md: "block" } }}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Customer ID</TableCell>
                    <TableCell>Name</TableCell>
                    <TableCell>NIC</TableCell>
                    <TableCell>Age</TableCell>
                    <TableCell>Phone</TableCell>
                    <TableCell>Added</TableCell>
                    <TableCell align="right">Balance</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.customer.customerId} hover>
                      <TableCell sx={{ fontWeight: 700 }}>{row.customer.customerCode || "—"}</TableCell>
                      <TableCell>
                        <Button
                          sx={{ p: 0, minHeight: 0, justifyContent: "flex-start", fontWeight: 700 }}
                          onClick={() => navigate(`/customers/${row.customer.customerId}/bill`)}
                        >
                          {row.customer.fullName}
                        </Button>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {row.customer.email || row.customer.gender || ""}
                        </Typography>
                      </TableCell>
                      <TableCell>{row.customer.nic || "—"}</TableCell>
                      <TableCell>{row.customer.age ?? "—"}</TableCell>
                      <TableCell>{row.customer.phoneNumber}</TableCell>
                      <TableCell>{formatDate(row.customer.addedDate)}</TableCell>
                      <TableCell align="right">
                        <Balance value={row.due} />
                      </TableCell>
                      <TableCell align="right">
                        <RowActions
                          onBill={() => navigate(`/customers/${row.customer.customerId}/bill`)}
                          onEdit={() => {
                            setEditing(row.customer);
                            setFormError("");
                            setDialogOpen(true);
                          }}
                          onDelete={() => setPendingDelete(row.customer)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            <Stack spacing={1.25} sx={{ display: { xs: "flex", md: "none" }, p: 0.5 }}>
              {rows.map((row) => (
                <Paper key={row.customer.customerId} variant="outlined" sx={{ p: 1.5, boxShadow: "none" }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                    <Box>
                      <Typography sx={{ fontWeight: 700 }}>{row.customer.fullName}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {row.customer.customerCode || "—"} · {row.customer.phoneNumber}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {row.customer.nic || "No NIC"} · Age {row.customer.age ?? "—"} · {formatDate(row.customer.addedDate)}
                      </Typography>
                    </Box>
                    <Balance value={row.due} />
                  </Stack>
                  <Stack direction="row" justifyContent="flex-end">
                    <RowActions
                      onBill={() => navigate(`/customers/${row.customer.customerId}/bill`)}
                      onEdit={() => {
                        setEditing(row.customer);
                        setFormError("");
                        setDialogOpen(true);
                      }}
                      onDelete={() => setPendingDelete(row.customer)}
                    />
                  </Stack>
                </Paper>
              ))}
            </Stack>
          </>
        )}
      </Paper>

      <CustomerDialog
        open={dialogOpen}
        customer={editing}
        saving={saving}
        error={formError}
        onClose={() => setDialogOpen(false)}
        onSave={save}
      />

      <Dialog open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)}>
        <DialogTitle>Delete customer</DialogTitle>
        <DialogContent>
          <Typography>
            Delete {pendingDelete?.fullName}? Their bill and uploaded documents are removed with the customer.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDelete(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={confirmDelete} disabled={deleting}>
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function Balance({ value }) {
  if (value > 0.009) return <Chip size="small" color="error" label={formatMoney(value)} />;
  if (value < -0.009) return <Chip size="small" color="success" label={`${formatMoney(Math.abs(value))} credit`} />;
  return <Chip size="small" label="Settled" />;
}

function RowActions({ onBill, onEdit, onDelete }) {
  return (
    <>
      <Button size="small" onClick={onBill}>
        Bill
      </Button>
      <IconButton aria-label="Edit customer" onClick={onEdit}>
        <EditOutlinedIcon fontSize="small" />
      </IconButton>
      <IconButton aria-label="Delete customer" onClick={onDelete}>
        <DeleteOutlineIcon fontSize="small" />
      </IconButton>
    </>
  );
}
