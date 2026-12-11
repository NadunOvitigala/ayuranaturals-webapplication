import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import {
  deleteBill,
  deleteFile,
  getBill,
  getCustomer,
  listFiles,
  saveBill,
  uploadFile,
} from "../utils/api";
import { PAYMENT_TYPES, billTotals, formatMoney, lineTotal, rowsToVisits, uid, visitsToRows } from "../utils/billing";
import { formatDate, todayISO } from "../utils/dates";
import { printInvoice } from "../utils/invoice";

const MAX_FILE = 4 * 1024 * 1024;

function blankCharge() {
  return { itemId: uid(), date: todayISO(), description: "", quantity: 1, unitPrice: "" };
}

function blankPayment() {
  return { paymentId: uid(), paymentDate: todayISO(), amount: "", type: "cash", note: "" };
}

export default function Bill() {
  const { customerId } = useParams();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  const [rows, setRows] = useState([]);
  const [payments, setPayments] = useState([]);
  const [files, setFiles] = useState([]);
  const [invoiceNo, setInvoiceNo] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [missing, setMissing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [customerResult, billResult, fileResult] = await Promise.all([
          getCustomer(customerId),
          getBill(customerId),
          listFiles(customerId),
        ]);
        if (cancelled) return;
        setCustomer(customerResult.customer);
        const bill = billResult.bill;
        setRows(visitsToRows(bill?.visits));
        setPayments(
          (bill?.payments || []).map((payment) => ({
            paymentId: payment.paymentId || uid(),
            paymentDate: String(payment.paymentDate || "").slice(0, 10),
            amount: payment.amount ?? "",
            type: payment.type || "cash",
            note: payment.note || "",
          }))
        );
        setInvoiceNo(bill?.invoiceNo || "");
        setFiles(fileResult.files || []);
      } catch (err) {
        if (!cancelled) {
          if (err.message === "Customer not found") setMissing(true);
          else setError(err.message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  const totals = useMemo(() => {
    const visits = rowsToVisits(rows.filter((row) => String(row.description || "").trim()));
    const draftPayments = payments
      .filter((payment) => Number(payment.amount) > 0)
      .map((payment) => ({ amount: Number(payment.amount) }));
    return billTotals({ visits, payments: draftPayments });
  }, [rows, payments]);

  const updateRow = (itemId, field, value) => {
    setRows((current) => current.map((row) => (row.itemId === itemId ? { ...row, [field]: value } : row)));
  };

  const updatePayment = (paymentId, field, value) => {
    setPayments((current) =>
      current.map((payment) => (payment.paymentId === paymentId ? { ...payment, [field]: value } : payment))
    );
  };

  const save = async () => {
    setError("");
    setNotice("");
    const usedRows = rows.filter((row) => String(row.description || "").trim() || row.unitPrice !== "");
    for (const row of usedRows) {
      if (!String(row.description || "").trim()) {
        setError("Each charge needs a description.");
        return;
      }
      if (!Number(row.quantity) || Number(row.quantity) <= 0) {
        setError("Quantity must be greater than zero.");
        return;
      }
      if (row.unitPrice === "" || Number(row.unitPrice) < 0 || Number.isNaN(Number(row.unitPrice))) {
        setError("Enter a price for every charge.");
        return;
      }
    }
    const usedPayments = payments.filter(
      (payment) => payment.amount !== "" || String(payment.note || "").trim()
    );
    for (const payment of usedPayments) {
      if (!Number(payment.amount) || Number(payment.amount) <= 0) {
        setError("Each payment needs an amount greater than zero.");
        return;
      }
    }

    setSaving(true);
    try {
      const saved = await saveBill({
        customerId,
        invoiceNo,
        visits: rowsToVisits(usedRows),
        payments: usedPayments.map((payment) => ({
          paymentId: payment.paymentId,
          paymentDate: payment.paymentDate || todayISO(),
          amount: Number(payment.amount),
          type: payment.type || "cash",
          note: payment.note || "",
        })),
      });
      setInvoiceNo(saved.bill.invoiceNo || "");
      setRows(visitsToRows(saved.bill.visits));
      setNotice("Bill saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const print = () => {
    try {
      printInvoice({
        customer,
        invoiceNo: invoiceNo || "Draft",
        rows,
        payments,
        totals,
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const onUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE) {
      setError("File is too large. Maximum size is 4 MB.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const content = await readFile(file);
      await uploadFile({
        customerId,
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        content,
      });
      const listed = await listFiles(customerId);
      setFiles(listed.files || []);
      setNotice("Document uploaded.");
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const removeFile = async (fileKey) => {
    setError("");
    try {
      await deleteFile(customerId, fileKey);
      setFiles((current) => current.filter((file) => file.fileKey !== fileKey));
    } catch (err) {
      setError(err.message);
    }
  };

  const removeBill = async () => {
    setSaving(true);
    setError("");
    try {
      await deleteBill(customerId);
      setRows([]);
      setPayments([]);
      setInvoiceNo("");
      setConfirmDelete(false);
      setNotice("Bill deleted. The customer record is still here.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: "grid", placeItems: "center", minHeight: 280 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (missing) {
    return (
      <Stack spacing={2}>
        <Alert severity="warning">That customer could not be found.</Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/customers")}>
          Back to customers
        </Button>
      </Stack>
    );
  }

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1.5}>
        <Box>
          <Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/customers")} sx={{ mb: 1, ml: -1 }}>
            Customers
          </Button>
          <Typography variant="h4" sx={{ fontSize: { xs: "1.6rem", md: "2rem" } }}>
            {customer?.fullName}
          </Typography>
          <Typography color="text.secondary">
            {[customer?.customerCode, customer?.phoneNumber, customer?.nic && `NIC ${customer.nic}`, invoiceNo].filter(Boolean).join(" · ")}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <Button variant="outlined" startIcon={<PrintOutlinedIcon />} onClick={print}>
            Print
          </Button>
          <Button variant="contained" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save bill"}
          </Button>
        </Stack>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success" onClose={() => setNotice("")}>{notice}</Alert>}

      {customer?.notes && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="caption" color="text.secondary">Notes</Typography>
          <Typography>{customer.notes}</Typography>
        </Paper>
      )}

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" } }}>
        <MoneyCard label="Charges" value={formatMoney(totals.charges)} />
        <MoneyCard label="Paid" value={formatMoney(totals.paid)} />
        <MoneyCard label="Balance due" value={formatMoney(totals.due)} emphasize={totals.due > 0.009} />
      </Box>

      <Paper sx={{ p: { xs: 2, md: 2.5 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography variant="h6">Charges</Typography>
          <Button startIcon={<AddIcon />} onClick={() => setRows((current) => [...current, blankCharge()])}>
            Add charge
          </Button>
        </Stack>
        <Stack spacing={1.5}>
          {rows.length === 0 && <Typography color="text.secondary">Add a treatment or product charge.</Typography>}
          {rows.map((row) => (
            <Box
              key={row.itemId}
              sx={{
                display: "grid",
                gap: 1,
                alignItems: "center",
                gridTemplateColumns: { xs: "1fr 1fr", md: "150px 1fr 90px 130px 120px 42px" },
              }}
            >
              <TextField type="date" label="Date" value={row.date} onChange={(event) => updateRow(row.itemId, "date", event.target.value)} InputLabelProps={{ shrink: true }} />
              <TextField
                label="Description"
                value={row.description}
                onChange={(event) => updateRow(row.itemId, "description", event.target.value)}
                placeholder="Abhyanga, hair oil, soap…"
                sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}
              />
              <TextField label="Qty" type="number" value={row.quantity} onChange={(event) => updateRow(row.itemId, "quantity", event.target.value)} inputProps={{ min: 1, step: 1 }} />
              <TextField label="Price" type="number" value={row.unitPrice} onChange={(event) => updateRow(row.itemId, "unitPrice", event.target.value)} inputProps={{ min: 0, step: "0.01" }} />
              <Typography sx={{ fontWeight: 700, textAlign: { xs: "left", md: "right" } }}>{formatMoney(lineTotal(row))}</Typography>
              <IconButton aria-label="Remove charge" onClick={() => setRows((current) => current.filter((item) => item.itemId !== row.itemId))}>
                <DeleteOutlineIcon />
              </IconButton>
            </Box>
          ))}
        </Stack>
      </Paper>

      <Paper sx={{ p: { xs: 2, md: 2.5 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography variant="h6">Payments</Typography>
          <Button startIcon={<AddIcon />} onClick={() => setPayments((current) => [...current, blankPayment()])}>
            Add payment
          </Button>
        </Stack>
        <Stack spacing={1.5}>
          {payments.length === 0 && <Typography color="text.secondary">Record cash, card, bank, or an advance.</Typography>}
          {payments.map((payment) => (
            <Box
              key={payment.paymentId}
              sx={{
                display: "grid",
                gap: 1,
                alignItems: "center",
                gridTemplateColumns: { xs: "1fr 1fr", md: "150px 140px 160px 1fr 42px" },
              }}
            >
              <TextField type="date" label="Date" value={payment.paymentDate} onChange={(event) => updatePayment(payment.paymentId, "paymentDate", event.target.value)} InputLabelProps={{ shrink: true }} />
              <TextField label="Amount" type="number" value={payment.amount} onChange={(event) => updatePayment(payment.paymentId, "amount", event.target.value)} inputProps={{ min: 0, step: "0.01" }} />
              <TextField select label="Method" value={payment.type} onChange={(event) => updatePayment(payment.paymentId, "type", event.target.value)}>
                {PAYMENT_TYPES.map((type) => (
                  <MenuItem key={type.value} value={type.value}>{type.label}</MenuItem>
                ))}
              </TextField>
              <TextField label="Note" value={payment.note} onChange={(event) => updatePayment(payment.paymentId, "note", event.target.value)} sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }} />
              <IconButton aria-label="Remove payment" onClick={() => setPayments((current) => current.filter((item) => item.paymentId !== payment.paymentId))}>
                <DeleteOutlineIcon />
              </IconButton>
            </Box>
          ))}
        </Stack>
      </Paper>

      <Paper sx={{ p: { xs: 2, md: 2.5 } }}>
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1} sx={{ mb: 1.5 }}>
          <Box>
            <Typography variant="h6">Documents</Typography>
            <Typography variant="body2" color="text.secondary">Prescriptions, reports, or bill scans. PDF or image, up to 4 MB.</Typography>
          </Box>
          <Button component="label" variant="outlined" startIcon={<UploadFileOutlinedIcon />} disabled={uploading}>
            {uploading ? "Uploading…" : "Upload"}
            <input hidden type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={onUpload} />
          </Button>
        </Stack>
        <Stack spacing={1}>
          {files.length === 0 && <Typography color="text.secondary">No documents uploaded.</Typography>}
          {files.map((file) => (
            <Stack key={file.fileKey} direction="row" justifyContent="space-between" alignItems="center">
              <Box sx={{ minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 650 }}>{file.fileName}</Typography>
                <Typography variant="caption" color="text.secondary">{formatDate(file.uploadedAt)}</Typography>
              </Box>
              <Stack direction="row">
                <Button size="small" href={file.url} target="_blank" rel="noopener noreferrer">Open</Button>
                <IconButton aria-label="Delete document" onClick={() => removeFile(file.fileKey)}>
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Stack>
            </Stack>
          ))}
        </Stack>
      </Paper>

      <Box>
        <Button color="error" onClick={() => setConfirmDelete(true)}>Delete bill</Button>
      </Box>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>Delete this bill?</DialogTitle>
        <DialogContent>
          <Typography>Charges and payments for {customer?.fullName} will be removed. The customer stays on the list.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={removeBill} disabled={saving}>Delete bill</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function MoneyCard({ label, value, emphasize = false }) {
  return (
    <Paper sx={{ p: 2.25 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="h5" sx={{ mt: 0.5, color: emphasize ? "error.main" : "text.primary" }}>{value}</Typography>
    </Paper>
  );
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}
