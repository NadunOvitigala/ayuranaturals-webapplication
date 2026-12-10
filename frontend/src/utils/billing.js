import { inRange, todayISO } from "./dates";

export const PAYMENT_TYPES = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "bank", label: "Bank transfer" },
  { value: "advance", label: "Advance" },
];

export function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function formatMoney(value) {
  const number = Number(value);
  const safe = Number.isFinite(number) ? number : 0;
  const formatted = safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `Rs. ${formatted}`;
}

export function paymentLabel(type) {
  return PAYMENT_TYPES.find((item) => item.value === type)?.label || type || "Cash";
}

export function lineTotal(row) {
  const quantity = Number(row?.quantity);
  const unitPrice = Number(row?.unitPrice);
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  return Math.round(quantity * unitPrice * 100) / 100;
}

export function billTotals(bill) {
  let charges = 0;
  let paid = 0;
  for (const visit of bill?.visits || []) {
    for (const item of visit.items || []) charges += Number(item.total) || 0;
  }
  for (const payment of bill?.payments || []) paid += Number(payment.amount) || 0;
  return { charges, paid, due: Math.round((charges - paid) * 100) / 100 };
}

export function visitsToRows(visits) {
  const rows = [];
  for (const visit of visits || []) {
    for (const item of visit.items || []) {
      rows.push({
        itemId: item.itemId || uid(),
        date: String(visit.visitDate || "").slice(0, 10) || todayISO(),
        description: item.description || "",
        quantity: Number(item.quantity || 1),
        unitPrice: item.unitPrice ?? "",
      });
    }
  }
  return rows;
}

export function rowsToVisits(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const date = row.date || todayISO();
    const quantity = Number(row.quantity);
    const unitPrice = Number(row.unitPrice);
    const item = {
      itemId: row.itemId || uid(),
      description: String(row.description || "").trim(),
      quantity,
      unitPrice,
      total: lineTotal(row),
    };
    if (!grouped.has(date)) grouped.set(date, []);
    grouped.get(date).push(item);
  }
  return Array.from(grouped.entries()).map(([visitDate, items]) => ({ visitDate, items }));
}

export function periodStats(customers, bills, from, to) {
  const customersAdded = (customers || []).filter((customer) =>
    inRange(customer.addedDate || customer.createdAt, from, to)
  ).length;

  let charges = 0;
  let collected = 0;
  for (const bill of bills || []) {
    for (const visit of bill.visits || []) {
      if (!inRange(visit.visitDate, from, to)) continue;
      for (const item of visit.items || []) charges += Number(item.total) || 0;
    }
    for (const payment of bill.payments || []) {
      if (!inRange(payment.paymentDate, from, to)) continue;
      collected += Number(payment.amount) || 0;
    }
  }

  return {
    customersAdded,
    charges: roundMoney(charges),
    collected: roundMoney(collected),
    balance: roundMoney(charges - collected),
  };
}

export function customerBalances(customers, bills) {
  const byId = new Map((bills || []).map((bill) => [String(bill.customerId), bill]));
  return (customers || []).map((customer) => ({
    customer,
    ...billTotals(byId.get(String(customer.customerId))),
  }));
}

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}
