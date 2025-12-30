const API_URL = "https://hx4cn3yx13.execute-api.ap-south-1.amazonaws.com/prod/patients";

let editMode = false;
let editingNIC = null;

window.onload = loadPatients;

/* ================= SAVE ================= */
function savePatient() {
  const data = {
    nic: document.getElementById("nic").value.trim(),
    name: document.getElementById("name").value.trim(),
    age: document.getElementById("age").value.trim(),
    gender: document.getElementById("gender").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    address: document.getElementById("address").value.trim(),
    diagnosis: document.getElementById("diagnosis").value.trim(),
    treatment: document.getElementById("treatment").value.trim(),
    drug: document.getElementById("drug").value.trim()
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
    .catch(err => {
      console.error(err);
      alert("Operation failed");
    });
}

/* ================= LOAD ================= */
function loadPatients() {
  fetch(API_URL)
    .then(res => res.json())
    .then(showPatients);
}

/* ================= SEARCH ================= */
function searchByNIC() {
  const v = document.getElementById("searchNic").value.trim();
  if (!v) return loadPatients();

  fetch(`${API_URL}?nic=${v}`)
    .then(res => res.json())
    .then(showPatients);
}

/* ================= RENDER ================= */
function showPatients(data) {
  const patients = document.getElementById("patients");
  patients.innerHTML = "";

  if (!Array.isArray(data) || data.length === 0) {
    patients.innerHTML = "<tr><td colspan='11'>No patients found</td></tr>";
    return;
  }

  data.forEach(p => {
    patients.innerHTML += `
      <tr>
        <td>${p.nic}</td>
        <td>${p.name}</td>
        <td>${p.age}</td>
        <td>${p.gender}</td>
        <td>${p.phone}</td>
        <td>${p.address}</td>
        <td>${p.diagnosis}</td>
        <td>${p.treatment || "-"}</td>
        <td>${p.drug || "-"}</td>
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
  document.getElementById("nic").disabled = true;

  document.getElementById("nic").value = p.nic;
  document.getElementById("name").value = p.name;
  document.getElementById("age").value = p.age;
  document.getElementById("gender").value = p.gender;
  document.getElementById("phone").value = p.phone;
  document.getElementById("address").value = p.address;
  document.getElementById("diagnosis").value = p.diagnosis;
  document.getElementById("treatment").value = p.treatment || "";
  document.getElementById("drug").value = p.drug || "";
}

/* ================= CANCEL ================= */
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
    .then(() => loadPatients());
}

/* ================= EXPORT ================= */
function exportPatients() {
  fetch(API_URL)
    .then(res => res.json())
    .then(data => {
      const headers = [
        "NIC","Name","Age","Gender","Phone","Address",
        "Diagnosis","Treatment","Drug","Created At"
      ];

      const rows = data.map(p => [
        p.nic,p.name,p.age,p.gender,p.phone,p.address,
        p.diagnosis,p.treatment,p.drug,p.created_at
      ]);

      const csv =
        headers.join(",") + "\n" +
        rows.map(r => r.map(v => `"${v || ""}"`).join(",")).join("\n");

      downloadCSV(csv);
    });
}

function downloadCSV(csv) {
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "ayura_patients.csv";
  a.click();
}

/* ================= CLEAR ================= */
function clearForm() {
  ["nic","name","age","gender","phone","address","diagnosis","treatment","drug"]
    .forEach(id => document.getElementById(id).value = "");
}
