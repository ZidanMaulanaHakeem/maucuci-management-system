/* MAUCUCI MANAGEMENT SYSTEM — Authentication foundation */
(() => {
  const cfg = window.MAUCUCI_CONFIG || {};
  const contentEl = document.getElementById("content");
  const shell = document.querySelector(".shell");
  const toastEl = document.getElementById("toast");
  const rupiah = n => new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0
  }).format(Number(n || 0));

  let supabaseClient;
  let currentUser = null;
  let currentProfile = null;

  function toast(message, isError = false) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.style.background = isError ? "#9b3434" : "var(--deep, #173f4a)";
    toastEl.classList.add("show");
    window.setTimeout(() => toastEl.classList.remove("show"), 3000);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function showLogin(message = "") {
    if (shell) shell.style.display = "none";
    let login = document.getElementById("auth-screen");
    if (!login) {
      login = document.createElement("main");
      login.id = "auth-screen";
      document.body.appendChild(login);
    }
    login.style.display = "grid";
    login.innerHTML = `
      <section class="auth-card">
        <div class="auth-brand">
          <img src="assets/images/maucuci-logo.webp" alt="Maucuci">
          <div><strong>MAUCUCI</strong><span>Management System</span></div>
        </div>
        <div class="auth-kicker">SECURE WORKSPACE</div>
        <h1>Welcome back</h1>
        <p class="auth-subtitle">Sign in untuk melanjutkan ke workspace Maucuci.</p>
        ${message ? `<div class="auth-message">${escapeHtml(message)}</div>` : ""}
        <form id="login-form">
          <label for="login-email">Email</label>
          <input id="login-email" name="email" type="email" autocomplete="username"
            placeholder="nama@maucuci.com" required>
          <label for="login-password">Password</label>
          <input id="login-password" name="password" type="password"
            autocomplete="current-password" placeholder="Masukkan password" required>
          <button class="btn auth-submit" id="login-submit" type="submit">Sign in</button>
        </form>
        <small class="auth-footnote">Akses hanya untuk Admin dan Pegawai Maucuci.</small>
      </section>`;
    document.getElementById("login-form").addEventListener("submit", handleLogin);
  }

  async function handleLogin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = document.getElementById("login-submit");
    const email = form.email.value.trim();
    const password = form.password.value;
    button.disabled = true;
    button.textContent = "Signing in…";
    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await loadProfileAndApp(data.user);
    } catch (error) {
      showLogin(error.message || "Login gagal. Periksa email dan password.");
    } finally {
      const submit = document.getElementById("login-submit");
      if (submit) {
        submit.disabled = false;
        submit.textContent = "Sign in";
      }
    }
  }

  async function loadProfileAndApp(user) {
    currentUser = user;
    const { data: profile, error } = await supabaseClient
      .from("profiles")
      .select("user_id, role, display_name")
      .eq("user_id", user.id)
      .single();

    if (error || !profile || !["admin", "employee"].includes(profile.role)) {
      await supabaseClient.auth.signOut();
      currentUser = null;
      currentProfile = null;
      showLogin("Akun ini belum memiliki role Maucuci yang valid. Hubungi Admin.");
      return;
    }

    currentProfile = profile;
    document.getElementById("auth-screen")?.remove();
    if (shell) shell.style.display = "flex";
    configureWorkspace();
    await renderHome();
  }

  function configureWorkspace() {
    const isAdmin = currentProfile.role === "admin";
    const allowedEmployeePages = new Set(["dashboard", "orders", "pickup"]);
    document.querySelectorAll(".nav[data-page]").forEach(button => {
      const page = button.dataset.page;
      button.hidden = !isAdmin && !allowedEmployeePages.has(page);
    });

    const demo = document.querySelector(".demo");
    if (demo) {
      demo.innerHTML = `<i></i><div><b>${isAdmin ? "Admin workspace" : "Employee workspace"}</b>
        <small>Connected to Supabase</small></div>`;
    }

    const profile = document.querySelector(".profile");
    if (profile) {
      profile.innerHTML = `
        <div class="avatar">${isAdmin ? "AD" : "EM"}</div>
        <div class="profile-meta"><b>${escapeHtml(currentProfile.display_name)}</b>
        <small>${isAdmin ? "Administrator" : "Employee"}</small></div>
        <button class="logout-btn" id="logout-btn" type="button" title="Logout">↪</button>`;
      document.getElementById("logout-btn").addEventListener("click", handleLogout);
    }

    const headerLabel = document.querySelector("header label");
    if (headerLabel) {
      headerLabel.textContent = `● ${isAdmin ? "Admin" : "Employee"} · Live`;
      headerLabel.style.background = "#e9f6ef";
      headerLabel.style.color = "#21865b";
    }
    const welcome = document.querySelector(".profile-meta b");
    if (welcome) welcome.title = currentUser.email || "";
  }

  async function handleLogout() {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      toast(error.message, true);
      return;
    }
    currentUser = null;
    currentProfile = null;
    if (shell) shell.style.display = "none";
    showLogin("Anda sudah logout.");
  }

  async function renderHome() {
    if (!currentProfile) return;
    if (currentProfile.role === "admin") {
      await renderAdminDashboard();
    } else {
      await renderEmployeeWork();
    }
  }

  async function renderAdminDashboard() {
    document.querySelectorAll(".nav").forEach(b => b.classList.toggle("active", b.dataset.page === "dashboard"));
    document.getElementById("crumb").textContent = "Dashboard";
    contentEl.innerHTML = `<div class="loading-state">Memuat dashboard dari database…</div>`;
    try {
      const [ordersRes, customersRes, wagesRes, expensesRes] = await Promise.all([
        supabaseClient.from("shoe_orders")
          .select("id, customer_id, order_status, total_amount, order_date, delivery_date")
          .order("delivery_date", { ascending: true }),
        supabaseClient.from("customers").select("id", { count: "exact", head: true }),
        supabaseClient.from("employee_wage_accruals").select("amount, recognized_date"),
        supabaseClient.from("expenses").select("amount, expense_date")
      ]);
      for (const result of [ordersRes, customersRes, wagesRes, expensesRes]) {
        if (result.error) throw result.error;
      }
      const orders = ordersRes.data || [];
      const delivered = orders.filter(o => o.order_status === "delivered");
      const inProgress = orders.filter(o => ["received", "processing", "quality_control"].includes(o.order_status)).length;
      const ready = orders.filter(o => ["ready", "out_for_delivery"].includes(o.order_status)).length;
      const revenue = delivered.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
      const wageTotal = (wagesRes.data || []).reduce((sum, x) => sum + Number(x.amount || 0), 0);
      const expenseTotal = (expensesRes.data || []).reduce((sum, x) => sum + Number(x.amount || 0), 0);
      const profit = revenue - wageTotal - expenseTotal;
      const monthKeys = [];
      const now = new Date();
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        monthKeys.push({ key: `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`, label: d.toLocaleDateString("id-ID", { month: "short" }) });
      }
      const monthOf = value => String(value || "").slice(0, 7);
      const monthly = monthKeys.map(m => {
        const monthOrders = delivered.filter(o => monthOf(o.delivery_date) === m.key);
        const wages = (wagesRes.data || []).filter(x => monthOf(x.recognized_date) === m.key).reduce((s,x) => s + Number(x.amount || 0), 0);
        const expenses = (expensesRes.data || []).filter(x => monthOf(x.expense_date) === m.key).reduce((s,x) => s + Number(x.amount || 0), 0);
        return {
          ...m,
          customers: new Set(monthOrders.map(o => o.customer_id).filter(Boolean)).size,
          revenue: monthOrders.reduce((s,o) => s + Number(o.total_amount || 0), 0),
          wages, expenses,
          profit: monthOrders.reduce((s,o) => s + Number(o.total_amount || 0), 0) - wages - expenses,
          orders: monthOrders.length
        };
      });
      const maxOf = key => Math.max(1, ...monthly.map(x => Number(x[key] || 0)));
      const barChart = (title, key, formatter = v => String(v)) => `
        <section class="panel"><h3>${title}</h3>
          <div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px;align-items:end;height:190px;padding-top:14px">
            ${monthly.map(m => `<div style="display:flex;flex-direction:column;align-items:center;gap:7px;min-width:0">
              <b style="font-size:11px;text-align:center">${escapeHtml(formatter(m[key]))}</b>
              <div title="${escapeHtml(m.label)}" style="height:${Math.max(4, Math.round(Math.max(0, Number(m[key] || 0)) / maxOf(key) * 125))}px;width:min(34px,75%);background:var(--deep,#173f4a);border-radius:6px 6px 2px 2px"></div>
              <small class="muted-note">${escapeHtml(m.label)}</small>
            </div>`).join("")}
          </div></section>`;
	      const treatmentRes = await supabaseClient.from("order_items")
        .select("shoe_orders!inner(order_status,delivery_date),order_item_treatments(treatments(treatment_name))")
        .eq("shoe_orders.order_status", "delivered");
      if (treatmentRes.error) throw treatmentRes.error;

      const treatmentCounts = {};
      (treatmentRes.data || []).forEach(item => {
        const date = item.shoe_orders?.delivery_date;
        const key = monthOf(date);
        if (!monthKeys.some(m => m.key === key)) return;
        (item.order_item_treatments || []).forEach(t => {
          const name = t.treatments?.treatment_name || "Treatment lain";
          treatmentCounts[name] ||= {};
          treatmentCounts[name][key] = (treatmentCounts[name][key] || 0) + 1;
        });
      });

      const treatmentNames = Object.keys(treatmentCounts);
      const treatmentRows = treatmentNames.length ? treatmentNames.map(name => `
        <tr><td>${escapeHtml(name)}</td>${monthKeys.map(m => `<td>${treatmentCounts[name][m.key] || 0}</td>`).join("")}</tr>`).join("") :
        `<tr><td colspan="13" class="muted-note">Belum ada treatment pada order delivered.</td></tr>`;

      contentEl.innerHTML = `
        <div class="heading"><div><div class="eyebrow">MAUCUCI WORKSPACE</div>
          <h1>Welcome, ${escapeHtml(currentProfile.display_name)} 👋</h1>
          <p>Ringkasan operasional dan keuangan berdasarkan data aktual.</p></div>
          <button class="btn" data-page="orders">Lihat Shoe Orders</button></div>
        <div class="stats">
          <article class="card"><label>Total Orders</label><strong>${orders.length}</strong><small>Semua pesanan tercatat</small></article>
          <article class="card"><label>Revenue Recognized</label><strong>${rupiah(revenue)}</strong><small>Order berstatus delivered</small></article>
          <article class="card"><label>In Progress</label><strong>${inProgress}</strong><small>Sedang diproses</small></article>
          <article class="card"><label>Ready / Delivery</label><strong>${ready}</strong><small>Menunggu pengantaran</small></article>
        </div>
        <div class="stats">
          <article class="card"><label>Total Customers</label><strong>${customersRes.count ?? 0}</strong><small>Customer terdaftar</small></article>
          <article class="card"><label>Accrued Employee Wages</label><strong>${rupiah(wageTotal)}</strong><small>Beban gaji order selesai</small></article>
          <article class="card"><label>Operational Cost</label><strong>${rupiah(expenseTotal)}</strong><small>Pengeluaran tercatat</small></article>
          <article class="card"><label>Estimated Operating Profit</label><strong>${rupiah(profit)}</strong><small>Revenue − wages − operational cost</small></article>
        </div>
        <div class="eyebrow" style="margin:24px 0 10px">MONTHLY PERFORMANCE · 12 MONTHS</div>
        ${barChart("Monthly Customers (unique delivered customers)", "customers")}
        ${barChart("Monthly Revenue", "revenue", rupiah)}
        ${barChart("Employee Wages Recognized", "wages", rupiah)}
        ${barChart("Operational Cost", "expenses", rupiah)}
        ${barChart("Monthly Operating Profit", "profit", rupiah)}
        <section class="panel"><h3>Treatment Volume by Month</h3>
          <div class="tablewrap"><table class="table"><thead><tr><th>Treatment</th>${monthKeys.map(m => `<th>${escapeHtml(m.label)}</th>`).join("")}</tr></thead><tbody>${treatmentRows}</tbody></table></div>
        </section>
        <section class="panel"><h3>Catatan perhitungan</h3>
          <p class="muted-note">Revenue diakui saat order berstatus delivered. Beban gaji mengikuti employee_wage_accruals saat Finish Order. Biaya operasional mengikuti tabel expenses berdasarkan expense_date. Pembayaran kas pelanggan dan pembayaran payroll tidak dihitung sebagai revenue/beban kedua kali.</p>
        </section>`;
      bindPageButtons();
    } catch (error) {
      contentEl.innerHTML = `<section class="panel"><h3>Gagal memuat dashboard</h3>
        <p class="error-text">${escapeHtml(error.message)}</p>
        <button class="btn" id="retry-dashboard">Coba lagi</button></section>`;
      document.getElementById("retry-dashboard")?.addEventListener("click", renderAdminDashboard);
    }
  }

  async function renderEmployeeWork() {
    document.querySelectorAll(".nav").forEach(b => b.classList.toggle("active", b.dataset.page === "dashboard"));
    document.getElementById("crumb").textContent = "My Work";
    contentEl.innerHTML = `<div class="loading-state">Memuat pekerjaan yang ditugaskan…</div>`;
    try {
      const { data, error } = await supabaseClient
        .from("order_items")
        .select(`id, shoe_brand, shoe_model, item_status, item_notes, created_at,
          shoe_orders(order_number, order_date, order_status,
            customers(full_name, phone)),
          order_item_treatments(treatments(treatment_name))`)
        .not("assigned_employee_id", "is", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = data || [];
      contentEl.innerHTML = `
        <div class="heading"><div><div class="eyebrow">EMPLOYEE WORKSPACE</div>
          <h1>My Assigned Work</h1><p>Daftar sepatu yang saat ini ditugaskan kepada tim.</p></div></div>
        <div class="stats">
          <article class="card"><label>Total Assigned Shoes</label><strong>${rows.length}</strong><small>Semua tugas aktif yang terlihat</small></article>
          <article class="card"><label>Processing</label><strong>${rows.filter(x => x.item_status === "processing").length}</strong><small>Sedang dikerjakan</small></article>
          <article class="card"><label>Quality Control</label><strong>${rows.filter(x => x.item_status === "quality_control").length}</strong><small>Menunggu pemeriksaan</small></article>
          <article class="card"><label>Ready</label><strong>${rows.filter(x => x.item_status === "ready").length}</strong><small>Siap dikembalikan</small></article>
        </div>
        <section class="panel"><h3>Assigned shoes</h3>
          ${rows.length ? `<div class="tablewrap"><table class="table"><thead><tr>
            <th>Order</th><th>Customer</th><th>Shoe</th><th>Treatment</th><th>Status</th>
          </tr></thead><tbody>${rows.map(item => {
            const order = item.shoe_orders || {};
            const customer = order.customers || {};
            const treatments = (item.order_item_treatments || [])
              .map(x => x.treatments?.treatment_name).filter(Boolean).join(", ");
            return `<tr><td><b>${escapeHtml(order.order_number || "-")}</b></td>
              <td>${escapeHtml(customer.full_name || "-")}</td>
              <td>${escapeHtml([item.shoe_brand, item.shoe_model].filter(Boolean).join(" ") || "-")}</td>
              <td>${escapeHtml(treatments || "-")}</td>
              <td>${escapeHtml(item.item_status || "-")}</td></tr>`;
          }).join("")}</tbody></table></div>` : `<div class="empty"><b>Belum ada pekerjaan</b>Belum ada sepatu yang ditugaskan ke workspace pegawai.</div>`}
        </section>`;
    } catch (error) {
      contentEl.innerHTML = `<section class="panel"><h3>Gagal memuat pekerjaan</h3>
        <p class="error-text">${escapeHtml(error.message)}</p>
        <button class="btn" id="retry-work">Coba lagi</button></section>`;
      document.getElementById("retry-work")?.addEventListener("click", renderEmployeeWork);
    }
  }

  async function renderAdminOrders() {
    document.querySelectorAll(".nav").forEach(b => b.classList.toggle("active", b.dataset.page === "orders"));
    document.getElementById("crumb").textContent = "Shoe Orders";
    contentEl.innerHTML = `<div class="loading-state">Memuat pesanan…</div>`;
    try {
      const { data, error } = await supabaseClient
        .from("shoe_orders")
        .select(`id, order_number, order_date, order_status, total_amount,
          customers(full_name,phone), order_items(id, shoe_brand, shoe_model, item_status, employee_wage)`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = data || [];
      contentEl.innerHTML = `
        <div class="heading"><div><div class="eyebrow">MAUCUCI WORKSPACE</div>
          <h1>Shoe Orders</h1><p>Kelola pesanan dan detail sepatu pelanggan.</p></div>
          <button class="btn" id="new-order-btn" type="button">＋ New Order</button></div>
        <section class="panel"><div class="toolbar"><input id="order-search" placeholder="Cari order, customer, atau sepatu">
          <select id="order-filter"><option value="">Semua status</option>
          ${["received","processing","quality_control","ready","out_for_delivery","delivered","cancelled"].map(s => `<option value="${s}">${s.replaceAll("_"," ")}</option>`).join("")}</select></div>
          <div id="orders-table">${ordersTable(rows)}</div></section>`;
      document.getElementById("new-order-btn").addEventListener("click", showNewOrderForm);
      const update = () => {
        const query = document.getElementById("order-search").value.toLowerCase();
        const status = document.getElementById("order-filter").value;
        const filtered = rows.filter(o => {
          const customer = o.customers?.full_name || "";
          const shoes = (o.order_items || []).map(i => `${i.shoe_brand || ""} ${i.shoe_model || ""}`).join(" ");
          return (!status || o.order_status === status) &&
            [o.order_number, customer, shoes].some(v => String(v || "").toLowerCase().includes(query));
        });
        document.getElementById("orders-table").innerHTML = ordersTable(filtered);
      };
      document.getElementById("order-search").addEventListener("input", update);
      document.getElementById("order-filter").addEventListener("change", update);

      const tableHost = document.getElementById("orders-table");

      tableHost.addEventListener("change", async event => {
        const select = event.target.closest("[data-item-status]");
        if (!select) return;

        const itemId = select.dataset.itemStatus;
        const orderId = select.dataset.orderId;
        const nextStatus = select.value;
        const allowed = ["received", "processing", "quality_control", "ready"];
        if (!allowed.includes(nextStatus)) return;

        select.disabled = true;
        try {
          const { error: itemError } = await supabaseClient
            .from("order_items")
            .update({ item_status: nextStatus })
            .eq("id", itemId);
          if (itemError) throw itemError;

          // Derive the parent order status from all shoes in the order.
          const { data: itemRows, error: listError } = await supabaseClient
            .from("order_items")
            .select("item_status")
            .eq("order_id", orderId);
          if (listError) throw listError;

          const statuses = (itemRows || []).map(x => x.item_status);
          let orderStatus = "received";
          if (statuses.length && statuses.every(s => s === "ready")) {
            orderStatus = "ready";
          } else if (statuses.some(s => s === "quality_control")) {
            orderStatus = "quality_control";
          } else if (statuses.some(s => s === "processing")) {
            orderStatus = "processing";
          } else if (statuses.some(s => s === "issue")) {
            orderStatus = "processing";
          }

          const { error: orderError } = await supabaseClient
            .from("shoe_orders")
            .update({ order_status: orderStatus })
            .eq("id", orderId);
          if (orderError) throw orderError;

          toast("Status sepatu berhasil diperbarui.");
          await renderAdminOrders();
        } catch (error) {
          toast(`Gagal mengubah status: ${error.message}`, true);
          await renderAdminOrders();
        }
      });

      tableHost.addEventListener("click", async event => {
        const deleteButton = event.target.closest("[data-delete-order]");
        if (deleteButton) {
          const orderId = deleteButton.dataset.deleteOrder;
          if (!confirm("Hapus order ini? Penghapusan hanya diizinkan jika belum ada pembayaran, akruan upah, atau referensi jurnal. Data customer tidak ikut dihapus.")) return;
          deleteButton.disabled = true;
          try {
            const { error } = await supabaseClient.rpc("delete_shoe_order", { p_order_id: orderId });
            if (error) throw error;
            toast("Order berhasil dihapus.");
            await renderAdminOrders();
          } catch (error) {
            toast(`Order tidak dapat dihapus: ${error.message}`, true);
            deleteButton.disabled = false;
          }
          return;
        }

      });
    } catch (error) {
      contentEl.innerHTML = `<section class="panel"><h3>Gagal memuat pesanan</h3>
        <p class="error-text">${escapeHtml(error.message)}</p></section>`;
    }
  }
    let orderTreatments = [];
  let activeEmployees = [];

  async function showNewOrderForm() {
    contentEl.innerHTML = `<div class="loading-state">Memuat katalog treatment dan pegawai…</div>`;
    try {
      const [treatmentResult, employeeResult] = await Promise.all([
        supabaseClient.from("treatments")
          .select("id,treatment_name,base_price,min_price,max_price,estimated_days_min,estimated_days_max")
          .eq("is_active", true).order("treatment_name"),
        supabaseClient.from("employees")
          .select("id,full_name").eq("employment_status", "active").order("full_name")
      ]);
      if (treatmentResult.error) throw treatmentResult.error;
      if (employeeResult.error) throw employeeResult.error;
      orderTreatments = treatmentResult.data || [];
      activeEmployees = employeeResult.data || [];
      if (!orderTreatments.length) throw new Error("Katalog treatment kosong. Tambahkan treatment terlebih dahulu.");

      const treatmentOptions = orderTreatments.map(t =>
        `<option value="${t.id}" data-price="${Number(t.base_price)}" data-days="${Number(t.estimated_days_max || t.estimated_days_min || 0)}">${escapeHtml(t.treatment_name)} — ${rupiah(t.base_price)}${t.min_price !== t.max_price ? ` (rentang ${rupiah(t.min_price)}–${rupiah(t.max_price)})` : ""}</option>`
      ).join("");
      const employeeOptions = activeEmployees.map(e =>
        `<option value="${e.id}">${escapeHtml(e.full_name)}</option>`
      ).join("");

      contentEl.innerHTML = `
        <div class="heading"><div><div class="eyebrow">MAUCUCI WORKSPACE</div><h1>New Order</h1><p>Catat pelanggan dan satu atau beberapa pasang sepatu.</p></div></div>
        <form id="new-order-form" class="order-form">
          <section class="panel"><h3>1. Customer Information</h3><div class="form-grid">
            <label>Nama pelanggan *<input name="customer_name" required maxlength="120" placeholder="Nama lengkap"></label>
            <label>Nomor WhatsApp *<input name="phone" required maxlength="30" placeholder="08xxxxxxxxxx"></label>
            <label>Alamat pickup<textarea name="pickup_address" rows="2" placeholder="Alamat penjemputan"></textarea></label>
            <label>Alamat delivery<textarea name="delivery_address" rows="2" placeholder="Alamat pengantaran (kosongkan jika sama)"></textarea></label>
          </div></section>
          <section class="panel"><div class="form-section-head"><h3>2. Shoe Details</h3><button class="btn light" type="button" id="add-shoe-btn">＋ Tambah Sepatu</button></div>
            <div id="shoe-items"></div>
          </section>
          <section class="panel"><h3>3. Order & Assignment</h3><div class="form-grid">
            <label>Tanggal diterima *<input name="order_date" type="date" required value="${new Date().toISOString().slice(0,10)}"></label>
            <label>Penanggung jawab<select name="employee_id"><option value="">Belum ditugaskan</option>${employeeOptions}</select></label>
            <label>Biaya pickup/delivery (Rp)<input name="delivery_fee" type="number" min="0" step="1000" value="0"></label>
            <label>Diskon (Rp)<input name="discount" type="number" min="0" step="1000" value="0"></label>
            <div class="tote-bag-field">
              <label class="check-label"><input name="tote_bag_received" type="checkbox" id="tote-bag-checkbox"> Tote bag diterima dari pelanggan</label>
              <label id="tote-bag-notes-wrap" class="full-field" hidden>Keterangan tote bag *
                <input name="tote_bag_notes" id="tote-bag-notes" maxlength="250" placeholder="Contoh: tote bag hitam, ukuran besar">
              </label>
            </div>
            <label>Catatan order<textarea name="notes" rows="2" placeholder="Catatan tambahan"></textarea></label>
          </div><div class="order-total"><span>Estimasi total</span><strong id="order-total-value">Rp0</strong></div></section>
          <div class="form-actions"><button class="btn light" type="button" id="cancel-order-btn">Batal</button><button class="btn" type="submit" id="save-order-btn">Simpan Order</button></div>
        </form>`;

      const itemsHost = document.getElementById("shoe-items");
      const updateTotal = () => {
        const subtotal = [...itemsHost.querySelectorAll('select[name="treatment_id"]')]
          .reduce((sum, select) => sum + Number(orderTreatments.find(t => t.id === select.value)?.base_price || 0), 0);
        const fee = Math.max(0, Number(document.querySelector('[name="delivery_fee"]')?.value || 0));
        const discount = Math.max(0, Number(document.querySelector('[name="discount"]')?.value || 0));
        document.getElementById("order-total-value").textContent = rupiah(Math.max(0, subtotal + fee - discount));
      };

      const renumberShoes = () => [...itemsHost.children].forEach((card, i) => {
        card.querySelector(".form-section-head b").textContent = `Sepatu ${i + 1}`;
        card.querySelector(".remove-shoe").disabled = i === 0;
      });

      const addShoe = () => {
        const index = itemsHost.children.length;
        const card = document.createElement("div");
        card.className = "shoe-form-card";
        card.innerHTML = `<div class="form-section-head"><b>Sepatu ${index + 1}</b><button class="remove-shoe" type="button" ${index === 0 ? "disabled" : ""}>Hapus</button></div>
          <div class="form-grid">
            <label>Brand<input name="shoe_brand" maxlength="80" placeholder="Nike, Adidas, Converse"></label>
            <label>Model sepatu *<input name="shoe_model" required maxlength="120" placeholder="Air Force 1"></label>
            <label>Material<input name="shoe_material" maxlength="80" placeholder="Leather, suede, canvas"></label>
            <label>Warna<input name="shoe_color" maxlength="60" placeholder="White/Black"></label>
            <label>Treatment *<select name="treatment_id" required>${treatmentOptions}</select></label>
            <label>Upah pegawai (Rp)<input name="employee_wage" type="number" min="0" step="1000" value="0"></label>
            <label class="full-field">Kondisi saat diterima<textarea name="condition" rows="2" placeholder="Contoh: noda, sole menguning, lem terbuka"></textarea></label>
            <label class="full-field">Catatan sepatu<textarea name="item_notes" rows="2" placeholder="Instruksi khusus"></textarea></label>
          </div>`;
        itemsHost.appendChild(card);
        card.querySelector(".remove-shoe").addEventListener("click", () => {
          card.remove();
          renumberShoes();
          updateTotal();
        });
        card.querySelectorAll("input,select").forEach(el => el.addEventListener("input", updateTotal));
        updateTotal();
      };

      addShoe();
      document.getElementById("add-shoe-btn").addEventListener("click", addShoe);
      document.querySelector('[name="delivery_fee"]').addEventListener("input", updateTotal);
      document.querySelector('[name="discount"]').addEventListener("input", updateTotal);
      document.getElementById("cancel-order-btn").addEventListener("click", renderAdminOrders);

      const toteCheckbox = document.getElementById("tote-bag-checkbox");
      const toteNotesWrap = document.getElementById("tote-bag-notes-wrap");
      const toteNotesInput = document.getElementById("tote-bag-notes");
      toteCheckbox.addEventListener("change", () => {
        toteNotesWrap.hidden = !toteCheckbox.checked;
        toteNotesInput.required = toteCheckbox.checked;
        if (!toteCheckbox.checked) toteNotesInput.value = "";
      });

      document.getElementById("new-order-form").addEventListener("submit", saveNewOrder);
    } catch (error) {
      contentEl.innerHTML = `<section class="panel"><h3>Form order belum bisa dibuka</h3><p class="error-text">${escapeHtml(error.message)}</p><button class="btn" id="back-orders">Kembali</button></section>`;
      document.getElementById("back-orders")?.addEventListener("click", renderAdminOrders);
    }
  }

  async function saveNewOrder(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const saveButton = document.getElementById("save-order-btn");
    const shoeCards = [...document.querySelectorAll(".shoe-form-card")];
    if (!shoeCards.length) return toast("Tambahkan minimal satu sepatu.", true);

    const shoes = shoeCards.map(card => {
      const value = name => card.querySelector(`[name="${name}"]`)?.value?.trim() || "";
      const treatment = orderTreatments.find(t => t.id === value("treatment_id"));
      return {
        brand: value("shoe_brand"), model: value("shoe_model"),
        material: value("shoe_material"), color: value("shoe_color"),
        condition: value("condition"), notes: value("item_notes"),
        wage: Math.max(0, Number(value("employee_wage") || 0)), treatment
      };
    });

    if (shoes.some(s => !s.model || !s.treatment)) return toast("Lengkapi model sepatu dan treatment.", true);

    const toteBagReceived = form.tote_bag_received.checked;
    const toteBagNotes = form.tote_bag_notes.value.trim();
    if (toteBagReceived && !toteBagNotes) {
      form.tote_bag_notes.focus();
      return toast("Isi keterangan tote bag jika checkbox dicentang.", true);
    }

    saveButton.disabled = true;
    saveButton.textContent = "Menyimpan…";
    let createdOrderId = null;

    try {
      const phone = form.phone.value.trim();
      const customerQuery = await supabaseClient.from("customers")
        .select("id").eq("phone", phone).limit(1).maybeSingle();
      if (customerQuery.error) throw customerQuery.error;

      let customerId = customerQuery.data?.id;
      const customerData = {
        full_name: form.customer_name.value.trim(),
        phone, whatsapp: phone,
        pickup_address: form.pickup_address.value.trim() || null,
        delivery_address: form.delivery_address.value.trim() || form.pickup_address.value.trim() || null
      };

      if (customerId) {
        const updateCustomer = await supabaseClient.from("customers").update(customerData).eq("id", customerId);
        if (updateCustomer.error) throw updateCustomer.error;
      } else {
        const insertCustomer = await supabaseClient.from("customers").insert(customerData).select("id").single();
        if (insertCustomer.error) throw insertCustomer.error;
        customerId = insertCustomer.data.id;
      }

      const subtotal = shoes.reduce((sum, shoe) => sum + Number(shoe.treatment.base_price), 0);
      const deliveryFee = Math.max(0, Number(form.delivery_fee.value || 0));
      const discount = Math.max(0, Number(form.discount.value || 0));
      if (discount > subtotal + deliveryFee) throw new Error("Diskon tidak boleh melebihi subtotal dan biaya delivery.");

      const datePart = form.order_date.value.replaceAll("-", "").slice(2);
      const orderNumber = `MC-${datePart}-${Math.random().toString(36).slice(2,6).toUpperCase()}`;
      const maxDays = Math.max(...shoes.map(s => Number(s.treatment.estimated_days_max || s.treatment.estimated_days_min || 0)));
      const estimatedDate = new Date(`${form.order_date.value}T12:00:00`);
      if (maxDays) estimatedDate.setDate(estimatedDate.getDate() + maxDays);

      const orderInsert = await supabaseClient.from("shoe_orders").insert({
        order_number: orderNumber, customer_id: customerId,
        order_date: form.order_date.value,
        estimated_completion_date: maxDays ? estimatedDate.toISOString().slice(0,10) : null,
        order_status: "received", pickup_required: true, delivery_required: true,
        tote_bag_received: toteBagReceived,
        tote_bag_notes: toteBagReceived ? toteBagNotes : null,
        notes: form.notes.value.trim() || null,
        subtotal, discount, pickup_delivery_fee: deliveryFee,
        total_amount: subtotal + deliveryFee - discount,
        payment_status: "unpaid"
      }).select("id").single();

      if (orderInsert.error) throw orderInsert.error;
      createdOrderId = orderInsert.data.id;

      const employeeId = form.employee_id.value || null;
      for (const shoe of shoes) {
        const itemInsert = await supabaseClient.from("order_items").insert({
          order_id: createdOrderId,
          shoe_brand: shoe.brand || null, shoe_model: shoe.model,
          shoe_material: shoe.material || null, shoe_color: shoe.color || null,
          condition_on_receipt: shoe.condition || null,
          item_status: "received",
          assigned_employee_id: employeeId,
          employee_wage: shoe.wage,
          item_notes: shoe.notes || null
        }).select("id").single();

        if (itemInsert.error) throw itemInsert.error;

        const treatmentInsert = await supabaseClient.from("order_item_treatments").insert({
          order_item_id: itemInsert.data.id,
          treatment_id: shoe.treatment.id,
          agreed_price: Number(shoe.treatment.base_price)
        });
        if (treatmentInsert.error) throw treatmentInsert.error;
      }

      toast(`Order ${orderNumber} berhasil disimpan.`);
      await renderAdminOrders();
    } catch (error) {
      if (createdOrderId) {
        await supabaseClient.from("shoe_orders").delete().eq("id", createdOrderId);
      }
      toast(`Gagal menyimpan order: ${error.message}`, true);
      saveButton.disabled = false;
      saveButton.textContent = "Simpan Order";
    }
  }

  function ordersTable(rows) {
    if (!rows.length) return `<div class="empty"><b>Belum ada pesanan</b>Data order belum tersedia.</div>`;
    const itemStatusOptions = ["received", "processing", "quality_control", "ready"];
    return `<div class="tablewrap"><table class="table"><thead><tr>
      <th>Order ID</th><th>Customer</th><th>Shoe & Progress</th><th>Date</th><th>Order Status</th><th>Total</th><th>Action</th>
      </tr></thead><tbody>${rows.map(o => {
        const items = o.order_items || [];
        const allReady = items.length > 0 && items.every(i => i.item_status === "ready");
        const itemMarkup = items.map((item, index) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--line,#e8eeee)">
            <div style="font-weight:600;margin-bottom:6px">${escapeHtml([item.shoe_brand, item.shoe_model].filter(Boolean).join(" ") || `Sepatu ${index + 1}`)}</div>
            <select data-item-status="${escapeHtml(item.id)}" data-order-id="${escapeHtml(o.id)}"
              aria-label="Status sepatu ${index + 1}" ${(["delivered","issue"].includes(item.item_status) || allReady) ? "disabled" : ""}>
              ${itemStatusOptions.map(s => `<option value="${s}" ${item.item_status === s ? "selected" : ""}>${s.replaceAll("_"," ")}</option>`).join("")}
              ${!itemStatusOptions.includes(item.item_status) ? `<option value="${escapeHtml(item.item_status)}" selected>${escapeHtml(item.item_status)}</option>` : ""}
            </select>
          </div>`).join("");
        let action = "—";
        if (allReady) {
          action = `<span class="badge">Masuk antrean delivery otomatis</span>`;
        }
        action += ` <button class="btn light" type="button" data-delete-order="${escapeHtml(o.id)}">Hapus</button>`;
        if (o.order_status === "delivered") action = `<span class="muted-note">Selesai</span> <button class="btn light" type="button" data-delete-order="${escapeHtml(o.id)}">Hapus</button>`;
        return `<tr>
          <td><b>${escapeHtml(o.order_number)}</b></td>
          <td>${escapeHtml(o.customers?.full_name || "-")}</td>
          <td style="min-width:210px">${itemMarkup || "-"}</td>
          <td>${escapeHtml(o.order_date || "-")}</td>
          <td><span class="badge">${escapeHtml((o.order_status || "-").replaceAll("_", " "))}</span></td>
          <td><b>${rupiah(o.total_amount)}</b></td>
          <td>${action}</td>
        </tr>`;
      }).join("")}</tbody></table></div>`;
  }

  async function renderExpenses() {
    document.querySelectorAll(".nav").forEach(b => b.classList.toggle("active", b.dataset.page === "expenses"));
    document.getElementById("crumb").textContent = "Operational Cost";
    contentEl.innerHTML = `<div class="loading-state">Memuat biaya operasional…</div>`;
    try {
      const { data, error } = await supabaseClient.from("expenses")
        .select("id, expense_date, category, description, amount, payment_method")
        .order("expense_date", { ascending: false });
      if (error) throw error;
      const rows = data || [];
      const total = rows.reduce((s, x) => s + Number(x.amount || 0), 0);

      contentEl.innerHTML = `
        <div class="heading"><div><div class="eyebrow">FINANCE</div><h1>Operational Cost</h1>
          <p>Catat restock bahan, perlengkapan cleaning, dan biaya operasional Maucuci.</p></div></div>
        <div class="stats"><article class="card"><label>Total Recorded Expenses</label><strong>${rupiah(total)}</strong><small>${rows.length} transaksi tercatat</small></article></div>
        <section class="panel"><h3>Tambah biaya operasional</h3>
          <form id="expense-form" class="form-grid">
            <label>Tanggal *<input name="expense_date" type="date" required value="${new Date().toISOString().slice(0,10)}"></label>
            <label>Kategori *<select name="category" required>
              <option value="Cleaning Supplies">Cleaning Supplies</option><option value="Restock">Restock</option>
              <option value="Equipment">Equipment</option><option value="Transport">Transport</option>
              <option value="Utilities">Utilities</option><option value="Marketing">Marketing</option>
              <option value="Other">Other</option></select></label>
            <label>Nominal (Rp) *<input name="amount" type="number" min="1" step="1" required placeholder="Contoh: 150000"></label>
            <label>Metode pembayaran<select name="payment_method"><option value="cash">Cash</option><option value="transfer">Transfer</option><option value="qris">QRIS</option><option value="other">Lainnya</option></select></label>
            <label class="full-field">Deskripsi *<input name="description" required maxlength="250" placeholder="Contoh: Restock sabun dan microfiber"></label>
            <div class="full-field"><button class="btn" id="save-expense-btn" type="submit">Simpan Biaya</button></div>
          </form>
        </section>
        <section class="panel"><h3>Riwayat biaya</h3>
          ${rows.length ? `<div class="tablewrap"><table class="table"><thead><tr><th>Tanggal</th><th>Kategori</th><th>Deskripsi</th><th>Metode</th><th>Nominal</th><th></th></tr></thead><tbody>
          ${rows.map(x => `<tr><td>${escapeHtml(x.expense_date)}</td><td>${escapeHtml(x.category)}</td><td>${escapeHtml(x.description)}</td><td>${escapeHtml(x.payment_method || "-")}</td><td><b>${rupiah(x.amount)}</b></td><td><button class="btn light" type="button" data-delete-expense="${escapeHtml(x.id)}">Hapus</button></td></tr>`).join("")}
          </tbody></table></div>` : `<div class="empty"><b>Belum ada biaya</b>Tambahkan transaksi operasional pertama.</div>`}
        </section>`;

      document.getElementById("expense-form").addEventListener("submit", async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const button = document.getElementById("save-expense-btn");
        button.disabled = true;
        button.textContent = "Menyimpan…";
        try {
          const payload = {
            expense_date: form.expense_date.value,
            category: form.category.value,
            description: form.description.value.trim(),
            amount: Number(form.amount.value),
            payment_method: form.payment_method.value
          };
          const result = await supabaseClient.from("expenses").insert(payload);
          if (result.error) throw result.error;
          toast("Biaya operasional berhasil disimpan.");
          await renderExpenses();
        } catch (err) {
          toast(`Gagal menyimpan biaya: ${err.message}`, true);
          button.disabled = false;
          button.textContent = "Simpan Biaya";
        }
      });

      contentEl.querySelectorAll("[data-delete-expense]").forEach(button => button.addEventListener("click", async () => {
        if (!confirm("Hapus transaksi biaya ini?")) return;
        button.disabled = true;
        const result = await supabaseClient.from("expenses").delete().eq("id", button.dataset.deleteExpense);
        if (result.error) {
          toast(`Gagal menghapus: ${result.error.message}`, true);
          button.disabled = false;
          return;
        }
        toast("Transaksi biaya dihapus.");
        await renderExpenses();
      }));
    } catch (error) {
      contentEl.innerHTML = `<section class="panel"><h3>Gagal memuat biaya operasional</h3><p class="error-text">${escapeHtml(error.message)}</p></section>`;
    }
  }
    function bindPageButtons() {
    document.querySelectorAll("[data-page]").forEach(button => {
      if (button.dataset.bound === "true") return;
      button.dataset.bound = "true";
      button.addEventListener("click", () => navigate(button.dataset.page));
    });
  }


  const pageHead = (eyebrow, title, subtitle, action = "") => `
    <div class="heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
  const field = (label, name, type="text", extra="") => `<label>${label}<input name="${name}" type="${type}" ${extra}></label>`;
  const safeError = e => `<section class="panel"><h3>Gagal memuat halaman</h3><p class="error-text">${escapeHtml(e.message || e)}</p><button class="btn" onclick="location.reload()">Muat ulang</button></section>`;
  const adminOnly = () => { if (currentProfile?.role !== "admin") throw new Error("Akses khusus Admin."); };

  async function renderCustomers() {
    adminOnly(); setActive("customers");
    contentEl.innerHTML = `<div class="loading-state">Memuat database customer dan riwayat order…</div>`;
    try {
      const [cr, or] = await Promise.all([
        supabaseClient.from("customers").select("*").order("created_at", {ascending:false}),
        supabaseClient.from("shoe_orders").select("id,order_number,customer_id,order_date,delivery_date,order_status,total_amount,order_items(id,shoe_brand,shoe_model,order_item_treatments(treatments(treatment_name)))").order("order_date", {ascending:false})
      ]);
      if (cr.error) throw cr.error;
      if (or.error) throw or.error;
      const rows = cr.data || [], orders = or.data || [];
      const byCustomer = new Map();
      orders.forEach(o => { if (!byCustomer.has(o.customer_id)) byCustomer.set(o.customer_id, []); byCustomer.get(o.customer_id).push(o); });
      contentEl.innerHTML = pageHead("CUSTOMER RELATIONSHIP", "Customers", "Database otomatis dari Shoe Orders. Profil, total pesanan, layanan yang pernah dipesan, dan histori pelanggan.") +
        `<div class="stats"><article class="card"><label>Total Customer</label><strong>${rows.length}</strong></article><article class="card"><label>Total Order</label><strong>${orders.length}</strong></article><article class="card"><label>Customer Berulang</label><strong>${rows.filter(c=>(byCustomer.get(c.id)||[]).length>1).length}</strong></article></div>
        <section class="panel"><div class="toolbar"><input id="customer-search" placeholder="Cari nama, nomor, alamat…"></div><div id="customer-table" class="tablewrap"></div></section>
        <section class="panel" id="customer-history" hidden></section>`;
      const history = customer => {
        const list = byCustomer.get(customer.id) || [];
        const treatmentNames = [...new Set(list.flatMap(o => (o.order_items||[]).flatMap(i => (i.order_item_treatments||[]).map(t => t.treatments?.treatment_name).filter(Boolean))))];
        const panel = document.getElementById("customer-history"); panel.hidden = false;
        panel.innerHTML = `<h3>Riwayat ${escapeHtml(customer.full_name)}</h3><p class="muted-note">${escapeHtml(customer.phone||customer.whatsapp||"-")} · ${list.length} order · Treatment: ${escapeHtml(treatmentNames.join(", ") || "Belum ada")}</p>
          <div class="tablewrap"><table class="table"><thead><tr><th>Order</th><th>Tanggal</th><th>Sepatu</th><th>Treatment</th><th>Status</th><th>Total</th></tr></thead><tbody>${list.map(o=>`<tr><td>${escapeHtml(o.order_number)}</td><td>${escapeHtml(o.order_date||"-")}</td><td>${(o.order_items||[]).map(i=>escapeHtml([i.shoe_brand,i.shoe_model].filter(Boolean).join(" "))).join("<br>")}</td><td>${(o.order_items||[]).flatMap(i=>(i.order_item_treatments||[]).map(t=>escapeHtml(t.treatments?.treatment_name||""))).filter(Boolean).join(", ")||"-"}</td><td>${escapeHtml(o.order_status)}</td><td>${rupiah(o.total_amount)}</td></tr>`).join("")||`<tr><td colspan="6">Belum ada order.</td></tr>`}</tbody></table></div>`;
      };
      const draw = q => {
        const filtered = rows.filter(c => [c.full_name,c.phone,c.whatsapp,c.pickup_address,c.delivery_address].join(" ").toLowerCase().includes(q));
        document.getElementById("customer-table").innerHTML = `<table class="table"><thead><tr><th>Nama & Kontak</th><th>Alamat Delivery</th><th>Total Order</th><th>Terakhir Order</th><th>Histori</th></tr></thead><tbody>${filtered.map(c=>{const list=byCustomer.get(c.id)||[];return `<tr><td><b>${escapeHtml(c.full_name)}</b><br><small>${escapeHtml(c.whatsapp||c.phone||"-")}</small></td><td>${escapeHtml(c.delivery_address||c.pickup_address||"-")}</td><td>${list.length}</td><td>${escapeHtml(list[0]?.order_date||"-")}</td><td><button class="btn light" data-customer-history="${c.id}">Lihat Histori</button></td></tr>`;}).join("")||`<tr><td colspan="5">Tidak ada customer.</td></tr>`}</tbody></table>`;
        document.querySelectorAll("[data-customer-history]").forEach(b=>b.onclick=()=>history(rows.find(c=>c.id===b.dataset.customerHistory)));
      };
      document.getElementById("customer-search").oninput=e=>draw(e.target.value.toLowerCase());
      draw("");
    } catch(e) { contentEl.innerHTML=safeError(e); }
  }

  async function renderTreatments() {
    adminOnly();setActive("treatments");
    try{
      const {data,error}=await supabaseClient.from("treatments").select("*").order("treatment_name");if(error)throw error;
      const rows=data||[];
      contentEl.innerHTML=pageHead("SERVICE CATALOG","Treatments","Kelola jenis layanan, rentang harga, estimasi pengerjaan, dan status aktif.",`<button class="btn" id="add-treatment">＋ Tambah Treatment</button>`)
      +`<section class="panel"><div class="tablewrap"><table class="table"><thead><tr><th>Nama</th><th>Harga dasar</th><th>Rentang</th><th>Estimasi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${rows.map(x=>`<tr><td><b>${escapeHtml(x.treatment_name)}</b><br><small>${escapeHtml(x.description||"")}</small></td><td>${rupiah(x.base_price)}</td><td>${rupiah(x.min_price??x.base_price)} – ${rupiah(x.max_price??x.base_price)}</td><td>${x.estimated_days_min??"-"}–${x.estimated_days_max??"-"} hari</td><td>${x.is_active?"Aktif":"Nonaktif"}</td><td><button class="btn light" data-edit="${x.id}">Edit</button> <button class="btn light" data-toggle="${x.id}">${x.is_active?"Nonaktifkan":"Aktifkan"}</button></td></tr>`).join("")}</tbody></table></div></section><section class="panel" id="treatment-form" hidden></section>`;
      const form=(x)=>{const p=document.getElementById("treatment-form");p.hidden=false;p.innerHTML=`<h3>${x?"Edit":"Tambah"} Treatment</h3><form class="form-grid" id="tf">
        ${field("Nama treatment *","treatment_name","text",'required maxlength="100"')}
        ${field("Harga dasar *","base_price","number",'required min="0"')}
        ${field("Harga minimum","min_price","number",'min="0"')}
        ${field("Harga maksimum","max_price","number",'min="0"')}
        ${field("Estimasi hari minimum","estimated_days_min","number",'min="0"')}
        ${field("Estimasi hari maksimum","estimated_days_max","number",'min="0"')}
        <label class="full-field">Deskripsi<textarea name="description"></textarea></label>
        <div class="full-field"><button class="btn">Simpan</button> <button class="btn light" type="button" id="tf-cancel">Batal</button></div></form>`;
        const f=document.getElementById("tf");["treatment_name","base_price","min_price","max_price","estimated_days_min","estimated_days_max","description"].forEach(k=>f.elements[k].value=x?.[k]??"");
        f.onsubmit=async e=>{e.preventDefault();const v=k=>f.elements[k].value;const payload={treatment_name:v("treatment_name").trim(),base_price:Number(v("base_price")),min_price:v("min_price")===""?null:Number(v("min_price")),max_price:v("max_price")===""?null:Number(v("max_price")),estimated_days_min:v("estimated_days_min")===""?null:Number(v("estimated_days_min")),estimated_days_max:v("estimated_days_max")===""?null:Number(v("estimated_days_max")),description:v("description").trim()||null};const r=x?await supabaseClient.from("treatments").update(payload).eq("id",x.id):await supabaseClient.from("treatments").insert(payload);if(r.error)toast(r.error.message,true);else{toast("Treatment tersimpan.");renderTreatments();}};
        document.getElementById("tf-cancel").onclick=()=>p.hidden=true;};
      document.getElementById("add-treatment").onclick=()=>form(null);
      document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>form(rows.find(x=>x.id===b.dataset.edit)));
      document.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=async()=>{const x=rows.find(z=>z.id===b.dataset.toggle);const r=await supabaseClient.from("treatments").update({is_active:!x.is_active}).eq("id",x.id);if(r.error)toast(r.error.message,true);else renderTreatments();});
    }catch(e){contentEl.innerHTML=safeError(e);}
  }

  async function renderEmployees() {
    adminOnly();setActive("employees");
    try{
      const [er,pr,ar]=await Promise.all([
        supabaseClient.from("employees").select("*").order("full_name"),
        supabaseClient.from("payroll_records").select("*,employees(full_name)").order("period_start",{ascending:false}),
        supabaseClient.from("employee_wage_accruals").select("id,employee_id,amount,recognized_date")
      ]);
      for(const r of [er,pr,ar])if(r.error)throw r.error;
      const employees=er.data||[], payroll=pr.data||[], accruals=ar.data||[];
      contentEl.innerHTML=pageHead("PEOPLE & PAYROLL","Employees & Payroll","Kelola data pegawai, upah yang diakru, dan pembayaran payroll.",`<button class="btn" id="add-employee">＋ Tambah Pegawai</button>`)
      +`<div class="stats"><article class="card"><label>Pegawai Aktif</label><strong>${employees.filter(x=>x.employment_status==="active").length}</strong></article><article class="card"><label>Upah Belum Dialokasikan</label><strong>${rupiah(accruals.reduce((s,x)=>s+Number(x.amount),0))}</strong></article></div>
      <section class="panel"><h3>Data pegawai</h3><div class="tablewrap"><table class="table"><thead><tr><th>Nama</th><th>Telepon</th><th>Posisi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${employees.map(x=>`<tr><td>${escapeHtml(x.full_name)}</td><td>${escapeHtml(x.phone||"-")}</td><td>${escapeHtml(x.role||"-")}</td><td>${escapeHtml(x.employment_status)}</td><td><button class="btn light" data-emp-edit="${x.id}">Edit</button></td></tr>`).join("")}</tbody></table></div></section>
      <section class="panel"><h3>Buat payroll record</h3><form id="payroll-form" class="form-grid">
      <label>Pegawai *<select name="employee_id" required>${employees.map(x=>`<option value="${x.id}">${escapeHtml(x.full_name)}</option>`).join("")}</select></label>
      ${field("Periode mulai *","period_start","date","required")}${field("Periode akhir *","period_end","date","required")}
      ${field("Nominal payroll *","amount","number",'required min="0" step="1"')}
      <label>Catatan<input name="notes"></label><div class="full-field"><button class="btn">Simpan Payroll</button></div></form></section>
      <section class="panel"><h3>Riwayat payroll</h3><div class="tablewrap"><table class="table"><thead><tr><th>Pegawai</th><th>Periode</th><th>Nominal</th><th>Status</th><th>Tanggal bayar</th><th>Aksi</th></tr></thead><tbody>${payroll.map(x=>`<tr><td>${escapeHtml(x.employees?.full_name||"-")}</td><td>${x.period_start} – ${x.period_end}</td><td>${rupiah(x.amount)}</td><td>${x.payment_status}</td><td>${x.payment_date||"-"}</td><td>${x.payment_status==="unpaid"?`<button class="btn" data-payroll="${x.id}">Tandai Dibayar</button>`:"—"}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="panel"><h3>Akruan upah belum teralokasi</h3><div class="tablewrap"><table class="table"><thead><tr><th>Tanggal</th><th>Pegawai</th><th>Nominal</th></tr></thead><tbody>${accruals.map(x=>`<tr><td>${x.recognized_date}</td><td>${escapeHtml(employees.find(e=>e.id===x.employee_id)?.full_name||"Pegawai")}</td><td>${rupiah(x.amount)}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="panel" id="employee-form" hidden></section>`;
      const empForm=x=>{const p=document.getElementById("employee-form");p.hidden=false;p.innerHTML=`<h3>${x?"Edit":"Tambah"} Pegawai</h3><form id="ef" class="form-grid">${field("Nama lengkap *","full_name","text","required")}${field("Telepon","phone","tel")}${field("Posisi","role") }<label>Status<select name="employment_status"><option>active</option><option>inactive</option></select></label><div class="full-field"><button class="btn">Simpan</button></div></form>`;const f=document.getElementById("ef");["full_name","phone","role","employment_status"].forEach(k=>f.elements[k].value=x?.[k]|| (k==="employment_status"?"active":""));f.onsubmit=async e=>{e.preventDefault();const payload={full_name:f.full_name.value.trim(),phone:f.phone.value.trim()||null,role:f.role.value.trim()||null,employment_status:f.employment_status.value};const r=x?await supabaseClient.from("employees").update(payload).eq("id",x.id):await supabaseClient.from("employees").insert(payload);if(r.error)toast(r.error.message,true);else renderEmployees();};};
      document.getElementById("add-employee").onclick=()=>empForm(null);document.querySelectorAll("[data-emp-edit]").forEach(b=>b.onclick=()=>empForm(employees.find(x=>x.id===b.dataset.empEdit)));
      document.getElementById("payroll-form").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;const r=await supabaseClient.from("payroll_records").insert({employee_id:f.employee_id.value,period_start:f.period_start.value,period_end:f.period_end.value,amount:Number(f.amount.value),notes:f.notes.value.trim()||null});if(r.error)toast(r.error.message,true);else{toast("Payroll record tersimpan. Alokasi akruan dapat dilakukan setelahnya.");renderEmployees();}};
      document.querySelectorAll("[data-payroll]").forEach(b=>b.onclick=async()=>{if(!confirm("Tandai payroll ini sudah dibayar? Pastikan dana benar-benar sudah dibayarkan."))return;const r=await supabaseClient.rpc("settle_payroll_record",{p_payroll_record_id:b.dataset.payroll,p_payment_date:new Date().toISOString().slice(0,10)});if(r.error)toast(r.error.message,true);else{toast(`Payroll dibayar. Upah teralokasi: ${rupiah(r.data||0)}`);renderEmployees();}});
    }catch(e){contentEl.innerHTML=safeError(e);}
  }

  async function renderPickup() {
    setActive("pickup");
    try {
      const [tr, er, ar] = await Promise.all([
        supabaseClient.from("pickup_deliveries").select("*,shoe_orders(order_number,order_date,order_status,customers(full_name,phone))").eq("task_type","delivery").order("scheduled_at",{ascending:true,nullsFirst:true}),
        currentProfile.role === "admin" ? supabaseClient.from("employees").select("id,full_name").eq("employment_status","active").order("full_name") : Promise.resolve({data:[],error:null}),
        supabaseClient.from("delivery_attempts").select("id,pickup_delivery_id,attempt_status,attempted_at,notes").order("attempted_at",{ascending:false})
      ]);
      for (const r of [tr,er,ar]) if (r.error) throw r.error;
      const tasks=tr.data||[], employees=er.data||[], attempts=ar.data||[];
      const active=tasks.filter(x=>["scheduled","assigned","on_the_way","failed"].includes(x.task_status));
      contentEl.innerHTML=pageHead("LOGISTICS","Pickup & Delivery","Antrean delivery otomatis terbentuk saat seluruh sepatu dalam satu order berstatus Ready. Jika gagal diantar, order tetap berada di antrean untuk dijadwalkan ulang.")+
        `<div class="stats"><article class="card"><label>Antrean Aktif</label><strong>${active.length}</strong></article><article class="card"><label>Belum Terkirim</label><strong>${tasks.filter(x=>x.task_status==="failed").length}</strong></article><article class="card"><label>Sudah Delivered</label><strong>${tasks.filter(x=>x.task_status==="completed").length}</strong></article></div>
        <section class="panel"><div class="toolbar"><select id="delivery-filter"><option value="active">Antrean aktif</option><option value="all">Semua status</option><option value="failed">Not Delivered</option><option value="completed">Delivered</option></select></div><div id="delivery-list" class="tablewrap"></div></section>
        <section class="panel" id="delivery-edit" hidden></section>`;
      const editTask = task => {
        const panel=document.getElementById("delivery-edit");panel.hidden=false;
        panel.innerHTML=`<h3>Atur Delivery · ${escapeHtml(task.shoe_orders?.order_number||"")}</h3><form id="delivery-edit-form" class="form-grid">
          <label>Jadwal pengantaran<input name="scheduled_at" type="datetime-local"></label>
          <label>PIC<select name="assigned_employee_id"><option value="">Belum ditugaskan</option>${employees.map(e=>`<option value="${e.id}">${escapeHtml(e.full_name)}</option>`).join("")}</select></label>
          <label class="full-field">Alamat<textarea name="address"></textarea></label>
          <label>Nama kontak<input name="contact_name"></label><label>Nomor kontak<input name="contact_phone"></label>
          <label class="full-field">Catatan<textarea name="notes"></textarea></label>
          <div class="full-field"><button class="btn">Simpan Jadwal</button></div></form>`;
        const f=panel.querySelector("form");f.scheduled_at.value=task.scheduled_at?new Date(task.scheduled_at).toISOString().slice(0,16):"";f.assigned_employee_id.value=task.assigned_employee_id||"";f.address.value=task.address||"";f.contact_name.value=task.contact_name||"";f.contact_phone.value=task.contact_phone||"";f.notes.value=task.notes||"";
        f.onsubmit=async e=>{e.preventDefault();const r=await supabaseClient.from("pickup_deliveries").update({scheduled_at:f.scheduled_at.value?new Date(f.scheduled_at.value).toISOString():null,assigned_employee_id:f.assigned_employee_id.value||null,address:f.address.value.trim()||null,contact_name:f.contact_name.value.trim()||null,contact_phone:f.contact_phone.value.trim()||null,notes:f.notes.value.trim()||null,task_status:f.assigned_employee_id.value?"assigned":"scheduled"}).eq("id",task.id);if(r.error)toast(r.error.message,true);else{toast("Jadwal dan PIC delivery diperbarui.");renderPickup();}};
      };
      const draw=filter=>{
        const list=tasks.filter(x=>filter==="all"?true:filter==="active"?["scheduled","assigned","on_the_way","failed"].includes(x.task_status):x.task_status===filter);
        document.getElementById("delivery-list").innerHTML=`<table class="table"><thead><tr><th>Order & Customer</th><th>Jadwal</th><th>Alamat</th><th>PIC</th><th>Status</th><th>Riwayat</th><th>Aksi</th></tr></thead><tbody>${list.map(x=>{const hist=attempts.filter(a=>a.pickup_delivery_id===x.id);return `<tr><td><b>${escapeHtml(x.shoe_orders?.order_number||"-")}</b><br><small>${escapeHtml(x.shoe_orders?.customers?.full_name||"-")} · ${escapeHtml(x.shoe_orders?.customers?.phone||"")}</small></td><td>${x.scheduled_at?new Date(x.scheduled_at).toLocaleString("id-ID"):"Belum dijadwalkan"}</td><td>${escapeHtml(x.address||"-")}</td><td>${escapeHtml(employees.find(e=>e.id===x.assigned_employee_id)?.full_name||"-")}</td><td><span class="badge">${x.task_status==="failed"?"Not Delivered":x.task_status==="completed"?"Delivered":escapeHtml(x.task_status)}</span></td><td>${hist.length} percobaan${hist.length?`<br><small>${new Date(hist[0].attempted_at).toLocaleString("id-ID")} · ${hist[0].attempt_status==="delivered"?"Delivered":"Not Delivered"}</small>`:""}</td><td>${currentProfile.role==="admin"&&x.task_status!=="completed"?`<button class="btn light" data-delivery-edit="${x.id}">Jadwal / PIC</button><br><button class="btn light" data-not-delivered="${x.id}">Not Delivered</button> <button class="btn" data-delivered="${x.id}">Delivered</button>`:x.task_status==="completed"?"Selesai":"—"}</td></tr>`;}).join("")||`<tr><td colspan="7">Tidak ada order pada antrean ini. Order Ready akan muncul otomatis.</td></tr>`}</tbody></table>`;
        document.querySelectorAll("[data-delivery-edit]").forEach(b=>b.onclick=()=>editTask(tasks.find(x=>x.id===b.dataset.deliveryEdit)));
        document.querySelectorAll("[data-not-delivered]").forEach(b=>b.onclick=()=>recordOutcome(b.dataset.notDelivered,false));
        document.querySelectorAll("[data-delivered]").forEach(b=>b.onclick=()=>recordOutcome(b.dataset.delivered,true));
      };
      const recordOutcome=async(id,delivered)=>{
        const notes=prompt(delivered?"Catatan pengantaran (opsional):":"Alasan tidak berhasil diantar:","");
        if(notes===null)return;
        if(!delivered&&!notes.trim()&&!confirm("Tidak ada alasan dicatat. Tetap simpan sebagai Not Delivered?"))return;
        const task=tasks.find(x=>x.id===id);
        const {error}=await supabaseClient.rpc("record_delivery_outcome",{p_task_id:id,p_delivered:delivered,p_notes:notes||null,p_scheduled_at:null,p_assigned_employee_id:task?.assigned_employee_id||null});
        if(error)toast(error.message,true);else{toast(delivered?"Order ditandai Delivered. Revenue dan akruan upah diproses.":"Not Delivered. Order tetap berada di antrean untuk dijadwalkan ulang.");renderPickup();}
      };
      document.getElementById("delivery-filter").onchange=e=>draw(e.target.value);draw("active");
    } catch(e) { contentEl.innerHTML=safeError(e); }
  }

  async function renderPayments() {
    adminOnly();setActive("payments");
    try{
      const [pr,or]=await Promise.all([supabaseClient.from("payments").select("*,shoe_orders(order_number,customers(full_name))").order("payment_date",{ascending:false}),supabaseClient.from("shoe_orders").select("id,order_number,total_amount,payment_status,customers(full_name)").order("created_at",{ascending:false})]);
      if(pr.error)throw pr.error;if(or.error)throw or.error;const rows=pr.data||[],orders=(or.data||[]).filter(o=>o.payment_status!=="paid");
      contentEl.innerHTML=pageHead("FINANCE","Payments","Catat penerimaan kas pelanggan secara terpisah dari pengakuan revenue.",`<button class="btn" id="add-payment">＋ Catat Pembayaran</button>`)
      +`<div class="stats"><article class="card"><label>Total Penerimaan Tercatat</label><strong>${rupiah(rows.reduce((s,x)=>s+Number(x.amount),0))}</strong></article><article class="card"><label>Transaksi</label><strong>${rows.length}</strong></article></div>
      <section class="panel"><div class="tablewrap"><table class="table"><thead><tr><th>Tanggal</th><th>Order</th><th>Customer</th><th>Metode</th><th>Nominal</th><th>Aksi</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${new Date(x.payment_date).toLocaleDateString("id-ID")}</td><td>${escapeHtml(x.shoe_orders?.order_number||"-")}</td><td>${escapeHtml(x.shoe_orders?.customers?.full_name||"-")}</td><td>${escapeHtml(x.payment_method||"-")}</td><td>${rupiah(x.amount)}</td><td><button class="btn light" data-pay-del="${x.id}">Hapus</button></td></tr>`).join("")}</tbody></table></div></section><section class="panel" id="payment-form" hidden></section>`;
      document.getElementById("add-payment").onclick=()=>{const p=document.getElementById("payment-form");p.hidden=false;p.innerHTML=`<h3>Catat Pembayaran</h3><form id="pf" class="form-grid"><label>Order *<select name="order_id">${orders.map(o=>`<option value="${o.id}">${escapeHtml(o.order_number)} · ${escapeHtml(o.customers?.full_name||"")} · ${rupiah(o.total_amount)}</option>`).join("")}</select></label>${field("Nominal *","amount","number",'required min="1"') }<label>Metode<select name="payment_method"><option value="cash">Cash</option><option value="bank_transfer">Transfer</option><option value="qris">QRIS</option><option value="other">Lainnya</option></select></label><label>Referensi<input name="reference_number"></label><label class="full-field">Catatan<textarea name="notes"></textarea></label><div class="full-field"><button class="btn">Simpan</button></div></form>`;
        document.getElementById("pf").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;const r=await supabaseClient.from("payments").insert({order_id:f.order_id.value,amount:Number(f.amount.value),payment_method:f.payment_method.value,reference_number:f.reference_number.value||null,notes:f.notes.value||null});if(r.error)toast(r.error.message,true);else{await syncPaymentStatus(f.order_id.value);toast("Pembayaran dicatat.");renderPayments();}};};
      document.querySelectorAll("[data-pay-del]").forEach(b=>b.onclick=async()=>{if(!confirm("Hapus transaksi pembayaran?"))return;const row=rows.find(x=>x.id===b.dataset.payDel);const r=await supabaseClient.from("payments").delete().eq("id",row.id);if(r.error)toast(r.error.message,true);else{await syncPaymentStatus(row.order_id);renderPayments();}});
    }catch(e){contentEl.innerHTML=safeError(e);}
  }
  async function syncPaymentStatus(orderId){
    const [o,p]=await Promise.all([supabaseClient.from("shoe_orders").select("total_amount").eq("id",orderId).single(),supabaseClient.from("payments").select("amount").eq("order_id",orderId)]);
    if(o.error||p.error)return;
    const paid=(p.data||[]).reduce((s,x)=>s+Number(x.amount),0),total=Number(o.data.total_amount||0);
    const status=paid<=0?"unpaid":paid<total?"partial":"paid";
    const r=await supabaseClient.from("shoe_orders").update({payment_status:status}).eq("id",orderId);
    if(r.error)toast(`Pembayaran tercatat, tetapi status order belum tersinkron: ${r.error.message}`,true);
  }

  async function renderReports(){
    adminOnly();setActive("reports");
    const today=new Date(),from=new Date(today.getFullYear(),today.getMonth(),1).toISOString().slice(0,10),to=today.toISOString().slice(0,10);
    contentEl.innerHTML=pageHead("MANAGEMENT REPORTS","Reports & Analytics","Laporan manajemen berbasis akrual: revenue delivered, upah terakru, dan biaya operasional.")+
      `<section class="panel"><form id="rf" class="toolbar"><label>Dari<input name="from" type="date" value="${from}"></label><label>Sampai<input name="to" type="date" value="${to}"></label><button class="btn">Tampilkan</button></form><div id="report-results"></div></section>`;
    document.getElementById("rf").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,a=f.from.value,b=f.to.value;if(a>b)return toast("Tanggal awal tidak boleh melebihi tanggal akhir.",true);const host=document.getElementById("report-results");host.innerHTML="Menghitung laporan…";try{
      const [or,wr,er,pr]=await Promise.all([
        supabaseClient.from("shoe_orders").select("id,order_number,delivery_date,total_amount,customer_id").eq("order_status","delivered").gte("delivery_date",a).lte("delivery_date",b),
        supabaseClient.from("employee_wage_accruals").select("amount,recognized_date").gte("recognized_date",a).lte("recognized_date",b),
        supabaseClient.from("expenses").select("amount,expense_date,category").gte("expense_date",a).lte("expense_date",b),
        supabaseClient.from("payments").select("amount,payment_date").gte("payment_date",`${a}T00:00:00`).lte("payment_date",`${b}T23:59:59`)
      ]);for(const r of [or,wr,er,pr])if(r.error)throw r.error;
      const revenue=(or.data||[]).reduce((s,x)=>s+Number(x.total_amount),0),wages=(wr.data||[]).reduce((s,x)=>s+Number(x.amount),0),expenses=(er.data||[]).reduce((s,x)=>s+Number(x.amount),0),receipts=(pr.data||[]).reduce((s,x)=>s+Number(x.amount),0);
      host.innerHTML=`<div class="stats"><article class="card"><label>Revenue Akrual</label><strong>${rupiah(revenue)}</strong></article><article class="card"><label>Beban Upah</label><strong>${rupiah(wages)}</strong></article><article class="card"><label>Biaya Operasional</label><strong>${rupiah(expenses)}</strong></article><article class="card"><label>Laba Operasional</label><strong>${rupiah(revenue-wages-expenses)}</strong></article></div><div class="stats"><article class="card"><label>Kas Diterima</label><strong>${rupiah(receipts)}</strong><small>Basis kas, bukan revenue</small></article><article class="card"><label>Order Delivered</label><strong>${(or.data||[]).length}</strong></article><article class="card"><label>Customer Unik</label><strong>${new Set((or.data||[]).map(x=>x.customer_id)).size}</strong></article></div><p class="muted-note">Periode ${a} sampai ${b}. Laba operasional = revenue akrual − upah yang diakui − biaya operasional tercatat. Pastikan seluruh biaya periode sudah dimasukkan.</p>`;
    }catch(err){host.innerHTML=`<p class="error-text">${escapeHtml(err.message)}</p>`;}};
    document.getElementById("rf").requestSubmit();
  }

  async function renderSettings(){
    adminOnly();setActive("settings");
    try{
      const {data,error}=await supabaseClient.from("system_settings").select("*").order("setting_key");if(error)throw error;
      const settings=data||[],company=settings.find(x=>x.setting_key==="company_profile")?.setting_value||{},dash=settings.find(x=>x.setting_key==="dashboard_preferences")?.setting_value||{};
      contentEl.innerHTML=pageHead("SYSTEM CONFIGURATION","Settings","Atur identitas usaha dan preferensi laporan.")+
      `<section class="panel"><h3>Profil usaha</h3><form id="sf" class="form-grid">${field("Nama usaha *","business_name","text","required")}${field("Mata uang","currency")}${field("Zona waktu","timezone")}<label>Periode Dashboard default<select name="period"><option value="12">12 bulan</option><option value="6">6 bulan</option><option value="3">3 bulan</option><option value="24">24 bulan</option></select></label><label>Basis laporan<select name="basis"><option value="accrual">Akrual</option></select></label><div class="full-field"><button class="btn">Simpan Pengaturan</button></div></form></section>
      <section class="panel"><h3>Informasi keamanan</h3><p class="muted-note">Role Admin dan Employee tetap dikendalikan oleh Supabase Auth dan RLS. Jangan pernah menaruh service_role key di frontend.</p></section>`;
      const f=document.getElementById("sf");f.business_name.value=company.business_name||"Maucuci";f.currency.value=company.currency||"IDR";f.timezone.value=company.timezone||"Asia/Jakarta";f.period.value=String(dash.default_period_months||12);f.basis.value=dash.accounting_basis||"accrual";
      f.onsubmit=async e=>{e.preventDefault();const payloads=[{setting_key:"company_profile",setting_value:{business_name:f.business_name.value.trim(),currency:f.currency.value.trim(),timezone:f.timezone.value.trim()}},{setting_key:"dashboard_preferences",setting_value:{default_period_months:Number(f.period.value),accounting_basis:"accrual"}}];for(const x of payloads){const r=await supabaseClient.from("system_settings").upsert(x,{onConflict:"setting_key"});if(r.error)return toast(r.error.message,true);}toast("Pengaturan berhasil disimpan.");};
    }catch(e){contentEl.innerHTML=safeError(e);}
  }

  function setActive(page){document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.page===page));const labels={customers:"Customers",pickup:"Pickup & Delivery",treatments:"Treatments",employees:"Employees & Payroll",payments:"Payments",expenses:"Operational Cost",reports:"Reports",settings:"Settings",orders:"Shoe Orders"};document.getElementById("crumb").textContent=labels[page]||page;}

  async function navigate(page) {
    if (!currentProfile) return;
    const isAdmin = currentProfile.role === "admin";
    if (!isAdmin && !["dashboard", "orders", "pickup"].includes(page)) {
      toast("Akses tidak tersedia untuk akun pegawai.", true); return;
    }
    if (page === "dashboard") return renderHome();
    if (page === "orders") return isAdmin ? renderAdminOrders() : renderEmployeeWork();
    if (page === "customers") return renderCustomers();
    if (page === "pickup") return renderPickup();
    if (page === "treatments") return renderTreatments();
    if (page === "employees") return renderEmployees();
    if (page === "payments") return renderPayments();
    if (page === "expenses") return renderExpenses();
    if (page === "reports") return renderReports();
    if (page === "settings") return renderSettings();
  }

  async function init() {
         // MOBILE SIDEBAR CONTROLS
    const sidebar = document.getElementById("sidebar");
    const menu = document.getElementById("menu");

    let overlay = document.querySelector(".sidebar-overlay");

    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "sidebar-overlay";
      document.body.appendChild(overlay);
    }

    // Buat tombol X di dalam sidebar
    let closeButton = document.querySelector(".sidebar-close");

    if (!closeButton && sidebar) {
      closeButton = document.createElement("button");
      closeButton.type = "button";
      closeButton.className = "sidebar-close";
      closeButton.textContent = "×";
      closeButton.setAttribute("aria-label", "Tutup menu");
      sidebar.prepend(closeButton);
    }

    const closeSidebar = () => {
      sidebar?.classList.remove("open");
      overlay?.classList.remove("active");
    };

    const openSidebar = () => {
      sidebar?.classList.add("open");
      overlay?.classList.add("active");
    };

    const toggleSidebar = () => {
      if (sidebar?.classList.contains("open")) {
        closeSidebar();
      } else {
        openSidebar();
      }
    };

    menu?.addEventListener("click", toggleSidebar);
    closeButton?.addEventListener("click", closeSidebar);
    overlay.addEventListener("click", closeSidebar);

    document.addEventListener("click", event => {
      if (event.target.closest(".nav[data-page]")) {
        closeSidebar();
      }
    }, true);

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeSidebar();
    });
    if (!window.supabase?.createClient) {
      showLogin("Library Supabase belum termuat. Periksa koneksi internet dan script CDN di index.html.");
      return;
    }

    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || cfg.DEMO_MODE !== false) {
      showLogin("Konfigurasi Supabase belum lengkap. Periksa assets/js/config.js.");
      return;
    }

    supabaseClient = window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY
    );

    document.querySelectorAll(".nav[data-page]").forEach(button => {
      button.addEventListener("click", () => navigate(button.dataset.page));
    });

    

    const { data: { session }, error } = await supabaseClient.auth.getSession();

    if (error) {
      showLogin(error.message);
      return;
    }

    if (session?.user) {
      await loadProfileAndApp(session.user);
    } else {
      showLogin();
    }

    supabaseClient.auth.onAuthStateChange(async (event, sessionNow) => {
      if (event === "SIGNED_OUT" || !sessionNow?.user) {
        currentUser = null;
        currentProfile = null;
        if (shell) shell.style.display = "none";
        showLogin();
      }
    });
  }

  init();
})();