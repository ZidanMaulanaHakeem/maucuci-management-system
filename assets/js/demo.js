
/* MAUCUCI PUBLIC DEMO
   Sample data only — no Supabase access or writes.
*/
(() => {
  const $ = (s, root = document) => root.querySelector(s);

  const money = n => new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(n);

  let demoActive = false;

  const data = {
    orders: [
      ["MC-DEMO-081","Nadia Putri","Nike Air Force 1","Deep Clean","Processing","Rp85.000"],
      ["MC-DEMO-080","Rafi Akbar","Adidas Samba","Fast Clean","Ready","Rp55.000"],
      ["MC-DEMO-079","Dinda Maharani","New Balance 530","Deep Clean","Delivered","Rp90.000"],
      ["MC-DEMO-078","Fajar Ramadhan","Converse Chuck 70","Canvas Care","Quality Control","Rp75.000"],
      ["MC-DEMO-077","Alya Safitri","Nike Dunk Low","Unyellowing","Received","Rp110.000"]
    ],
    customers: [
      ["Nadia Putri","08••-••••-1021","4 orders","Active"],
      ["Rafi Akbar","08••-••••-2045","2 orders","Active"],
      ["Dinda Maharani","08••-••••-3310","6 orders","Returning"],
      ["Fajar Ramadhan","08••-••••-4472","1 order","New"],
      ["Alya Safitri","08••-••••-5588","3 orders","Active"]
    ],
    deliveries: [
      ["MC-DEMO-080","Rafi Akbar","Tembalang","Hari ini · 15.00","Scheduled"],
      ["MC-DEMO-076","Kevin Pratama","Banyumanik","Hari ini · 17.00","On the way"],
      ["MC-DEMO-073","Salsa Nabila","Tembalang","Besok · 10.00","Assigned"]
    ],
    treatments: [
      ["Fast Clean","Pembersihan ringan","Rp35.000"],
      ["Deep Clean","Pembersihan menyeluruh","Rp65.000"],
      ["Suede Treatment","Perawatan material suede","Rp75.000"],
      ["Unyellowing","Perawatan midsole menguning","Rp50.000"],
      ["Leather Care","Pembersihan dan conditioning kulit","Rp60.000"]
    ]
  };

  const style = document.createElement("style");
  style.textContent = `
    .demo-ribbon {
      display:flex; justify-content:space-between; align-items:center;
      flex-wrap:wrap; gap:12px; padding:13px 16px; margin:16px 0;
      background:#fff4d8; color:#785514;
      border:1px solid #f0d99d; border-radius:12px; font-size:13px;
    }
    .demo-ribbon button {
      border:0; background:#785514; color:white;
      padding:9px 14px; border-radius:8px;
      font-weight:700; cursor:pointer;
    }
    .demo-panel {
      background:white; border:1px solid #e7ecee;
      border-radius:14px; padding:18px; margin:16px 0;
    }
    .demo-panel h3 { margin:0 0 14px; }
    .demo-kpis {
      display:grid;
      grid-template-columns:repeat(auto-fit,minmax(170px,1fr));
      gap:14px;
    }
    .demo-kpi {
      background:white; border:1px solid #e7ecee;
      border-radius:14px; padding:18px;
    }
    .demo-kpi span { display:block; color:#718087; font-size:12px; margin-bottom:8px; }
    .demo-kpi strong { font-size:22px; color:#173f4a; }
    .demo-note { color:#718087; font-size:12px; margin-top:9px; }
    .demo-table-wrap { overflow:auto; }
    .demo-table { width:100%; border-collapse:collapse; min-width:600px; }
    .demo-table th,.demo-table td {
      padding:12px; text-align:left; border-bottom:1px solid #e8edef;
      font-size:13px;
    }
    .demo-table th { background:#f7f9f9; color:#718087; }
    .demo-tag {
      display:inline-block; padding:5px 9px; border-radius:20px;
      background:#e8f3ef; color:#276a57; font-size:11px;
    }
    .demo-bars {
      display:grid; grid-template-columns:repeat(6,1fr);
      gap:12px; align-items:end; height:170px; padding-top:15px;
    }
    .demo-bar {
      height:100%; display:flex; flex-direction:column;
      justify-content:end; align-items:center; gap:8px;
    }
    .demo-bar i {
      display:block; width:30px; max-width:80%;
      background:#28616b; border-radius:7px 7px 2px 2px;
    }
    .demo-bar small { color:#718087; }
    #demo-login {
      width:100%; margin-top:14px; background:#e8f3ef;
      color:#276a57; border:0;
    }
  `;
  document.head.appendChild(style);

  function table(headers, rows) {
    return `
      <section class="demo-panel">
        <div class="demo-table-wrap">
          <table class="demo-table">
            <thead><tr>${headers.map(x=>`<th>${x}</th>`).join("")}</tr></thead>
            <tbody>
              ${rows.map(row=>`
                <tr>${row.map((x,i)=>`
                  <td>${i===row.length-1
                    ? `<span class="demo-tag">${x}</span>`
                    : x}</td>
                `).join("")}</tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function heading(section,title,description) {
    return `
      <div class="heading">
        <div>
          <div class="eyebrow">${section}</div>
          <h1>${title}</h1>
          <p>${description}</p>
        </div>
      </div>
    `;
  }

  function kpi(label,value) {
    return `
      <article class="demo-kpi">
        <span>${label}</span>
        <strong>${value}</strong>
        <div class="demo-note">Data simulasi</div>
      </article>
    `;
  }

  function showPage(page) {
    const content = $("#content");
    const crumb = $("#crumb");
    if (!content) return;

    const titles = {
      dashboard:"Dashboard",
      orders:"Shoe Orders",
      customers:"Customers",
      pickup:"Pickup & Delivery",
      treatments:"Treatments",
      employees:"Employees & Payroll",
      payments:"Payments",
      expenses:"Operational Cost",
      reports:"Reports",
      settings:"Settings"
    };

    if (crumb) crumb.textContent = titles[page] || "Dashboard";

    document.querySelectorAll(".nav[data-page]").forEach(b => {
      b.classList.toggle("active",b.dataset.page===page);
    });

    let html = "";

    if (page==="dashboard") {
      html = heading("MAUCUCI PUBLIC DEMO","Welcome to Maucuci 👋",
        "Pratinjau workspace operasional dan performa bisnis.") +
        `<div class="demo-kpis">
          ${kpi("Total Orders","128")}
          ${kpi("Revenue Bulan Ini",money(8750000))}
          ${kpi("In Progress","18")}
          ${kpi("Ready / Delivery","9")}
          ${kpi("Total Customers","86")}
          ${kpi("Operating Profit",money(4250000))}
        </div>
        <section class="demo-panel">
          <h3>Monthly Revenue · Sample Data</h3>
          <div class="demo-bars">
            ${[42,58,48,76,65,92].map((v,i)=>`
              <div class="demo-bar">
                <i style="height:${v}%"></i>
                <small>${["Jul","Agu","Sep","Okt","Nov","Des"][i]}</small>
              </div>
            `).join("")}
          </div>
        </section>
        ${table(["Order","Customer","Shoe","Treatment","Status","Total"],data.orders.slice(0,4))}`;
    }

    else if (page==="orders") {
      html = heading("OPERATIONS","Shoe Orders","Contoh daftar pesanan pelanggan.") +
        table(["Order","Customer","Shoe","Treatment","Status","Total"],data.orders);
    }

    else if (page==="customers") {
      html = heading("CUSTOMER RELATIONSHIP","Customers","Contoh database pelanggan. Nomor kontak disamarkan.") +
        table(["Customer","Phone","Order History","Status"],data.customers);
    }

    else if (page==="pickup") {
      html = heading("LOGISTICS","Pickup & Delivery","Contoh antrean pickup dan pengantaran.") +
        table(["Order","Customer","Area","Schedule","Status"],data.deliveries);
    }

    else if (page==="treatments") {
      html = heading("SERVICE CATALOG","Treatments","Contoh layanan perawatan sepatu.") +
        table(["Treatment","Description","Starting Price"],data.treatments);
    }

    else if (page==="employees") {
      html = heading("TEAM MANAGEMENT","Employees & Payroll","Contoh ringkasan tim.") +
        `<div class="demo-kpis">
          ${kpi("Active Employees","5")}
          ${kpi("Wages Recognized",money(1850000))}
          ${kpi("Payroll Status","Paid")}
        </div>` +
        table(["Employee","Role","Completed Orders","Status"],[
          ["Andi Saputra","Shoe Cleaner","32","Active"],
          ["Rizky Maulana","Shoe Cleaner","28","Active"],
          ["Dewi Lestari","Quality Control","41","Active"]
        ]);
    }

    else if (page==="payments") {
      html = heading("FINANCE","Payments","Contoh penerimaan kas pelanggan.") +
        table(["Date","Order","Method","Amount","Status"],[
          ["27 Des 2026","MC-DEMO-079","QRIS",money(90000),"Paid"],
          ["26 Des 2026","MC-DEMO-078","Transfer",money(75000),"Paid"],
          ["26 Des 2026","MC-DEMO-077","Cash",money(110000),"Paid"]
        ]);
    }

    else if (page==="expenses") {
      html = heading("FINANCE","Operational Cost","Contoh biaya operasional.") +
        table(["Date","Category","Description","Amount"],[
          ["27 Des 2026","Supplies","Cleaning materials",money(350000)],
          ["25 Des 2026","Utilities","Electricity & water",money(225000)],
          ["22 Des 2026","Logistics","Pickup fuel",money(175000)]
        ]);
    }

    else if (page==="reports") {
      html = heading("MANAGEMENT REPORTS","Reports & Analytics","Contoh ringkasan laporan keuangan.") +
        `<div class="demo-kpis">
          ${kpi("Revenue",money(8750000))}
          ${kpi("Employee Wages",money(1850000))}
          ${kpi("Operational Cost",money(2650000))}
          ${kpi("Operating Profit",money(4250000))}
        </div>
        <p class="demo-note">Angka ilustrasi, bukan laporan aktual Maucuci.</p>`;
    }

    else {
      html = heading("SYSTEM CONFIGURATION","Settings","Pratinjau pengaturan sistem.") +
        `<section class="demo-panel">
          <h3>Business Profile</h3>
          <p>Business name: Maucuci</p>
          <p>Currency: IDR</p>
          <p>Timezone: Asia/Jakarta</p>
          <p class="demo-note">Pengaturan demo tidak dapat diubah atau disimpan.</p>
        </section>`;
    }

    content.innerHTML = `
      <div class="demo-ribbon">
        <div>
          <strong>MODE DEMO · DATA SIMULASI</strong><br>
          Read-only preview. Tidak terhubung ke database operasional.
        </div>
        <button id="demo-exit" type="button">Keluar Demo</button>
      </div>
      ${html}
    `;

$("#demo-exit")?.addEventListener("click", exitDemo);
  }
function exitDemo() {
  const url = new URL(window.location.href);
  url.searchParams.delete("demo");
  window.history.replaceState({}, "", url);
  window.location.reload();
}

  function startDemo() {
  demoActive = true;

  const demoURL = new URL(window.location.href);
  demoURL.searchParams.set("demo", "1");
  window.history.replaceState({}, "", demoURL);

    const auth = $("#auth-screen");
    if (auth) auth.style.display = "none";

    const shell = $(".shell");
    if (shell) shell.style.display = "flex";

    const profile = $(".profile");
    if (profile) {
      profile.innerHTML = `
        <div class="avatar">DE</div>
        <div class="profile-meta">
          <b>Demo Visitor</b>
          <small>Read-only Preview</small>
        </div>
        <button class="logout-btn" id="demo-logout" type="button">↪</button>
      `;
    }

   $("#demo-logout")?.addEventListener("click", exitDemo);

    const indicator = $(".demo");
    if (indicator) {
      indicator.innerHTML = "<i></i><div><b>Demo Workspace</b><small>Sample data only</small></div>";
    }

    const label = $("header label");
    if (label) {
      label.textContent = "● DEMO · READ ONLY";
      label.style.background = "#fff4d8";
      label.style.color = "#785514";
    }

    document.querySelectorAll(".nav[data-page]").forEach(button => {
      button.hidden = false;
      button.addEventListener("click",() => {
        if (demoActive) showPage(button.dataset.page);
      },true);
    });

    showPage("dashboard");
  }

  function injectButton() {
    const form = $("#login-form");
    if (!form || $("#demo-login")) return;

    const button = document.createElement("button");
    button.type = "button";
    button.id = "demo-login";
    button.className = "btn";
    button.textContent = "◉  Buka Demo Tanpa Login";
    button.addEventListener("click",startDemo);

    form.insertAdjacentElement("afterend",button);
  }

 const observer = new MutationObserver(injectButton);
observer.observe(document.body,{childList:true,subtree:true});
injectButton();

// AUTO START DEMO VIA URL
if (new URLSearchParams(window.location.search).get("demo") === "1") {
  startDemo();
}
})();
