const API_URL = "https://hx4cn3yx13.execute-api.ap-south-1.amazonaws.com/prod/patients";

let editMode = false;
let editingNIC = null;

window.onload = loadPatients;

/* ================= SAVE (ADD / UPDATE) ================= */
function savePatient() {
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
    method: editMode ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  })
    .then(res => res.json())
    .then(() => {
      alert(editMode ? "Patient updated" : "Patient added");
      cancelEdit();
      loadPatients();
    })
    .catch(() => alert("Operation failed"));
}

/* ================= LOAD ================= */
function loadPatients() {
  fetch(API_URL)
    .then(res => res.json())
    .then(showPatients);
}

/* ================= SEARCH ================= */
function searchByNIC() {
  const nic = document.getElementById("searchNic").value.trim();
  if (!nic) return loadPatients();

  fetch(`${API_URL}?nic=${nic}`)
    .then(res => res.json())
    .then(showPatients);
}

/* ================= RENDER ================= */
function showPatients(data) {
  const table = document.getElementById("patients");
  table.innerHTML = "";

  if (!Array.isArray(data) || data.length === 0) {
    table.innerHTML = "<tr><td colspan='9'>No patients found</td></tr>";
    return;
  }

  data.forEach(p => {
    table.innerHTML += `
      <tr>
        <td>${p.nic}</td>
        <td>${p.name}</td>
        <td>${p.age}</td>
        <td>${p.gender}</td>
        <td>${p.phone}</td>
        <td>${p.address}</td>
        <td>${p.diagnosis}</td>
        <td>${p.created_at}</td>
        <td>
          <button onclick='editPatient(${JSON.stringify(p)})'>Edit</button>
          <button onclick='deletePatient("${p.nic}")'>Delete</button>
        </td>
      </tr>
    `;
  });
}

/* ================= EDIT ================= */
function editPatient(p) {
  editMode = true;
  editingNIC = p.nic;

  document.getElementById("formTitle").innerText = "Edit Patient";
  document.getElementById("cancelBtn").style.display = "inline";

  document.getElementById("nic").value = p.nic;
  document.getElementById("name").value = p.name;
  document.getElementById("age").value = p.age;
  document.getElementById("address").value = p.address;
  document.getElementById("gender").value = p.gender;
  document.getElementById("phone").value = p.phone;
  document.getElementById("diagnosis").value = p.diagnosis;

  document.getElementById("nic").disabled = true;
}

/* ================= CANCEL EDIT ================= */
function cancelEdit() {
  editMode = false;
  editingNIC = null;

  document.getElementById("formTitle").innerText = "Add Patient";
  document.getElementById("cancelBtn").style.display = "none";
  document.getElementById("nic").disabled = false;

  clearForm();
}

/* ================= DELETE ================= */
function deletePatient(nic) {
  if (!confirm("Delete this patient?")) return;

  fetch(`${API_URL}?nic=${nic}`, { method: "DELETE" })
    .then(res => res.json())
    .then(() => {
      alert("Patient deleted");
      loadPatients();
    });
}

/* ================= EXPORT ================= */
function exportPatients() {
  fetch(API_URL)
    .then(res => res.json())
    .then(data => {
      const headers = ["NIC","Name","Age","Gender","Phone","Address","Diagnosis","Created At"];
      const rows = data.map(p => [
        p.nic,p.name,p.age,p.gender,p.phone,p.address,p.diagnosis,p.created_at
      ]);

      const csv =
        headers.join(",") + "\n" +
        rows.map(r => r.map(v => `"${v}"`).join(",")).join("\n");

      downloadCSV(csv, "ayura_patients.csv");
    });
}

function downloadCSV(content, filename) {
  const blob = new Blob([content], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

/* ================= CLEAR ================= */
function clearForm() {
  ["nic","name","age","address","gender","phone","diagnosis"]
    .forEach(id => document.getElementById(id).value = "");
}
