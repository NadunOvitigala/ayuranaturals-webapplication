export function todayISO(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function monthRange(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return { from: todayISO(start), to: todayISO(end) };
}

export function yearRange(date = new Date()) {
  const year = date.getFullYear();
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

export function inRange(value, from, to) {
  if (!from && !to) return true;
  if (!value) return false;
  const day = String(value).slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  if (!year || !month || !day) return String(value);
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatLongDate(value = todayISO()) {
  const [year, month, day] = String(value).slice(0, 10).split("-");
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
