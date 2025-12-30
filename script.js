const API_URL = "https://hx4cn3yx13.execute-api.ap-south-1.amazonaws.com/prod/patients";

/* ================= LOAD ON START ================= */
window.onload = loadPatients;

/* ================= ADD PATIENT ================= */
function addPatient() {
  const data = {
    nic: document.getElementById("nic").value.trim(),
    name: document.getElementById("name").value.trim(),
    age: document.getElementById("age").value.trim(),
    address: document.getElementById("address").value.trim(),
    gender: document.getElementById("gender").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    diagnosis: document.getElementById("diagnosis").value.trim()
  };

  fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  })
    .then(res => res.json())
    .then(res => {
      if (res.message) {
        alert(res.message);
      } else {
        alert("Patient saved successfully");
        clearForm();
        loadPatients();
      }
    })
    .catch(() => alert("Failed to save patient"));
}

/* ================= LOAD ALL PATIENTS ================= */
function loadPatients() {
  fetch(API_URL)
    .then(res => res.json())
    .then(showPatients)
    .catch(err => console.error("Load error:", err));
}

/* ================= SEARCH ================= */
function searchByNIC() {
  const nic = document.getElementById("searchNic").value.trim();

  if (!nic) {
    loadPatients();
    return;
  }

  fetch(`${API_URL}?nic=${nic}`)
    .then(res => res.json())
    .then(showPatients)
    .catch(err => console.error("Search error:", err));
}

/* ================= RENDER TABLE ================= */
function showPatients(data) {
  const table = document.getElementById("patients");
  table.innerHTML = "";

  if (!Array.isArray(data) || data.length === 0) {
    table.innerHTML = "<tr><td colspan='8'>No patients found</td></tr>";
    return;
  }

  data.forEach(p => {
    table.innerHTML += `
      <tr>
        <td>${p.nic || "-"}</td>
        <td>${p.name || "-"}</td>
        <td>${p.age ?? "-"}</td>
        <td>${p.gender || "-"}</td>
        <td>${p.phone || "-"}</td>
        <td>${p.address || "-"}</td>
        <td>${p.diagnosis || "-"}</td>
        <td>${p.created_at || "-"}</td>
      </tr>
    `;
  });
}

/* ================= EXPORT CSV ================= */
function exportPatients() {
  fetch(API_URL)
    .then(res => res.json())
    .then(data => {
      if (!data || data.length === 0) {
        alert("No patient data to export");
        return;
      }

      const headers = [
        "NIC",
        "Name",
        "Age",
        "Gender",
        "Phone",
        "Address",
        "Diagnosis",
        "Created At"
      ];

      const rows = data.map(p => [
        p.nic || "",
        p.name || "",
        p.age || "",
        p.gender || "",
        p.phone || "",
        p.address || "",
        p.diagnosis || "",
        p.created_at || ""
      ]);

      let csv =
        headers.join(",") + "\n" +
        rows.map(r => r.map(v => `"${v}"`).join(",")).join("\n");

      downloadCSV(csv, "ayura_patients.csv");
    })
    .catch(() => alert("Export failed"));
}

function downloadCSV(content, filename) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();

  URL.revokeObjectURL(url);
}

/* ================= CLEAR FORM ================= */
function clearForm() {
  ["nic", "name", "age", "address", "gender", "phone", "diagnosis"]
    .forEach(id => document.getElementById(id).value = "");
}
