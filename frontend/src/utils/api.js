import { fetchAuthSession } from "aws-amplify/auth";
import { AWS_CONFIG } from "../constants/aws";

async function authHeader() {
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();
  if (!token) {
    throw new Error("Your session expired. Please sign in again.");
  }
  return {
    Authorization: token,
    "Content-Type": "application/json",
  };
}

export async function api(path, { method = "GET", body } = {}) {
  const headers = await authHeader();
  const response = await fetch(`${AWS_CONFIG.apiBase}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("Your session expired. Please sign in again.");
    }
    throw new Error(payload.message || payload.error || "Request failed.");
  }

  return payload;
}

export function listCustomers() {
  return api("/customer");
}

export function getCustomer(customerId) {
  return api(`/customer?customerId=${encodeURIComponent(customerId)}`);
}

export function searchCustomers(query) {
  return api("/customer/search", { method: "POST", body: { query } });
}

export function createCustomer(customer) {
  return api("/customer", { method: "POST", body: customer });
}

export function updateCustomer(customer) {
  return api("/customer", { method: "PATCH", body: customer });
}

export function deleteCustomer(customerId) {
  return api("/customer/delete", { method: "POST", body: { customerId } });
}

export function saveBill(bill) {
  return api("/bill", { method: "POST", body: bill });
}

export function getBill(customerId) {
  return api("/bill/list", { method: "POST", body: { customerId } });
}

export function listAllBills() {
  return api("/bill/list", { method: "POST", body: { all: true } });
}

export function deleteBill(customerId) {
  return api("/bill/delete", { method: "POST", body: { customerId } });
}

export function uploadFile(payload) {
  return api("/file/upload", { method: "POST", body: payload });
}

export function listFiles(customerId) {
  return api("/file/list", { method: "POST", body: { customerId } });
}

export function deleteFile(customerId, fileKey) {
  return api("/file/delete", { method: "POST", body: { customerId, fileKey } });
}
