"use strict";

/* CommerceFlow: interfaz estática conectada al backend FastAPI local. */
(function () {
  const API = "http://127.0.0.1:8000";
  const state = {
    clientes: [], productos: [], pedidos: [], estados: {},
    modal: null, selectedOrder: null, toastTimer: null,
    catalogClientes: [], catalogProductos: [], openingOrder: false,
    pagination: Object.fromEntries(["clientes", "productos", "pedidos"].map(name =>
      [name, {offset: 0, more: false, busy: false, sequence: 0, filters: ""}]))
  };
  const PAGE_SIZE = 20;
  const estados = ["pendiente", "pagado", "preparado", "enviado", "entregado"];
  const labels = {
    dashboard: "Panel general", pedidos: "Pedidos",
    clientes: "Clientes", productos: "Productos"
  };
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const clean = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];
  });
  const money = (value) => new Intl.NumberFormat("es-PE", {
    style:"currency", currency:"PEN", maximumFractionDigits:2
  }).format(Number(value || 0));
  const number = (value) => new Intl.NumberFormat("es-PE").format(Number(value || 0));
  const date = (value) => {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? clean(value) :
      d.toLocaleString("es-PE", {year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
  };
  const pill = (value) =>
    '<span class="pill ' + clean(value || "inactivo") + '">' + clean(value || "Sin estado") + '</span>';

  function message(text, error) {
    const toast = $("#toast");
    toast.textContent = text;
    toast.classList.toggle("error", !!error);
    toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
  }

  async function request(path, options) {
    let response;
    try {
      response = await fetch(API + path, Object.assign({
        headers: {"Content-Type":"application/json"}
      }, options || {}));
    } catch (error) {
      throw new Error("No se puede conectar a FastAPI. Comprueba que Uvicorn esté ejecutándose en el puerto 8000.");
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data && data.detail;
      const explanation = typeof detail === "string" ? detail :
        Array.isArray(detail) ? detail.map((item) => item.msg || "Dato inválido").join(", ") :
        "No fue posible completar la operación.";
      const error = new Error(response.status + " — " + explanation);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function setConnection(ok) {
    const el = $("#connectionStatus");
    el.className = "connection " + (ok ? "connected" : "disconnected");
    el.innerHTML = '<span class="dot"></span> ' + (ok ? "API conectada" : "API sin conexión");
  }

  function show(view) {
    $$(".page").forEach((page) => { page.hidden = page.dataset.panel !== view; });
    $$(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
    $("#currentSection").textContent = labels[view] || "Panel general";
    window.scrollTo({top:0,behavior:"smooth"});
  }

  function emptyRow(cols, text) {
    return '<tr><td colspan="' + cols + '" class="empty">' + clean(text) + '</td></tr>';
  }

  function orderRow(pedido) {
    return '<tr><td class="primary-cell">' + clean(pedido.pedido_id) + '</td>' +
      '<td>' + clean(pedido.cliente_id) + '</td>' +
      '<td class="muted">' + date(pedido.fecha_creacion) + '</td>' +
      '<td><strong>' + money(pedido.total) + '</strong></td>' +
      '<td>' + pill(pedido.estado_actual) + '</td>' +
      '<td class="actions"><button type="button" class="btn btn-plain btn-small" data-detail="' +
      clean(pedido.pedido_id) + '">Ver detalle</button></td></tr>';
  }

  function renderOrders() {
    const rows = state.pedidos.map(orderRow);
    $("#allOrders").innerHTML = rows.length ? rows.join("") : emptyRow(6, "No hay pedidos con esos filtros.");

  }

  function renderClients() {
    $("#clientRows").innerHTML = state.clientes.length ? state.clientes.map((c) =>
      '<tr><td class="primary-cell">' + clean(c.cliente_id) + '</td>' +
      '<td><strong>' + clean(c.nombre) + '</strong></td>' +
      '<td>' + clean(c.email) + '</td><td>' + clean(c.telefono) + '</td>' +
      '<td>' + pill(c.activo ? "activo" : "inactivo") + '</td>' +
      '<td class="actions"><button type="button" class="btn btn-plain btn-small" data-edit="cliente" data-id="' +
      clean(c.cliente_id) + '">Editar</button> ' +
      '<button type="button" class="btn btn-danger btn-small" data-delete="cliente" data-id="' +
      clean(c.cliente_id) + '">Eliminar</button></td></tr>'
    ).join("") : emptyRow(6, "Todavía no hay clientes.");
  }

  function renderProducts() {
    $("#productRows").innerHTML = state.productos.length ? state.productos.map((p) =>
      '<tr><td class="primary-cell">' + clean(p.producto_id) + '</td>' +
      '<td><strong>' + clean(p.nombre) + '</strong><br><span class="muted">' +
      clean(p.categoria || "General") + '</span></td>' +
      '<td>' + money(p.precio) + '</td><td>' + number(p.stock) + '</td>' +
      '<td>' + pill(p.activo ? "activo" : "inactivo") + '</td>' +
      '<td class="actions"><button type="button" class="btn btn-plain btn-small" data-edit="producto" data-id="' +
      clean(p.producto_id) + '">Editar</button> ' +
      '<button type="button" class="btn btn-danger btn-small" data-delete="producto" data-id="' +
      clean(p.producto_id) + '">Eliminar</button></td></tr>'
    ).join("") : emptyRow(6, "Todavía no hay productos.");
  }

  function renderSummary() {
    const count = (name) => Number(state.estados[name] || 0);
    const total = Object.values(state.estados).reduce((acc, n) => acc + Number(n || 0), 0);
    $("#metricTotal").textContent = number(total);
    $("#metricPendientes").textContent = number(count("pendiente"));
    $("#metricEnviados").textContent = number(count("enviado"));
    $("#metricEntregados").textContent = number(count("entregado"));
    $("#stateChart").innerHTML = estados.map((estado) => {
      const n = count(estado);
      const percent = total ? (100 * n / total) : 0;
      return '<div class="bar-item"><div class="bar-label"><span>' + estado.charAt(0).toUpperCase() +
        estado.slice(1) + '</span><strong>' + number(n) + '</strong></div>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' +
        Math.min(100, percent).toFixed(2) + '%"></div></div></div>';
    }).join("");
  }

  const renderPage = {clientes: renderClients, productos: renderProducts, pedidos: renderOrders};

  function renderPagination(name) {
    const page = state.pagination[name];
    const nav = $("#pagination-" + name);
    nav.querySelector("[data-page-label]").textContent = "Página " +
      (Math.floor(page.offset / PAGE_SIZE) + 1) + " · " +
      (state[name].length ? "Registros " + (page.offset + 1) + "–" + (page.offset + state[name].length) : "Sin registros");
    nav.querySelector('[data-step="-1"]').disabled = page.busy || page.offset === 0;
    nav.querySelector('[data-step="1"]').disabled = page.busy || !page.more;
    nav.setAttribute("aria-busy", String(page.busy));
  }

  async function loadPage(name, offset = state.pagination[name].offset, filters = state.pagination[name].filters) {
    const page = state.pagination[name];
    const seq = ++page.sequence;
    page.busy = true;
    renderPagination(name);
    try {
      let rows;
      // Pedir un registro adicional para saber si existe otra página, sin COUNT global.
      do {
        const params = new URLSearchParams(filters);
        params.set("limite", String(PAGE_SIZE + 1));
        params.set("desplazamiento", String(offset));
        rows = await request("/" + name + "?" + params.toString());
        if (seq !== page.sequence) return;
        if (rows.length || offset === 0) break;
        // Si se elimina el último registro de una página, retroceder.
        offset = Math.max(0, offset - PAGE_SIZE);
      } while (true);
      state[name] = rows.slice(0, PAGE_SIZE);
      page.offset = offset;
      page.more = rows.length > PAGE_SIZE;
      page.filters = filters;
      renderPage[name]();
    } catch (error) {
      if (seq === page.sequence) throw error;
    } finally {
      if (seq === page.sequence) {
        page.busy = false;
        renderPagination(name);
      }
    }
  }

  const loadClients = () => loadPage("clientes");
  const loadProducts = () => loadPage("productos");
  const loadOrders = () => loadPage("pedidos");

  async function loadSummary() {
    const [data, recent] = await Promise.all([
      request("/dashboard/resumen"), request("/pedidos?limite=6&desplazamiento=0")
    ]);
    state.estados = data.pedidos_por_estado || {};
    renderSummary();
    $("#recentOrders").innerHTML = recent.length ? recent.map(orderRow).join("") : emptyRow(6, "No hay pedidos recientes.");
  }
  function orderFilterParams() {
    const form = new FormData($("#orderFilters"));
    const params = new URLSearchParams();
    for (const key of ["cliente_id", "estado", "fecha_desde", "fecha_hasta"]) {
      const value = String(form.get(key) || "").trim();
      if (!value) continue;
      if (key === "fecha_desde" || key === "fecha_hasta") {
        const hour = key === "fecha_desde" ? "T00:00:00" : "T23:59:59";
        const inUtc = new Date(value + hour).toISOString().replace(".000Z", "+00:00");
        params.set(key, inUtc);
      } else {
        params.set(key, value);
      }
    }
    return params.toString();
  }
  async function loadAll() {
    const results = await Promise.allSettled([loadClients(), loadProducts(), loadOrders(), loadSummary()]);
    const failed = results.filter((r) => r.status === "rejected");
    setConnection(failed.length < 4);
    if (failed.length) message(failed[0].reason.message, true);
  }

  // El selector de pedidos no depende de la página visible del catálogo.
  async function loadCatalog(name) {
    const records = new Map();
    const id = name === "clientes" ? "cliente_id" : "producto_id";
    for (let offset = 0; ; offset += 100) {
      const rows = await request("/" + name + "?limite=100&desplazamiento=" + offset);
      for (const row of rows) records.set(row[id], row);
      if (rows.length < 100) return [...records.values()];
    }
  }
  async function openOrderForm(button) {
    if (state.openingOrder) return;
    state.openingOrder = true;
    button.disabled = true;
    try {
      [state.catalogClientes, state.catalogProductos] = await Promise.all([
        loadCatalog("clientes"), loadCatalog("productos")
      ]);
      if (!$("#editDialog").open) openForm("pedido");
    } catch (error) {
      message(error.message, true);
    } finally {
      state.openingOrder = false;
      button.disabled = false;
    }
  }

  function field(label, name, type, value, required, attrs) {
    return '<label class="field"><span>' + clean(label) + '</span><input name="' +
      clean(name) + '" type="' + clean(type || "text") + '" value="' + clean(value == null ? "" : value) +
      '" ' + (required ? "required " : "") + (attrs || "") + '></label>';
  }
  function checkbox(label, name, checked) {
    return '<label class="check-field"><input type="checkbox" name="' + clean(name) +
      '" ' + (checked ? "checked" : "") + '> ' + clean(label) + '</label>';
  }

  function optionsFor(selectValue) {
    const opts = state.catalogProductos.filter(p => p.activo !== false && Number(p.stock) > 0);
    return '<option value="">Selecciona un producto</option>' + opts.map(p =>
      '<option value="' + clean(p.producto_id) + '" ' +
      (selectValue === p.producto_id ? "selected" : "") + '>' +
      clean(p.nombre) + ' · ' + money(p.precio) + '</option>'
    ).join("");
  }
  function addItemRow() {
    const row = document.createElement("div");
    row.className = "item-row";
    row.innerHTML = '<select class="item-product" required aria-label="Producto">' +
      optionsFor("") + '</select><input type="number" class="item-quantity" min="1" value="1" required aria-label="Cantidad">' +
      '<button class="icon-button" type="button" data-remove-item aria-label="Quitar producto">×</button>';
    $("#itemsBox").appendChild(row);
  }
  function updateTotalPreview() {
    let total = 0;
    $$(".item-row").forEach((row) => {
      const p = state.catalogProductos.find(z => z.producto_id === row.querySelector(".item-product").value);
      if (p) total += Number(p.precio || 0) * Number(row.querySelector(".item-quantity").value || 0);
    });
    const el = $("#previewTotal");
    if (el) el.textContent = money(total);
  }

  function openForm(kind, id) {
    let record;
    if (kind === "cliente") record = state.clientes.find(c => c.cliente_id === id);
    if (kind === "producto") record = state.productos.find(p => p.producto_id === id);
    if (kind === "producto" && id &&
        (!record || !Number.isSafeInteger(record.version) || record.version < 0)) {
      message("No se conoce la versión del producto. Actualiza la lista antes de editar.", true);
      return;
    }
    // Conservar la versión de los datos que se muestran al abrir el formulario.
    state.modal = {kind, id: id || null, version: record?.version};
    $("#dialogTitle").textContent =
      (kind === "cliente" ? (id ? "Editar cliente" : "Nuevo cliente") :
        kind === "producto" ? (id ? "Editar producto" : "Nuevo producto") :
          kind === "pedido" ? "Crear nuevo pedido" :
            kind === "pago" ? "Registrar pago simulado" :
              kind === "envio" ? "Registrar información de envío" : "Cambiar estado");
    $("#saveButton").disabled = false;
    $("#saveButton").textContent = "Guardar";
    let html = "";

    if (kind === "cliente") {
      html = '<div class="form-grid">' +
        field("Nombre","nombre","text",record?.nombre,true,'minlength="2"') +
        field("Correo electrónico","email","email",record?.email,true) +
        field("Teléfono","telefono","text",record?.telefono) +
        field("Dirección","direccion","text",record?.direccion) +
        '</div>' + checkbox("Cliente activo","activo",record ? record.activo : true);
    } else if (kind === "producto") {
      html = '<div class="form-grid">' +
        field("Nombre del producto","nombre","text",record?.nombre,true,'minlength="2"') +
        field("Categoría","categoria","text",record?.categoria || "Alimentos") +
        field("Descripción","descripcion","text",record?.descripcion) +
        field("Precio (S/)","precio","number",record?.precio ?? "",true,'min="0" step="0.01"') +
        field("Stock","stock","number",record?.stock ?? "",true,'min="0" step="1"') +
        '</div>' + checkbox("Producto activo","activo",record ? record.activo : true);
    } else if (kind === "pedido") {
      html = '<label class="field">Cliente <select name="cliente_id" required>' +
        '<option value="">Selecciona un cliente</option>' +
        state.catalogClientes.filter(c => c.activo !== false).map(c =>
          '<option value="' + clean(c.cliente_id) + '">' + clean(c.nombre) + ' (' +
          clean(c.cliente_id) + ')</option>').join("") +
        '</select></label><div class="detail-heading">Productos y cantidades</div>' +
        '<div id="itemsBox"></div><button type="button" class="btn btn-plain" id="addItemButton">+ Añadir producto</button>' +
        field("Dirección de envío","direccion_envio","text","Trujillo, Peru") +
        '<div class="summary-line"><span>Total estimado</span><strong id="previewTotal">S/ 0,00</strong></div>' +
        '<p class="form-tip">El backend valida existencias y calcula el total. El stock se descuenta al crear el pedido.</p>';
    } else if (kind === "pago") {
      html = '<p class="form-tip">Pago ficticio: no se realizará ningún cobro real.</p>' +
        '<div class="form-grid">' + field("Método","metodo","text","transferencia",true) +
        field("Referencia de prueba","transaccion_id","text","TRX-DEMO-002",true) + '</div>';
    } else if (kind === "envio") {
      const pedido = state.selectedOrder || {};
      html = field("Dirección","direccion","text",pedido.envio?.direccion || "Trujillo, Peru",true) +
        '<div class="form-grid">' + field("Courier","courier","text","Courier Demo",true) +
        field("Código de seguimiento","tracking","text","ENV-DEMO-002",true) + '</div>';
    } else if (kind === "estado") {
      const actual = state.selectedOrder?.estado_actual;
      const next = estados[estados.indexOf(actual) + 1];
      html = '<p class="form-tip">Transición permitida: ' + clean(actual) +
        ' → ' + clean(next) + '</p><input name="estado" value="' +
        clean(next) + '" readonly required>';
    }

    $("#dialogFields").innerHTML = html;
    $("#editDialog").showModal();
    if (kind === "pedido") {
      addItemRow();
      updateTotalPreview();
    }
  }

  async function saveForm(event) {
    event.preventDefault();
    const ctx = state.modal;
    if (!ctx) return;
    const form = new FormData($("#editForm"));
    const save = $("#saveButton");
    save.disabled = true;
    save.textContent = "Guardando...";
    try {
      let path, method, payload;
      if (ctx.kind === "cliente") {
        path = "/clientes" + (ctx.id ? "/" + encodeURIComponent(ctx.id) : "");
        method = ctx.id ? "PUT" : "POST";
        payload = {
          nombre: String(form.get("nombre") || "").trim(),
          email: String(form.get("email") || "").trim(),
          telefono: String(form.get("telefono") || ""),
          direccion: String(form.get("direccion") || ""),
          activo: $("#editForm [name=activo]").checked
        };
      } else if (ctx.kind === "producto") {
        path = "/productos" + (ctx.id ? "/" + encodeURIComponent(ctx.id) : "");
        method = ctx.id ? "PUT" : "POST";
        payload = {
          nombre: String(form.get("nombre") || "").trim(),
          categoria: String(form.get("categoria") || "General"),
          descripcion: String(form.get("descripcion") || ""),
          precio: Number(form.get("precio")),
          stock: Number(form.get("stock")),
          moneda: "PEN", activo: $("#editForm [name=activo]").checked
        };
        if (ctx.id) payload.version = ctx.version;
      } else if (ctx.kind === "pedido") {
        const items = $$(".item-row").map(row => ({
          producto_id: row.querySelector(".item-product").value,
          cantidad: Number(row.querySelector(".item-quantity").value)
        }));
        if (!items.length || items.some(item => !item.producto_id || !item.cantidad || item.cantidad < 1)) {
          throw new Error("Debes seleccionar productos y cantidades válidas.");
        }
        path = "/pedidos"; method = "POST";
        payload = {
          cliente_id: String(form.get("cliente_id") || ""),
          items: items,
          direccion_envio: String(form.get("direccion_envio") || "")
        };
      } else {
        path = "/pedidos/" + encodeURIComponent(ctx.id) + "/" + ctx.kind;
        method = "PATCH";
        if (ctx.kind === "pago")
          payload = {metodo:String(form.get("metodo") || ""),transaccion_id:String(form.get("transaccion_id") || "")};
        else if (ctx.kind === "envio")
          payload = {direccion:String(form.get("direccion") || ""),courier:String(form.get("courier") || ""),tracking:String(form.get("tracking") || "")};
        else payload = {estado:String(form.get("estado") || "")};
      }
      const result = await request(path, {method, body:JSON.stringify(payload)});
      $("#editDialog").close();
      const isOrder = ["pedido","pago","envio","estado"].includes(ctx.kind);
      message((ctx.kind === "pedido" ? "Pedido " + result.pedido_id + " creado" : "Cambios guardados correctamente") + ".");
      if (isOrder) {
        const refresh = [loadOrders(), loadSummary()];
        if (ctx.kind === "pedido") refresh.push(loadProducts());
        await Promise.all(refresh);
        if (ctx.kind !== "pedido") await openDetail(ctx.id);
      } else {
        await (ctx.kind === "cliente" ? loadClients() : loadProducts());
      }
    } catch (error) {
      if (ctx.kind === "producto" && ctx.id && error.status === 409) {
        // No reemplazar la versión de un formulario antiguo ni reenviar sus datos.
        $("#editDialog").close();
        try {
          await loadProducts();
          message(error.message + ". Abre nuevamente el formulario para editar.", true);
        } catch (refreshError) {
          message(error.message + ". No se pudo actualizar la lista; recarga la página.", true);
        }
      } else {
        message(error.message, true);
      }
    } finally {
      save.disabled = false;
      save.textContent = "Guardar";
    }
  }

  async function openDetail(id) {
    try {
      const p = await request("/pedidos/" + encodeURIComponent(id));
      state.selectedOrder = p;
      $("#detailTitle").textContent = "Pedido " + id;
      const items = (p.items || []).map(x => '<div><span>' + clean(x.nombre) + ' × ' +
        number(x.cantidad) + '</span><strong>' + money(x.subtotal) + '</strong></div>').join("");
      const history = (p.historial_estados || []).map(x => '<li><strong>' +
        clean(x.estado) + '</strong><small>' + date(x.fecha) + '</small></li>').join("");
      $("#detailContent").innerHTML =
        '<div class="summary-line"><span>Cliente</span><strong>' + clean(p.cliente_resumen?.nombre || p.cliente_id) + '</strong></div>' +
        '<div class="summary-line"><span>Estado actual</span>' + pill(p.estado_actual) + '</div>' +
        '<div class="summary-line"><span>Fecha de creación</span><strong>' + date(p.fecha_creacion) + '</strong></div>' +
        '<h3 class="detail-heading">Productos</h3><div class="detail-items">' + items + '</div>' +
        '<div class="summary-line"><span>Total del pedido</span><strong>' + money(p.total) + '</strong></div>' +
        '<h3 class="detail-heading">Pago simulado</h3>' +
        '<div class="summary-line"><span>Método / Estado</span><strong>' +
        clean(p.pago?.metodo || "Sin registrar") + ' / ' + clean(p.pago?.estado || "pendiente") + '</strong></div>' +
        '<h3 class="detail-heading">Información de envío</h3>' +
        '<div class="summary-line"><span>Dirección</span><strong>' + clean(p.envio?.direccion || "—") + '</strong></div>' +
        '<div class="summary-line"><span>Courier / Tracking</span><strong>' +
        clean(p.envio?.courier || "—") + ' / ' + clean(p.envio?.tracking || "—") + '</strong></div>' +
        '<h3 class="detail-heading">Historial de estados</h3><ol class="timeline">' + history + '</ol>';
      let actions = '<button class="btn btn-plain" type="button" data-close="detailDialog">Cerrar</button>';
      if (p.estado_actual === "pendiente")
        actions += '<button class="btn btn-primary" type="button" data-order-action="pago">Registrar pago</button>';
      if (p.estado_actual === "pagado")
        actions += '<button class="btn btn-primary" type="button" data-order-action="estado">Marcar preparado</button>';
      if (p.estado_actual === "preparado" || p.estado_actual === "enviado")
        actions += '<button class="btn btn-plain" type="button" data-order-action="envio">Datos de envío</button>';
      if (p.estado_actual === "preparado" || p.estado_actual === "enviado")
        actions += '<button class="btn btn-primary" type="button" data-order-action="estado">' +
          (p.estado_actual === "preparado" ? "Marcar enviado" : "Marcar entregado") + '</button>';
      $("#detailActions").innerHTML = actions;
      if (!$("#detailDialog").open) $("#detailDialog").showModal();
    } catch (error) { message(error.message, true); }
  }

  async function removeEntity(kind, id) {
    if (["CLI-001","PROD-001","PROD-002"].includes(id)) {
      message("Se protegieron los documentos originales de demostración. Utiliza documentos de prueba.", true);
      return;
    }
    const plural = kind === "cliente" ? "clientes" : "productos";
    let path = "/" + plural + "/" + encodeURIComponent(id);
    if (kind === "producto") {
      const record = state.productos.find(p => p.producto_id === id);
      if (!record || !Number.isSafeInteger(record.version) || record.version < 0) {
        message("No se conoce la versión del producto. Actualiza la lista antes de eliminar.", true);
        return;
      }
      path += "?version=" + encodeURIComponent(record.version);
    }
    if (!window.confirm("¿Eliminar " + id + "? Esta acción no elimina pedidos históricos asociados.")) return;
    try {
      await request(path, {method:"DELETE"});
      await (kind === "cliente" ? loadClients() : loadProducts());
      message("Documento " + id + " eliminado.");
    } catch (error) {
      if (kind === "producto" && error.status === 409) {
        try {
          await loadProducts();
          message(error.message + ". Revisa los datos antes de eliminar.", true);
        } catch (refreshError) {
          message(error.message + ". No se pudo actualizar la lista; recarga la página.", true);
        }
      } else {
        message(error.message, true);
      }
    }
  }

  document.addEventListener("click", async function (event) {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.dataset.view) { show(target.dataset.view); return; }
    if (target.dataset.close) { document.getElementById(target.dataset.close).close(); return; }
    if (target.dataset.page) {
      const name = target.dataset.page;
      const page = state.pagination[name];
      const step = Number(target.dataset.step);
      if (!page || page.busy || (step === 1 && !page.more) || (step === -1 && page.offset === 0)) return;
      try { await loadPage(name, Math.max(0, page.offset + step * PAGE_SIZE)); }
      catch (error) { message(error.message, true); }
      return;
    }
    if (target.dataset.open === "pedido") { await openOrderForm(target); return; }
    if (target.dataset.open) { openForm(target.dataset.open); return; }
    if (target.dataset.edit) { openForm(target.dataset.edit, target.dataset.id); return; }
    if (target.dataset.delete) { await removeEntity(target.dataset.delete, target.dataset.id); return; }
    if (target.dataset.detail) { await openDetail(target.dataset.detail); return; }
    if (target.dataset.orderAction) {
      const type = target.dataset.orderAction;
      const id = state.selectedOrder?.pedido_id;
      $("#detailDialog").close();
      openForm(type, id);
      return;
    }
    if (target.id === "addItemButton") { addItemRow(); updateTotalPreview(); return; }
    if (target.hasAttribute("data-remove-item")) {
      target.closest(".item-row").remove();
      updateTotalPreview();
    }
  });

  $("#dialogFields").addEventListener("input", updateTotalPreview);
  $("#dialogFields").addEventListener("change", updateTotalPreview);
  $("#editForm").addEventListener("submit", saveForm);
  $("#orderFilters").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await loadPage("pedidos", 0, orderFilterParams()); } catch (error) { message(error.message, true); }
  });
  $("#clearFilters").addEventListener("click", async () => {
    $("#orderFilters").reset();
    try { await loadPage("pedidos", 0, orderFilterParams()); } catch (error) { message(error.message, true); }
  });
  $("#refreshBtn").addEventListener("click", loadAll);

  renderSummary();
  renderOrders();
  renderClients();
  renderProducts();
  for (const name of Object.keys(state.pagination)) renderPagination(name);
  loadAll();
})();
