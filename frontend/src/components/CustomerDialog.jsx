import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";

const EMPTY = {
  fullName: "",
  nic: "",
  age: "",
  gender: "",
  phoneNumber: "",
  email: "",
  address: "",
  notes: "",
};

export default function CustomerDialog({ open, customer, saving, error, onClose, onSave }) {
  const [form, setForm] = useState(EMPTY);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!open) return;
    setLocalError("");
    setForm(
      customer
        ? {
            fullName: customer.fullName || "",
            nic: customer.nic || "",
            age: customer.age ?? "",
            gender: customer.gender || "",
            phoneNumber: customer.phoneNumber || "",
            email: customer.email || "",
            address: customer.address || "",
            notes: customer.notes || "",
          }
        : EMPTY
    );
  }, [open, customer]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = (event) => {
    event.preventDefault();
    const fullName = form.fullName.trim();
    const phoneNumber = form.phoneNumber.trim();
    if (fullName.length < 2) {
      setLocalError("Enter the customer's name.");
      return;
    }
    const digits = phoneNumber.replace(/\D/g, "");
    if (digits.length < 9) {
      setLocalError("Enter a phone number with at least 9 digits.");
      return;
    }
    if (form.email.trim() && !form.email.includes("@")) {
      setLocalError("Enter a valid email address, or leave it blank.");
      return;
    }
    setLocalError("");
    onSave({
      fullName,
      nic: form.nic.trim(),
      age: form.age === "" ? "" : Number(form.age),
      gender: form.gender,
      phoneNumber,
      email: form.email.trim(),
      address: form.address.trim(),
      notes: form.notes.trim(),
    });
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <BoxForm onSubmit={submit}>
        <DialogTitle>{customer ? "Edit customer" : "Add customer"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {(localError || error) && <Alert severity="error">{localError || error}</Alert>}
            {customer?.customerCode && (
              <TextField label="Customer ID" value={customer.customerCode} disabled />
            )}
            <TextField label="Full name" value={form.fullName} onChange={set("fullName")} required autoFocus />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="National ID (NIC)" value={form.nic} onChange={set("nic")} fullWidth />
              <TextField
                label="Age"
                type="number"
                value={form.age}
                onChange={set("age")}
                fullWidth
                inputProps={{ min: 0, max: 120 }}
              />
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField select label="Gender" value={form.gender} onChange={set("gender")} fullWidth>
                <MenuItem value="">Not specified</MenuItem>
                <MenuItem value="Female">Female</MenuItem>
                <MenuItem value="Male">Male</MenuItem>
                <MenuItem value="Other">Other</MenuItem>
              </TextField>
              <TextField label="Phone" value={form.phoneNumber} onChange={set("phoneNumber")} required fullWidth />
            </Stack>
            <TextField label="Email" type="email" value={form.email} onChange={set("email")} />
            <TextField label="Address" value={form.address} onChange={set("address")} multiline minRows={2} />
            <TextField
              label="Notes"
              placeholder="Diagnosis, treatment notes, or product preferences"
              value={form.notes}
              onChange={set("notes")}
              multiline
              minRows={2}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={saving} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "Saving…" : "Save customer"}
          </Button>
        </DialogActions>
      </BoxForm>
    </Dialog>
  );
}

function BoxForm({ children, onSubmit }) {
  return (
    <form onSubmit={onSubmit} noValidate>
      {children}
    </form>
  );
}
