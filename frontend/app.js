"use strict";

/* CommerceFlow: interfaz estática conectada al backend FastAPI local. */
(function () {
  const API = "http://127.0.0.1:8000";
  const state = {
    clientes: [], productos: [], pedidos: [], estados: {},
    modal: null, selectedOrder: null, toastTimer: null, saving: false, refreshing: false, summarySeq: 0, recentSearches: [], detailSeq: 0, view: "dashboard",
    catalogClientes: [], catalogProductos: [], openingOrder: false, catalogToken: 0, catalogMap: new Map(),
    catalogController: null, summaryAt: 0, summaryLoaded: false, recentLoaded: false, summaryJob: null, detailController: null, deleting: new Set(),
    pagination: Object.fromEntries(["clientes", "productos", "pedidos"].map(name =>
      [name, {offset: 0, size: 20, more: false, busy: false, sequence: 0, filters: "", loaded: false, at: 0, job: null, key: "", controller: null, failed: null, pending: null}]))
  };
  const ICONS = {"pay": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"3\"/><path d=\"M3 10h18M7 15h4\"/></svg>", "pack": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m12 3 9 5v8l-9 5-9-5V8l9-5ZM3 8l9 5 9-5m-9 5v8M7.5 5.5l9 5\"/></svg>", "ship": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 6h11v11H3zM14 10h4l3 4v3h-7\"/><circle cx=\"7\" cy=\"18\" r=\"2\"/><circle cx=\"18\" cy=\"18\" r=\"2\"/></svg>", "pin": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/></svg>", "done": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12 3 3 5-6\"/></svg>", "search": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 5 5\"/></svg>", "filter": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 7h16M7 12h10M10 17h4\"/><circle cx=\"8\" cy=\"7\" r=\"2\" fill=\"white\"/><circle cx=\"15\" cy=\"12\" r=\"2\" fill=\"white\"/></svg>", "arrow": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 6 6 6-6 6\"/></svg>", "copy": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"8\" y=\"8\" width=\"12\" height=\"12\" rx=\"2\"/><path d=\"M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3\"/></svg>", "activity": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 12h4l3-7 4 14 3-7h4\"/></svg>", "check": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m5 12 4 4L19 6\"/></svg>", "download": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4\"/></svg>", "plus": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 5v14M5 12h14\"/></svg>", "grid": "<svg class=\"ui-icon\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/></svg>"};
  const FRESH_MS = 15000;
  const ORDER_PREFS_KEY = "cf.pedidos.preferences.v1";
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
  // Reutilizar formateadores: no construir Intl por cada celda.
  const amounts = Object.fromEntries(["PEN","USD","EUR"].map(currency => [currency,new Intl.NumberFormat("es-PE",{style:"currency",currency,maximumFractionDigits:2})]));
  const numberFormat = new Intl.NumberFormat("es-PE");
  const percentFormat = new Intl.NumberFormat("es-PE",{maximumFractionDigits:1,minimumFractionDigits:1});
  const dateFormat = new Intl.DateTimeFormat("es-PE",{year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"America/Lima"});
  const timeFormat = new Intl.DateTimeFormat("es-PE",{hour:"2-digit",minute:"2-digit",timeZone:"America/Lima"});
  const money = (value,currency="PEN") => (amounts[currency] || amounts.PEN).format(Number(value||0));
  const number = value => numberFormat.format(Number(value||0));
  const date = value => {if(!value)return "—"; const d=new Date(value);return Number.isNaN(d.getTime())?clean(value):dateFormat.format(d);};
  const pill = (value) =>
    '<span class="pill ' + clean(value || "inactivo") + '">' + clean(value || "Sin estado") + '</span>';

  function message(text, error) {
    if (error && $("#editDialog").open) {
      const el = $("#formError"); el.textContent = text; el.hidden = false; el.focus(); return;
    }
    const toast = $("#toast");
    toast.textContent = text;
    toast.classList.toggle("error", !!error);
    toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
  }

  async function request(path, options) {
    let response, data;
    const write = options && options.method && options.method !== "GET";
    const controller = new AbortController();
    const external = options?.signal;
    const abort = () => controller.abort();
    if(external?.aborted) abort(); else external?.addEventListener("abort",abort,{once:true});
    const timer = setTimeout(abort, write ? 45000 : 15000);
    try {
      response = await fetch(API + path, Object.assign(write ? {headers:{"Content-Type":"application/json"}} : {}, options || {}, {signal:controller.signal}));
      data = await response.json();
    } catch (error) {
      if (external?.aborted) throw new DOMException("Consulta sustituida", "AbortError");
      const hint = error.name === "AbortError" ? "Tiempo de espera agotado." : "No se pudo obtener una respuesta válida de la API.";
      const failure=new Error(hint + (write ? " No se conoce el resultado del cambio; verifica los registros antes de volver a intentarlo." : " Comprueba la conexión y vuelve a intentar."));failure.ambiguous=!!write;throw failure;
    } finally { clearTimeout(timer); external?.removeEventListener("abort",abort); }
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
    el.innerHTML = '<span class="dot"></span> ' + (ok ? "Servicios disponibles" : "Servicios no disponibles");
  }

  function show(view) {
    if(view==="pedidos"&&state.view!==view){
      const page=state.pagination.pedidos;
      restoreFilterForm(new URLSearchParams(page.pending?.filters??page.filters));
      syncTabs(page.filters);
      renderFilterChips(page.filters);
    }
    state.view = view;
    $$(".page").forEach((page) => { page.hidden = page.dataset.panel !== view; });
    $$(".nav-item").forEach(button => { const active = button.dataset.view === view; button.classList.toggle("active", active); if(active) button.setAttribute("aria-current","page"); else button.removeAttribute("aria-current"); });
    $("#currentSection").textContent = labels[view] || "Panel general";
    window.scrollTo({top:0,behavior:"instant"});
  }

  function emptyRow(cols, text) {
    return '<tr><td colspan="' + cols + '" class="empty">' + clean(text) + '</td></tr>';
  }

  function orderRow(pedido) {
    return '<tr class="order-row" data-row-detail="'+clean(pedido.pedido_id)+'"><td class="primary-cell"><button type="button" class="record-link" data-detail="'+clean(pedido.pedido_id)+'">' + clean(pedido.pedido_id) + '</button>'+(String(pedido.pedido_id).startsWith("ORD-TEST-")?'<small class="synthetic-tag">Sintético</small>':'')+'</td>' +
      '<td>' + clean(pedido.cliente_id) + '</td>' +
      '<td class="muted">' + date(pedido.fecha_creacion) + '</td>' +
      '<td class="numeric"><strong>' + money(pedido.total, pedido.moneda) + '</strong></td>' +
      '<td>' + pill(pedido.estado_actual) + '</td>' +
      '<td class="actions order-actions"><button type="button" class="row-action" data-copy="'+clean(pedido.pedido_id)+'" aria-label="Copiar ID '+clean(pedido.pedido_id)+'" title="Copiar ID">'+ICONS.copy+'</button><button type="button" class="row-action" data-detail="' + clean(pedido.pedido_id) + '" title="Ver detalle" aria-label="Ver detalle '+clean(pedido.pedido_id)+'">'+ICONS.arrow+'</button></td></tr>';
  }

  function renderOrders() {
    const rows = state.pedidos.map(orderRow);
    $("#allOrders").innerHTML = rows.length ? rows.join("") : emptyRow(6, "No hay pedidos con esos filtros.");

  }

  function initials(name) { return String(name||"?").trim().split(/\s+/).slice(0,2).map(w=>w.charAt(0)).join("").toLocaleUpperCase("es")||"?"; }
  function renderClients() {
    $("#clientRows").innerHTML = state.clientes.length ? state.clientes.map((c) =>
      '<tr><td><div class="entity-cell"><span class="entity-mark client-mark" aria-hidden="true">'+clean(initials(c.nombre))+'</span><strong>' + clean(c.nombre) + '</strong></div></td>' +
      '<td class="primary-cell">' + clean(c.cliente_id) + '</td>' +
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
      '<tr><td><div class="entity-cell"><span class="entity-mark product-mark" aria-hidden="true">'+ICONS.pack+'</span><div><strong>' + clean(p.nombre) + '</strong><br><span class="muted">' +
      clean(p.categoria || "General") + '</span></div></div></td><td class="primary-cell">' + clean(p.producto_id) + '</td>' +
      '<td class="numeric">' + money(p.precio, p.moneda) + '</td><td class="numeric"><span class="stock '+(p.stock===0?'stock-out':p.stock<=5?'stock-low':'')+'">' + number(p.stock) + ' u.</span>'+(p.stock===0?' <small>Agotado</small>':p.stock<=5?' <small>Stock bajo</small>':'')+'</td>' +
      '<td>' + pill(p.activo ? "activo" : "inactivo") + '</td>' +
      '<td class="actions"><button type="button" class="btn btn-plain btn-small" data-edit="producto" data-id="' +
      clean(p.producto_id) + '">Editar</button> ' +
      '<button type="button" class="btn btn-danger btn-small" data-delete="producto" data-id="' +
      clean(p.producto_id) + '">Eliminar</button></td></tr>'
    ).join("") : emptyRow(6, "Todavía no hay productos.");
  }

  function renderSummary() {
    const count = (name) => {
      const n = Number(state.estados[name] || 0);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };
    const total = estados.reduce((acc, name) => acc + count(name), 0);
    const percent = n => total ? 100 * n / total : 0;
    const ratio = n => percentFormat.format(percent(n)) + "%";
    const colors = ["#bb730c", "#2765d3", "#596ac0", "#8056bc", "#087f60"];
    const names = ["Pendiente", "Pagado", "Preparado", "Enviado", "Entregado"];
    $("#metricTotal").textContent = number(total);
    $("#metricOpen").textContent = number(total-count("entregado"));
    $("#metricPendientes").textContent = number(count("pendiente"));
    $("#metricEnviados").textContent = number(count("enviado"));
    $("#metricEntregados").textContent = number(count("entregado"));
    $("#shareTotal").textContent = "5 estados";
    $("#sharePendientes").textContent = ratio(count("pendiente"));
    $("#shareEnviados").textContent = ratio(count("enviado"));
    $("#shareEntregados").textContent = ratio(count("entregado"));
    $$('[data-metric-bar]').forEach(el=>{el.style.width=percent(count(el.dataset.metricBar))+'%';});
    $$('[data-queue-bar]').forEach(el=>{el.style.width=percent(count(el.dataset.queueBar))+'%';});
    const legend = estados.map((estado, i) => {
      const n = count(estado);
      $("#stage" + i).textContent = number(n);
      return '<button type="button" class="legend-row" data-state-filter="'+estado+'" aria-label="Ver pedidos: '+names[i]+' · '+number(n)+'"><span class="legend-dot" style="background:' + colors[i] + '"></span>' +
        '<span class="legend-name">' + names[i] + '</span><strong>' + number(n) + '</strong><span class="legend-percent">' + ratio(n) + '</span>'+ICONS.arrow+'</button>';
    }).join("");
    // El gráfico representa únicamente los conteos del resumen existente.
    // Cada arco usa la misma proporción que su entrada en la leyenda.
    let offset = 0;
    const nonzero = estados.filter(estado => count(estado) > 0).length;
    const arcs = estados.map((estado, i) => {
      const share = percent(count(estado));
      const start = offset;
      offset += share;
      if (!share) return "";
      // Separación pequeña y adaptativa: no elimina categorías pequeñas.
      const gap = nonzero > 1 ? Math.min(0.65, share * 0.14) : 0;
      const length = share - gap;
      return `<circle class="ring-arc" data-ring-state="${estado}" cx="120" cy="120" r="98" pathLength="100"
        stroke="${colors[i]}" stroke-dasharray="${length} ${100-length}"
        stroke-dashoffset="${-(start+gap/2)}"><title>${names[i]}: ${number(count(estado))} (${ratio(count(estado))})</title></circle>`;
    }).join("");
    $("#stateChart").innerHTML = `<div class="ring-visual" aria-hidden="true">
      <svg class="ring-svg" viewBox="0 0 240 240" width="240" height="240" focusable="false">
        <circle class="ring-track" cx="120" cy="120" r="98"/>
        <g transform="rotate(-90 120 120)">${arcs}</g>
      </svg><div class="ring-center"><span>Total de pedidos</span><strong>${number(total)}</strong><small>${total ? "5 estados" : "Sin pedidos"}</small></div>
      </div><div class="chart-legend" role="group" aria-label="Distribución de ${number(total)} pedidos por estado">${legend}</div>`;
    $("#summaryStamp").textContent = "Última carga: " + timeFormat.format(new Date());
  }

  const renderPage = {clientes: renderClients, productos: renderProducts, pedidos: renderOrders};

  function renderPagination(name) {
    const page = state.pagination[name];
    const nav = $("#pagination-" + name);
    nav.querySelector("[data-page-label]").textContent = "Página " +
      (Math.floor(page.offset / page.size) + 1) + " · " +
      (state[name].length ? "Registros " + (page.offset + 1) + "–" + (page.offset + state[name].length) : "Sin registros");
    nav.querySelector('[data-step="-1"]').disabled = page.busy || !!page.failed || page.offset === 0;
    nav.querySelector('[data-step="1"]').disabled = page.busy || !!page.failed || !page.more;
    nav.setAttribute("aria-busy", String(page.busy));
    const select=nav.querySelector("[data-page-size]");select.value=String(page.failed?.size??page.size);select.disabled=page.busy;
    $("[data-export="+name+"]").disabled=page.busy||!!page.failed||!page.loaded||!state[name].length;
  }

  function skeletonRows(count=5) {
    return Array.from({length:count},()=>'<tr class="skeleton-row" aria-hidden="true">'+Array.from({length:6},()=>'<td><span class="skeleton"></span></td>').join('')+'</tr>').join("")+'<tr class="sr-only"><td colspan="6">Cargando registros</td></tr>';
  }
  function syncTabs(filters) {
    const selected=new URLSearchParams(filters).get("estado")||"";
    $$("[data-filter-tab]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.filterTab===selected)));
  }
  function loadPage(name, offset=state.pagination[name].offset, filters=state.pagination[name].filters, fresh=false, size=state.pagination[name].size) {
    const page=state.pagination[name], key=offset+"|"+size+"|"+filters;
    if(page.job && page.key===key) return page.job;
    if(fresh && page.loaded && !page.failed && page.offset===offset && page.size===size && page.filters===filters && Date.now()-page.at<FRESH_MS) return Promise.resolve();
    page.controller?.abort();
    const controller=new AbortController(); page.controller=controller;
    const seq=++page.sequence; page.key=key; page.busy=true;
    page.pending={offset,filters,size};
    const body=$("#"+{clientes:"clientRows",productos:"productRows",pedidos:"allOrders"}[name]);
    const status=$("#listStatus-"+name);
    body.setAttribute("aria-busy","true");
    status.textContent=page.loaded?"Actualizando · se muestran los datos anteriores":"Cargando registros…";
    if(!page.loaded)body.innerHTML=skeletonRows();
    renderPagination(name);
    const job=(async()=>{
      try {
        let rows;
        do {
          const params=new URLSearchParams(filters);params.set("limite",String(Math.min(100,size+1)));params.set("desplazamiento",String(offset));
          rows=await request("/"+name+"?"+params,{signal:controller.signal});
          if(seq!==page.sequence)return;
          if(!Array.isArray(rows))throw new Error("La API no devolvió una lista válida.");
          if(rows.length||offset===0)break;
          offset=Math.max(0,offset-size);
        }while(true);
        let more=rows.length>size;
        if(size===100&&rows.length===100){
          const probe=new URLSearchParams(filters);probe.set("limite","1");probe.set("desplazamiento",String(offset+size));
          const extra=await request("/"+name+"?"+probe,{signal:controller.signal});
          if(seq!==page.sequence)return;
          if(!Array.isArray(extra))throw new Error("Respuesta de paginación inválida.");
          more=extra.length>0;
        }
        const next=rows.slice(0,size), changed=!page.loaded||JSON.stringify(next)!==JSON.stringify(state[name]);
        state[name]=next;page.offset=offset;page.size=size;page.more=more;page.filters=filters;page.loaded=true;page.at=Date.now();page.failed=null;
        if(changed)renderPage[name]();
        status.textContent=state[name].length+" registros en esta página · actualizado";
        if(name==="pedidos"){
          saveOrderPreferences();
          syncTabs(filters);renderFilterChips(filters);
        }
      }catch(error){
        if(seq!==page.sequence||controller.signal.aborted)return;
        page.failed={offset,filters,size};page.at=0;
        if(!page.loaded)body.innerHTML=emptyRow(6,"No se pudieron cargar los registros.");
        status.textContent=page.loaded?"No se pudo actualizar · datos anteriores":"No se pudieron cargar los registros";
        const retry=document.createElement("button");retry.type="button";retry.className="inline-retry";retry.dataset.retry=name;retry.textContent="Reintentar";status.append(" · ",retry);
        throw error;
      }finally{
        if(seq===page.sequence){body.removeAttribute("aria-busy");page.busy=false;page.job=null;page.pending=null;renderPagination(name);}
      }
    })();page.job=job;return job;
  }
  // Al volver a un módulo, reutilizar la consulta en curso en vez de sustituirla.
  function loadNavigation(name){
    if(name==="dashboard")return loadSummary(true);
    const page=state.pagination[name], selection=page.pending??page;
    return loadPage(name,selection.offset,selection.filters,true,selection.size);
  }
  const loadClients=()=>loadPage("clientes");
  const loadProducts=()=>loadPage("productos");
  const loadOrders=()=>loadPage("pedidos");
  function loadSummary(fresh=false){
    if(state.summaryJob)return state.summaryJob;
    if(fresh&&Date.now()-state.summaryAt<FRESH_MS)return Promise.resolve();
    const epoch=state.summarySeq;
    const chart=$("#stateChart"),recent=$("#recentOrders"),stamp=$("#summaryStamp"),recentStatus=$("#recentStatus");
    stamp.textContent=state.summaryLoaded?"Actualizando · datos anteriores":"Cargando estadísticas…";
    chart.setAttribute("aria-busy","true");recent.setAttribute("aria-busy","true");
    if(!state.summaryLoaded){chart.innerHTML='<div class="chart-skeleton" aria-hidden="true"><span class="skeleton"></span><span class="skeleton"></span></div>';$(".metrics").classList.add("is-loading");}
    if(!state.recentLoaded)recent.innerHTML=skeletonRows(6);
    recentStatus.hidden=false;recentStatus.textContent="Actualizando pedidos…";
    const summary=request("/dashboard/resumen").then(data=>{
      if(epoch!==state.summarySeq)return;
      const next=data.pedidos_por_estado||{};if(!state.summaryLoaded||estados.some(k=>next[k]!==state.estados[k])){state.estados=next;renderSummary();}else stamp.textContent="Última carga: "+timeFormat.format(new Date());state.summaryLoaded=true;
    }).catch(error=>{
      stamp.textContent=state.summaryLoaded?"No actualizado · datos anteriores":"Estadísticas no disponibles";
      if(!state.summaryLoaded)chart.innerHTML='<div class="empty">Estadísticas no disponibles. <button class="inline-retry" type="button" data-retry="dashboard">Reintentar</button></div>';
      throw error;
    }).finally(()=>{chart.removeAttribute("aria-busy");$(".metrics").classList.remove("is-loading");});
    const orders=request("/pedidos?limite=6&desplazamiento=0").then(rows=>{
      if(epoch!==state.summarySeq)return;
      if(!Array.isArray(rows))throw new Error("Respuesta de pedidos inválida.");
      const html=rows.length?rows.map(orderRow).join(""):emptyRow(6,"No hay pedidos recientes.");
      if(!state.recentLoaded||state.recentSignature!==html){recent.innerHTML=html;state.recentSignature=html;}
      state.recentLoaded=true;recentStatus.hidden=true;
    }).catch(error=>{
      if(!state.recentLoaded)recent.innerHTML=emptyRow(6,"No se pudieron cargar los pedidos recientes.");
      recentStatus.textContent=state.recentLoaded?"No actualizado · datos anteriores":"No se pudieron cargar los pedidos";throw error;
    }).finally(()=>recent.removeAttribute("aria-busy"));
    state.summaryJob=Promise.allSettled([summary,orders]).then(results=>{
      if(results.some(r=>r.status==="rejected")){state.summaryAt=0;throw new Error("No se pudo actualizar todo el resumen.");}
      if(epoch===state.summarySeq)state.summaryAt=Date.now();
    }).finally(()=>{state.summaryJob=null;});return state.summaryJob;
  }

  function orderFilterParams() {
    const form = new FormData($("#orderFilters"));
    const params = new URLSearchParams();
    for (const key of ["cliente_id", "estado", "fecha_desde", "fecha_hasta"]) {
      const value = String(form.get(key) || "").trim();
      if (!value) continue;
      if (key === "fecha_desde" || key === "fecha_hasta") {
        const hour = key === "fecha_desde" ? "T00:00:00" : "T23:59:59.999";
        params.set(key, value + hour + "-05:00");
      } else {
        params.set(key, value);
      }
    }
    return params.toString();
  }
  async function loadAll() {
    if (state.refreshing) return;
    state.refreshing = true;
    const btn = $("#refreshBtn"); btn.disabled = true; btn.setAttribute("aria-busy","true");
    $("#connectionStatus").className = "connection"; $("#connectionStatus").textContent = "Comprobando…";
    try {
      const pendingFilter=state.pagination[state.view]?.pending??state.pagination[state.view]?.failed;
      const jobs = state.view === "dashboard" ? [loadSummary()] : [loadPage(state.view,pendingFilter?.offset,pendingFilter?.filters,false,pendingFilter?.size)];
      const healthJob=request("/salud").then(()=>setConnection(true),error=>{setConnection(false);throw error;});
      const [health, ...results] = await Promise.allSettled([healthJob, ...jobs]);
      const failed = results.find(r => r.status === "rejected");
      if (failed) message(failed.reason.message, true);
      else if (health.status === "rejected") message(health.reason.message, true);
    } finally {state.refreshing=false; btn.disabled=false; btn.removeAttribute("aria-busy");}
  }

  // El selector de pedidos no depende de la página visible del catálogo.
  async function loadCatalog(name, signal) {
    const records = new Map();
    const id = name === "clientes" ? "cliente_id" : "producto_id";
    for (let offset = 0; ; offset += 100) {
      const rows = await request("/" + name + "?limite=100&desplazamiento=" + offset,{signal});
      for (const row of rows) records.set(row[id], row);
      if (rows.length < 100) return [...records.values()];
    }
  }
  async function openOrderForm(button) {
    if (state.openingOrder || state.saving || $("#editDialog").open) return;
    state.openingOrder = true;
    $("#editDialog").dataset.kind="pedido";
    const token=++state.catalogToken;
    const controller=new AbortController();state.catalogController=controller;
    $("#dialogTitle").textContent="Crear nuevo pedido";$("#formError").hidden=true;
    $("#dialogFields").innerHTML='<div class="form-skeleton" role="status">Preparando catálogo…<span class="skeleton"></span><span class="skeleton"></span><span class="skeleton"></span></div>';
    state.modal=null;$("#saveButton").disabled=true;$("#editDialog").showModal();
    button.disabled = true; button.setAttribute("aria-busy","true");
    try {
      [state.catalogClientes, state.catalogProductos] = await Promise.all([
        loadCatalog("clientes",controller.signal), loadCatalog("productos",controller.signal)
      ]);
      state.catalogMap=new Map(state.catalogProductos.map(p=>[p.producto_id,p]));
      if(token===state.catalogToken&&$("#editDialog").open){$("#editDialog").close();openForm("pedido");}
    } catch (error) {
      if(token===state.catalogToken&&$("#editDialog").open){$("#dialogFields").textContent="No se pudo preparar el catálogo. Cierra y vuelve a intentar.";message(error.message,true);}
    } finally {
      state.openingOrder = false;
      button.disabled = false; button.removeAttribute("aria-busy");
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

  function matchesCatalog(record, term, id) {
    const key=String(term||"").trim().toLocaleLowerCase("es");
    return !key || (String(record.nombre||"")+" "+String(record[id]||"")).toLocaleLowerCase("es").includes(key);
  }
  function clientOptions(selected="",term="") {
    return '<option value="">Selecciona un cliente</option>'+state.catalogClientes.filter(c=>c.activo!==false&&(c.cliente_id===selected||matchesCatalog(c,term,"cliente_id"))).map(c=>'<option value="'+clean(c.cliente_id)+'" '+(c.cliente_id===selected?'selected':'')+'>'+clean(c.nombre)+' ('+clean(c.cliente_id)+')</option>').join("");
  }
  function optionsFor(selectValue,term="") {
    const opts = state.catalogProductos.filter(p => p.activo !== false && Number(p.stock) > 0 && (p.producto_id===selectValue || matchesCatalog(p,term,"producto_id")));
    return '<option value="">Selecciona un producto</option>' + opts.map(p =>
      '<option value="' + clean(p.producto_id) + '" ' +
      (selectValue === p.producto_id ? "selected" : "") + '>' +
      clean(p.nombre) + ' · ' + money(p.precio, p.moneda) + ' · ' + number(p.stock) + ' disponibles' + '</option>'
    ).join("");
  }
  function addItemRow() {
    const row = document.createElement("div");
    row.className = "item-row";
    row.innerHTML = '<input type="search" class="catalog-search product-search" placeholder="Buscar producto por nombre o ID" aria-label="Buscar producto en el catálogo">' + '<select class="item-product" required aria-label="Producto">' +
      optionsFor("") + '</select><input type="number" class="item-quantity" min="1" value="1" required aria-label="Cantidad">' +
      '<button class="icon-button" type="button" data-remove-item aria-label="Quitar producto">×</button><small class="item-hint" aria-live="polite"></small>';
    $("#itemsBox").appendChild(row);
  }
  function updateAddressHint() {
    const input=$("#editForm [name=direccion_envio]"), hint=$("#addressHint");
    if(!input || !hint || state.modal?.kind!=="pedido") return;
    const id=$("#editForm [name=cliente_id]")?.value || "";
    const client=state.catalogClientes.find(c=>c.cliente_id===id);
    const address=String(client?.direccion||"").trim();
    // Autocompletar solo al cambiar de cliente: no pisar ediciones manuales.
    if(state.modal.addressClientId!==id){
      input.value=address;
      state.modal.addressClientId=id;
    }
    input.placeholder=address||"Añadir una dirección de envío";
    const value=input.value.trim();
    const text=value ? (value===address ? "Dirección registrada del cliente. Puedes editarla." : "Se utilizará esta dirección para el pedido.") : address ? "Si dejas el campo vacío, se usará la dirección registrada del cliente." : client ? "Este cliente no tiene dirección registrada. Podrás completarla antes del despacho." : "Selecciona un cliente para comprobar su dirección. Podrás completarla antes del despacho.";
    if(hint.textContent!==text)hint.textContent=text;
  }
  function shippingMissing(p) {
    return [["direccion","dirección"],["courier","courier"],["tracking","código de seguimiento"]].filter(([key])=>String(p?.envio?.[key]||"").trim().length<2).map(([,label])=>label);
  }
  function updateTotalPreview() {
    const el = $("#previewTotal"); if (!el) return true;
    updateAddressHint();
    const rows = $$(".item-row"), amounts = new Map(), currencies = new Set(); let total=0, valid=rows.length>0&&!!$("#editForm [name=cliente_id]")?.value;
    for (const row of rows) {const id=row.querySelector(".item-product").value, q=Number(row.querySelector(".item-quantity").value); amounts.set(id,(amounts.get(id)||0)+q);}
    for (const row of rows) {
      const select=row.querySelector(".item-product"), quantity=row.querySelector(".item-quantity"), p=state.catalogMap.get(select.value), hint=row.querySelector(".item-hint");
      quantity.setCustomValidity(""); quantity.removeAttribute("aria-invalid"); hint.classList.remove("invalid");
      if(!p){hint.textContent="Selecciona un producto";valid=false;continue;}
      const q=Number(quantity.value), over=amounts.get(p.producto_id)>Number(p.stock);
      currencies.add(p.moneda||"PEN"); total+=Number(p.precio)*q;
      const error=over?"La cantidad acumulada supera el stock disponible ("+p.stock+").":(!Number.isSafeInteger(q)||q<1?"Introduce una cantidad entera positiva.":"");
      hint.textContent=error||("Disponible: "+number(p.stock)+" · Subtotal: "+money(Number(p.precio)*q,p.moneda));
      if(error){valid=false; quantity.setCustomValidity(error); quantity.setAttribute("aria-invalid","true"); hint.classList.add("invalid");}
    }
    if(currencies.size>1){el.textContent="Monedas incompatibles";valid=false;} else el.textContent=money(total,[...currencies][0]||"PEN");
    $("#saveButton").disabled=state.saving||!!state.modal?.ambiguous||!valid; return valid;
  }

  function openForm(kind, id) {
    if (state.saving || $("#editDialog").open) return;
    $("#formError").hidden = true;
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
    $("#editDialog").dataset.kind=kind;
    $("#dialogTitle").textContent =
      (kind === "cliente" ? (id ? "Editar cliente" : "Nuevo cliente") :
        kind === "producto" ? (id ? "Editar producto" : "Nuevo producto") :
          kind === "pedido" ? "Crear nuevo pedido" :
            kind === "pago" ? "Registrar pago simulado" :
              kind === "envio" ? "Registrar información de envío" : "Cambiar estado");
    $("#saveButton").disabled = false;
    $("#saveButton").textContent = kind === "pedido" ? "Crear pedido" : "Guardar";
    let html = "";

    if (kind === "cliente") {
      html = '<div class="form-grid">' +
        field("Nombre","nombre","text",record?.nombre,true,'minlength="2" maxlength="120" autocomplete="name"') +
        field("Correo electrónico","email","email",record?.email,true,'maxlength="200" autocomplete="email"') +
        field("Teléfono","telefono","tel",record?.telefono,false,'maxlength="40" autocomplete="tel"') +
        field("Dirección","direccion","text",record?.direccion,false,'maxlength="300"') +
        '</div>' + checkbox("Cliente activo","activo",record ? record.activo : true);
    } else if (kind === "producto") {
      html = '<div class="form-grid">' +
        field("Nombre del producto","nombre","text",record?.nombre,true,'minlength="2" maxlength="150"') +
        field("Categoría","categoria","text",record?.categoria || "",false,'maxlength="100" placeholder="General"') +
        field("Descripción","descripcion","text",record?.descripcion,false,'maxlength="1000"') +
        field("Precio unitario","precio","number",record?.precio ?? "",true,'min="0" step="0.01"') +
        field("Stock","stock","number",record?.stock ?? "",true,'min="0" step="1"') +
        '<label class="field"><span>Moneda</span><select name="moneda">'+["PEN","USD","EUR"].map(m=>'<option'+(m===(record?.moneda||"PEN")?' selected':'')+'>'+m+'</option>').join("")+'</select></label>' +
        '</div>' + checkbox("Producto activo","activo",record ? record.activo : true);
    } else if (kind === "pedido") {
      html = '<div class="order-composer"><div class="composer-fields"><section class="composer-section"><h3><span class="composer-step">01</span> Cliente</h3><label class="field"><span>Buscar cliente</span><input class="catalog-search" id="clientSearch" type="search" placeholder="Nombre o identificador" autocomplete="off"></label>'+
        '<label class="field">Seleccionar cliente <select name="cliente_id" required>'+clientOptions()+'</select></label></section><section class="composer-section"><h3><span class="composer-step">02</span> Productos y cantidades</h3>' +
        '<div id="itemsBox"></div><button type="button" class="btn btn-plain" id="addItemButton">+ Añadir producto</button></section></div><aside class="composer-summary"><section class="composer-section"><h3><span class="composer-step">03</span> Entrega</h3>'+
        field("Dirección de envío (opcional)","direccion_envio","text","",false,'maxlength="300" aria-describedby="addressHint" placeholder="Dirección del cliente"') + '<p id="addressHint" class="field-help" aria-live="polite">Se usará la dirección registrada del cliente. Si falta, podrás añadirla antes del despacho.</p></section><section class="composer-total"><span>Resumen del pedido</span><div class="summary-line"><span>Total estimado</span><strong id="previewTotal">S/ 0,00</strong></div><p>El stock se descuenta al registrar el pedido. La API verifica existencias y total.</p></section><p class="composer-note">Operación de demostración · sin cobro real.</p></aside></div>';
    } else if (kind === "pago") {
      html = '<p class="form-tip">Pago ficticio: no se realizará ningún cobro real.</p>' +
        '<div class="form-grid">' + field("Método","metodo","text","transferencia",true) +
        field("Referencia de prueba","transaccion_id","text","",true,'placeholder="Ej. TRX-001"') + '</div>';
    } else if (kind === "envio") {
      const pedido = state.selectedOrder || {};
      html = field("Dirección de envío","direccion","text",pedido.envio?.direccion || "",true,'minlength="2" maxlength="300"') + '<p class="field-help">Completa estos datos antes de marcar el pedido como enviado.</p>' +
        '<div class="form-grid">' + field("Courier","courier","text",pedido.envio?.courier || "",true,'minlength="2" maxlength="120"') +
        field("Código de seguimiento","tracking","text",pedido.envio?.tracking || "",true,'minlength="2" maxlength="150"') + '</div>';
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
    state.modal.initial=formSnapshot();
    $("#dialogFields input:not([type=hidden]),#dialogFields select")?.focus({preventScroll:true});
    window.addEventListener("beforeunload",guardUnload);
  }

  async function saveForm(event) {
    event.preventDefault();
    const ctx = state.modal;
    if (!ctx || state.saving || ctx.ambiguous) return;
    if (ctx.kind === "pedido" && !updateTotalPreview()) return;
    $("#formError").hidden = true;
    const form = new FormData($("#editForm"));
    const save = $("#saveButton");
    state.saving = true;
    const controls = $$("#editDialog button, #dialogFields input, #dialogFields select").filter(el=>!el.disabled);
    controls.forEach(el=>el.disabled=true);
    save.textContent = "Guardando…"; $("#editForm").setAttribute("aria-busy","true");
    let committed = false;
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
          moneda: String(form.get("moneda") || "PEN"), activo: $("#editForm [name=activo]").checked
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
          direccion_envio: String(form.get("direccion_envio") || "").trim()
        };
      } else {
        path = "/pedidos/" + encodeURIComponent(ctx.id) + "/" + ctx.kind;
        method = "PATCH";
        if (ctx.kind === "pago")
          payload = {metodo:String(form.get("metodo") || ""),transaccion_id:String(form.get("transaccion_id") || "")};
        else if (ctx.kind === "envio")
          payload = {direccion:String(form.get("direccion") || "").trim(),courier:String(form.get("courier") || "").trim(),tracking:String(form.get("tracking") || "").trim()};
        else {
          payload = {estado:String(form.get("estado") || "")};
          if(payload.estado==="enviado"){
            const latest=await request("/pedidos/"+encodeURIComponent(ctx.id));
            if(latest.estado_actual!=="preparado")throw new Error("El estado del pedido cambió. Cierra y vuelve a abrir el detalle.");
            const missing=shippingMissing(latest);
            if(missing.length)throw new Error("Completa los datos de envío antes del despacho: "+missing.join(", ")+".");
          }
        }
      }
      const result = await request(path, {method, body:JSON.stringify(payload)});
      committed = true;
      $("#editDialog").close();
      const isOrder = ["pedido","pago","envio","estado"].includes(ctx.kind);
      message((ctx.kind === "pedido" ? "Pedido " + result.pedido_id + " creado" : "Cambios guardados correctamente") + ".");
      const affected=isOrder?["pedidos",...(ctx.kind==="pedido"?["productos"]:[])]:[ctx.kind==="cliente"?"clientes":"productos"];
      for(const name of affected)invalidatePage(name);
      if(isOrder){state.summarySeq++;state.summaryAt=0;$("#summaryStamp").textContent="Datos anteriores · pendientes de actualizar";$("#recentStatus").hidden=false;$("#recentStatus").textContent="Datos anteriores · pendientes de actualizar";}
      const pendingSummary=state.summaryJob;
      const refresh=state.view==="dashboard"&&isOrder?(pendingSummary?pendingSummary.catch(()=>{}).then(()=>{state.summaryAt=0;return loadSummary();}):loadSummary()):affected.includes(state.view)?loadPage(state.view):Promise.resolve();
      if(isOrder)await Promise.all([refresh,openDetail(ctx.kind==="pedido"?result.pedido_id:ctx.id)]);else await refresh;
    } catch (error) {
      if (committed) { message("Los cambios se guardaron. No se pudo actualizar la vista; usa Actualizar.",true); }
      else if (ctx.kind === "producto" && ctx.id && error.status === 409) {
        // No reemplazar la versión de un formulario antiguo ni reenviar sus datos.
        $("#editDialog").close();
        try {
          await loadProducts();
          message(error.message + ". Abre nuevamente el formulario para editar.", true);
        } catch (refreshError) {
          message(error.message + ". No se pudo actualizar la lista; recarga la página.", true);
        }
      } else {
        if(error.ambiguous)ctx.ambiguous=true;
        message(error.message, true);
      }
    } finally {
      state.saving=false; controls.forEach(el=>el.disabled=false); $("#editForm").removeAttribute("aria-busy");
      save.textContent = ctx.kind === "pedido" ? "Crear pedido" : "Guardar"; if($("#editDialog").open && ctx.kind === "pedido") updateTotalPreview();if(ctx.ambiguous)save.disabled=true;
    }
  }

  async function openDetail(id, remember=false) {
    const seq = ++state.detailSeq;
    state.detailController?.abort();const controller=new AbortController();state.detailController=controller;state.selectedOrder=null;
    $("#detailTitle").textContent="Pedido "+id;
    $("#detailContent").classList.remove("detail-failure");
    $("#detailContent").scrollTop=0;
    $("#detailContent").innerHTML='<div class="form-skeleton" role="status">Cargando detalle…<span class="skeleton"></span><span class="skeleton"></span><span class="skeleton"></span></div>';
    $("#detailActions").innerHTML='<button class="btn btn-plain" type="button" data-close="detailDialog">Cerrar</button>';
    if (!$("#detailDialog").open) $("#detailDialog").showModal();
    try {
      const p = await request("/pedidos/" + encodeURIComponent(id),{signal:controller.signal});
      if (seq !== state.detailSeq || !$("#detailDialog").open) return;
      state.selectedOrder = p;
      if(remember){state.recentSearches=[id,...state.recentSearches.filter(x=>x!==id)].slice(0,8);$("#recentSearches").replaceChildren(...state.recentSearches.map(value=>{const option=document.createElement("option");option.value=value;return option;}));}
      $("#detailTitle").textContent = "Pedido " + id;
      const items = (p.items || []).map(x => '<div><span>' + clean(x.nombre) + ' × ' +
        number(x.cantidad) + '</span><strong>' + money(x.subtotal, p.moneda) + '</strong></div>').join("");
      const history = (p.historial_estados || []).map(x => '<li><strong>' +
        clean(x.estado) + '</strong><small>' + date(x.fecha) + '</small></li>').join("");
      $("#detailContent").classList.remove("detail-failure");
      const currentIndex=estados.indexOf(p.estado_actual);
      const progress=estados.map((s,i)=>{const done=i<currentIndex||p.estado_actual==="entregado"&&i===currentIndex;return '<li class="'+(done?'reached completed':i===currentIndex?'reached':'')+'"'+(i===currentIndex?' aria-current="step"':'')+'><span>'+ (done?ICONS.check:i+1)+'</span><small>'+s+'</small><span class="sr-only">'+(i===currentIndex?'Estado actual':done?'Completado':'Pendiente')+'</span></li>';}).join("");
      $("#detailContent").innerHTML=
        '<div class="order-overview"><div><span>Importe total</span><strong>'+money(p.total,p.moneda)+'</strong></div>'+pill(p.estado_actual)+'</div>'+
        '<ol class="order-progress" aria-label="Progreso del pedido">'+progress+'</ol>'+
        '<div class="detail-tools"><button type="button" class="btn btn-plain btn-small" data-copy="'+clean(id)+'">Copiar ID</button>'+ (String(id).startsWith('ORD-TEST-')?'<span class="synthetic-tag">Pedido sintético</span>':'')+'</div>'+
        '<nav class="detail-jumps" aria-label="Secciones del pedido">'+[['summary','Resumen'],['items','Productos'],['payment','Pago'],['shipping','Envío'],['activity','Actividad']].map(([key,label])=>'<button type="button" data-jump="'+key+'">'+label+'</button>').join('')+'</nav>'+
        '<section class="detail-section"><h3>Información general</h3><div class="detail-grid"><div><span>Cliente</span><strong>'+clean(p.cliente_resumen?.nombre||p.cliente_id)+'</strong><small>'+clean(p.cliente_id)+'</small></div><div><span>Fecha de creación</span><strong>'+date(p.fecha_creacion)+'</strong></div></div></section>'+
        '<section class="detail-section" id="detail-items" tabindex="-1"><h3>'+ICONS.pack+' Productos <span class="count-tag">'+number((p.items||[]).length)+'</span></h3><div class="detail-items">'+(items||'<p>Sin productos</p>')+'</div></section>'+
        '<section class="detail-section" id="detail-payment" tabindex="-1"><h3>'+ICONS.pay+' Pago simulado</h3><div class="detail-grid"><div><span>Método</span><strong>'+clean(p.pago?.metodo||"Sin registrar")+'</strong></div><div><span>Estado</span>'+pill(p.pago?.estado||"pendiente")+'</div><div><span>Referencia</span><strong>'+clean(p.pago?.transaccion_id||"—")+'</strong>'+(p.pago?.transaccion_id?'<button type="button" class="text-action" data-copy="'+clean(p.pago.transaccion_id)+'">Copiar referencia</button>':'')+'</div><div><span>Fecha de pago</span><strong>'+date(p.pago?.fecha)+'</strong></div></div></section>'+
        '<section class="detail-section" id="detail-shipping" tabindex="-1"><h3>'+ICONS.ship+' Información de envío</h3><div class="detail-grid"><div class="full"><span>Dirección</span><strong>'+clean(p.envio?.direccion||"—")+'</strong></div><div><span>Courier</span><strong>'+clean(p.envio?.courier||"—")+'</strong></div><div><span>Seguimiento</span><strong>'+clean(p.envio?.tracking||"—")+'</strong>'+ (p.envio?.tracking?'<button type="button" class="text-action" data-copy="'+clean(p.envio.tracking)+'">Copiar seguimiento</button>':'')+'</div></div></section>'+
        '<section class="detail-section" id="detail-activity" tabindex="-1"><h3>'+ICONS.activity+' Actividad del pedido</h3><ol class="timeline">'+(history||'<li>Sin eventos registrados</li>')+'</ol></section>';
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
      if(p.estado_actual==="preparado"&&shippingMissing(p).length){
        const alert=document.createElement("p");alert.className="shipping-warning";alert.textContent="Antes de enviar, completa: "+shippingMissing(p).join(", ")+".";
        $("#detail-shipping").append(alert);
        const next=$("#detailActions [data-order-action=estado]");if(next)next.textContent="Completar envío";
      }
      $("#detailContent").scrollTop=0; syncDetailSection();
      if (!$("#detailDialog").open) $("#detailDialog").showModal();
    } catch (error) { if (seq === state.detailSeq && $("#detailDialog").open) {const el=$("#detailContent"); el.textContent=error.message; el.classList.add("detail-failure");const retry=document.createElement("button");retry.type="button";retry.className="btn btn-plain";retry.dataset.detail=id;retry.textContent="Reintentar";el.append(retry);} }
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
    if (!await askConfirm("Eliminar registro", "Se eliminará " + id + ". Los pedidos históricos asociados se conservarán.", "Eliminar", true)) return;
    if(state.deleting.has(id))return;state.deleting.add(id);
    let removed = false;
    try {
      await request(path, {method:"DELETE"});
      removed = true;
      invalidatePage(plural);
      await loadPage(plural);
      message("Documento " + id + " eliminado.");
    } catch (error) {
      if (removed) { message("Documento eliminado. No se pudo actualizar la lista; usa Actualizar.",true); }
      else if (kind === "producto" && error.status === 409) {
        try {
          await loadProducts();
          message(error.message + ". Revisa los datos antes de eliminar.", true);
        } catch (refreshError) {
          message(error.message + ". No se pudo actualizar la lista; recarga la página.", true);
        }
      } else {
        message(error.message, true);
      }
    }finally{state.deleting.delete(id);}
  }

  document.addEventListener("click", async function (event) {
    const target = event.target.closest("button");
    if (!target) {const row=event.target.closest('[data-row-detail]');if(row&&!event.target.closest('a,input,select,textarea')&&!window.getSelection()?.toString())await openDetail(row.dataset.rowDetail);return;}
    if(target.dataset.listTop){const el=$("#pagination-"+target.dataset.listTop);el.scrollIntoView({block:"start",behavior:"instant"});el.querySelector("select").focus({preventScroll:true});return;}
    if(target.dataset.command){const [kind,value]=target.dataset.command.split(":");$("#commandDialog").close();if(kind==="view"){show(value);try{await loadNavigation(value);}catch(e){message(e.message,true);}}else if(kind==="open"){if(value==="pedido")await openOrderForm(target);else openForm(value);}return;}
    if (target.dataset.copy!==undefined) {await copyValue(target);return;}
    if (target.dataset.jump) {if(target.dataset.jump==="summary"){$("#detailContent").scrollTo({top:0,behavior:"instant"});syncDetailSection();return;}const section=$("#detail-"+target.dataset.jump);if(section){section.focus({preventScroll:true});section.scrollIntoView({block:"start",behavior:"instant"});}return;}
    if (target.dataset.export) {exportPage(target.dataset.export);return;}
    if (target.dataset.clearFilter) {const params=new URLSearchParams(state.pagination.pedidos.filters);params.delete(target.dataset.clearFilter);restoreFilterForm(params);try{await loadPage("pedidos",0,params.toString());}catch(e){message(e.message,true);}return;}
    if (target.dataset.view) { show(target.dataset.view); try {await loadNavigation(state.view);} catch(e){message(e.message,true);} return; }
    if (target.dataset.retry) { const name=target.dataset.retry;const failed=state.pagination[name]?.failed;try { await (name === "dashboard" ? loadSummary() : loadPage(name,failed?.offset,failed?.filters,false,failed?.size)); } catch(e) {message(e.message,true);} return; }
    if(target.dataset.filterTab!==undefined){const params=new URLSearchParams(state.pagination.pedidos.filters);if(target.dataset.filterTab)params.set("estado",target.dataset.filterTab);else params.delete("estado");restoreFilterForm(params);try{await loadPage("pedidos",0,params.toString());}catch(e){message(e.message,true);}return;}
    if (target.dataset.stateFilter) { show("pedidos"); $("#orderFilters").reset(); $("#orderFilters [name=estado]").value=target.dataset.stateFilter; try {await loadPage("pedidos",0,orderFilterParams());} catch(e){message(e.message,true);} return; }
    if (target.dataset.close) { if(target.dataset.close === "editDialog"){await closeEditForm();return;} document.getElementById(target.dataset.close).close(); return; }
    if (target.dataset.page) {
      const name = target.dataset.page;
      const page = state.pagination[name];
      const step = Number(target.dataset.step);
      if (!page || page.busy || (step === 1 && !page.more) || (step === -1 && page.offset === 0)) return;
      try { await loadPage(name, Math.max(0, page.offset + step * page.size)); }
      catch (error) { message(error.message, true); }
      return;
    }
    if (target.dataset.open === "pedido") { await openOrderForm(target); return; }
    if (target.dataset.open) { openForm(target.dataset.open); return; }
    if(target.dataset.edit||target.dataset.delete){const name=(target.dataset.edit||target.dataset.delete)==="cliente"?"clientes":"productos";if(state.pagination[name].busy||state.pagination[name].failed){message("Actualiza los datos antes de realizar cambios.",true);return;}}
    if (target.dataset.edit) { openForm(target.dataset.edit, target.dataset.id); return; }
    if (target.dataset.delete) { await removeEntity(target.dataset.delete, target.dataset.id); return; }
    if (target.dataset.detail) { await openDetail(target.dataset.detail); return; }
    if (target.dataset.orderAction) {
      if(state.saving)return;
      let type = target.dataset.orderAction;
      const id = state.selectedOrder?.pedido_id;
      if(!id)return;
      if(type==="estado"&&state.selectedOrder.estado_actual==="preparado"&&shippingMissing(state.selectedOrder).length)type="envio";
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

  let detailFrame=0;
  function syncDetailSection(){const root=$("#detailContent"),nav=root.querySelector(".detail-jumps");if(!nav)return;const threshold=Math.max(root.getBoundingClientRect().top,nav.getBoundingClientRect().bottom)+18;const sections=[...root.querySelectorAll(".detail-section[id]")];let active="summary";for(const section of sections){if(section.getBoundingClientRect().top<=threshold)active=section.id.slice(7);else break;}if(root.scrollTop>0&&root.scrollTop+root.clientHeight>=root.scrollHeight-3)active=sections.at(-1)?.id.slice(7);for(const b of nav.querySelectorAll("[data-jump]")){if(b.dataset.jump===active)b.setAttribute("aria-current","location");else b.removeAttribute("aria-current");}}
  $("#detailContent").addEventListener("scroll",()=>{if(!detailFrame)detailFrame=requestAnimationFrame(()=>{detailFrame=0;syncDetailSection();});},{passive:true});
  $("#editDialog").addEventListener("cancel", e=>{e.preventDefault();void closeEditForm();});
  $("#detailDialog").addEventListener("close",()=>{if(!$("#detailDialog").open){state.detailSeq++;state.detailController?.abort();}});
  $("#editDialog").addEventListener("close",()=>{if(!$("#editDialog").open){state.catalogToken++;state.catalogController?.abort();window.removeEventListener("beforeunload",guardUnload);}});
  function invalidatePage(name){
    const page=state.pagination[name];page.at=0;page.sequence++;page.controller?.abort();page.job=null;page.pending=null;page.busy=false;
    page.failed={offset:page.offset,filters:page.filters,size:page.size};
    $("#"+{clientes:"clientRows",productos:"productRows",pedidos:"allOrders"}[name]).removeAttribute("aria-busy");
    $("#listStatus-"+name).textContent="Datos anteriores · pendientes de actualizar";
    renderPagination(name);
  }
  // Guardar solo la selección aplicada con éxito, nunca borradores ni datos de pedidos.
  function saveOrderPreferences(){
    const {filters,size}=state.pagination.pedidos;
    try{sessionStorage.setItem(ORDER_PREFS_KEY,JSON.stringify({filters,size}));}catch{}
  }
  function restoreOrderPreferences(){
    const page=state.pagination.pedidos;
    try{
      const saved=JSON.parse(sessionStorage.getItem(ORDER_PREFS_KEY)||"null");
      if(saved&&typeof saved.filters==="string"){
        const source=new URLSearchParams(saved.filters),params=new URLSearchParams();
        for(const key of ["cliente_id","estado","fecha_desde","fecha_hasta"]){
          const value=source.get(key);
          if(!value)continue;
          if(key==="estado"&&!estados.includes(value))continue;
          if(key.startsWith("fecha_")&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?-05:00$/.test(value))continue;
          params.set(key,value);
        }
        page.filters=params.toString();
        if([20,50,100].includes(saved.size))page.size=saved.size;
      }
    }catch{}
    const params=new URLSearchParams(page.filters);
    restoreFilterForm(params);syncTabs(page.filters);renderFilterChips(page.filters);
    // Mostrar los filtros avanzados restaurados, sin cambiar el diseño.
    if(["cliente_id","fecha_desde","fecha_hasta"].some(key=>params.has(key))){
      $("#orderFilters").hidden=false;
      $("#advancedToggle").setAttribute("aria-expanded","true");
    }
  }
  function restoreFilterForm(params){
    for(const key of ["cliente_id","estado","fecha_desde","fecha_hasta"]){
      const el=$("#orderFilters [name="+key+"]");const value=params.get(key)||"";el.value=key.startsWith("fecha_")?value.slice(0,10):value;
    }
  }
  function renderFilterChips(filters){
    const el=$("#activeFilters"),params=new URLSearchParams(filters),names={cliente_id:"Cliente",estado:"Estado",fecha_desde:"Desde",fecha_hasta:"Hasta"};
    el.replaceChildren();el.hidden=!Array.from(params).length;
    const n=["cliente_id","fecha_desde","fecha_hasta"].filter(k=>params.has(k)).length;$("#advancedCount").hidden=!n;$("#advancedCount").textContent=n;
    for(const [key,value] of params){if(!names[key])continue;const button=document.createElement("button");button.type="button";button.dataset.clearFilter=key;button.className="filter-chip";button.textContent=names[key]+": "+(key.startsWith("fecha_")?value.slice(0,10):value)+" ×";button.setAttribute("aria-label","Quitar filtro "+names[key]);el.append(button);}
  }
  function formSnapshot(){return JSON.stringify($$("#dialogFields input,#dialogFields select,#dialogFields textarea").filter(el=>el.type!=="search").map(el=>[el.name,el.type,el.type==="checkbox"?el.checked:el.value]));}
  function guardUnload(e){if($("#editDialog").open&&(state.saving||(state.modal?.initial&&state.modal.initial!==formSnapshot()))){e.preventDefault();e.returnValue="";}}
  let confirmationResolver=null;
  function askConfirm(title,text,action,danger=false){
    if(confirmationResolver)return Promise.resolve(false);
    const dialog=$("#confirmDialog"),accept=$("#confirmAccept");
    $("#confirmTitle").textContent=title;$("#confirmText").textContent=text;accept.textContent=action;
    accept.classList.toggle("confirm-danger",danger);
    dialog.returnValue="cancel";
    return new Promise(resolve=>{confirmationResolver=resolve;dialog.showModal();$("#confirmCancel").focus();});
  }
  $("#confirmCancel").addEventListener("click",()=>$("#confirmDialog").close("cancel"));
  $("#confirmAccept").addEventListener("click",()=>$("#confirmDialog").close("accept"));
  $("#confirmDialog").addEventListener("cancel",e=>{e.preventDefault();$("#confirmDialog").close("cancel");});
  $("#confirmDialog").addEventListener("close",()=>{const resolve=confirmationResolver;confirmationResolver=null;resolve?.($("#confirmDialog").returnValue==="accept");});
  async function closeEditForm(){
    if(state.saving||!$("#editDialog").open||confirmationResolver)return;
    const dirty=state.modal?.initial&&state.modal.initial!==formSnapshot();
    if(dirty&&!await askConfirm("¿Descartar cambios?","Los datos que aún no guardaste se perderán.","Descartar cambios",true))return;
    if(!state.saving&&$("#editDialog").open)$("#editDialog").close();
  }
  async function copyValue(button){
    try{await navigator.clipboard.writeText(button.dataset.copy);if(button.classList.contains("row-action")){button.classList.add("copied");button.title="Copiado";message("Referencia copiada.");setTimeout(()=>{if(button.isConnected){button.classList.remove("copied");button.title="Copiar ID";}},1400);}else{const original=button.dataset.copyLabel||button.textContent;button.dataset.copyLabel=original;button.textContent="Copiado";setTimeout(()=>{if(button.isConnected)button.textContent=original;},1400);}}
    catch(e){window.prompt("Copia esta referencia:",button.dataset.copy);}
  }
  function csvCell(value){let text=String(value??"");if(typeof value!=="number"&&/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
  function exportPage(name){
    const page=state.pagination[name];if(!page||page.busy||page.failed||!page.loaded||!state[name].length)return;
    const columns={pedidos:["pedido_id","cliente_id","fecha_creacion","total","moneda","estado_actual"],clientes:["cliente_id","nombre","email","telefono","activo"],productos:["producto_id","nombre","categoria","precio","moneda","stock","activo"]}[name];
    const csv=[columns.map(csvCell).join(","),...state[name].map(row=>columns.map(key=>csvCell(row[key])).join(","))].join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="commerceflow-"+name+"-pagina-"+(Math.floor(page.offset/page.size)+1)+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function setCollapsed(value){document.documentElement.classList.toggle("sidebar-collapsed",value);const el=$("#sidebarToggle");el.setAttribute("aria-expanded",String(!value));const label=value?"Expandir menú":"Contraer menú";el.setAttribute("aria-label",label);el.title=label;el.querySelector("span").textContent=label;try{localStorage.setItem("cf.sidebar.collapsed",String(value));}catch{}}
  let collapsed=false;try{collapsed=localStorage.getItem("cf.sidebar.collapsed")==="true";}catch{}setCollapsed(collapsed);
  $("#sidebarToggle").addEventListener("click",()=>setCollapsed(!document.documentElement.classList.contains("sidebar-collapsed")));
  document.addEventListener("change",async e=>{if(!e.target.matches("[data-page-size]"))return;const name=e.target.dataset.pageSize,size=Number(e.target.value);if(![20,50,100].includes(size))return;const page=state.pagination[name];try{await loadPage(name,0,page.failed?.filters??page.filters,false,size);}catch(error){message(error.message,true);}});
  const commands=[{key:"view:dashboard",label:"Panel general",hint:"Navegar",icon:"grid"},{key:"view:pedidos",label:"Gestión de pedidos",hint:"Navegar",icon:"pack"},{key:"view:clientes",label:"Clientes",hint:"Navegar",icon:"grid"},{key:"view:productos",label:"Productos",hint:"Navegar",icon:"pack"},{key:"open:pedido",label:"Nuevo pedido",hint:"Crear",icon:"plus"},{key:"open:cliente",label:"Agregar cliente",hint:"Crear",icon:"plus"},{key:"open:producto",label:"Agregar producto",hint:"Crear",icon:"plus"}];
  function commandMatches(){const q=$("#commandInput").value.trim().toLocaleLowerCase("es");return commands.filter(c=>(c.label+" "+c.hint).toLocaleLowerCase("es").includes(q));}
  function renderCommands(){const rows=commandMatches(),recent=state.recentSearches.filter(id=>id.toLowerCase().includes($("#commandInput").value.trim().toLowerCase()));$("#commandList").innerHTML=rows.map(c=>'<button type="button" class="command-row" data-command="'+c.key+'">'+ICONS[c.icon]+'<strong>'+clean(c.label)+'</strong><small>'+c.hint+'</small>'+ICONS.arrow+'</button>').join('')+(recent.length?'<p class="command-caption">Búsquedas recientes</p>'+recent.map(id=>'<button type="button" class="command-row" data-command-id="'+clean(id)+'">'+ICONS.search+'<strong>'+clean(id)+'</strong><small>Pedido</small>'+ICONS.arrow+'</button>').join(''):'')+(!rows.length&&!recent.length?'<p class="empty">Sin acciones coincidentes. Pulsa Buscar ID para consultar un pedido.</p>':'');}
  function quickFind(){if($("dialog[open]"))return;$("#commandInput").value="";renderCommands();$("#commandDialog").showModal();$("#commandInput").focus();}
  $("#commandInput").addEventListener("input",renderCommands);
  $("#commandForm").addEventListener("submit",e=>{e.preventDefault();const id=$("#commandInput").value.trim();if(!id)return;$("#commandDialog").close();openDetail(id,true);});
  $("#commandList").addEventListener("click",e=>{const b=e.target.closest("[data-command-id]");if(b){$("#commandDialog").close();openDetail(b.dataset.commandId,true);}});
  $("#commandDialog").addEventListener("keydown",e=>{if(!["ArrowDown","ArrowUp"].includes(e.key))return;const buttons=$$("#commandList button");if(!buttons.length)return;e.preventDefault();const idx=buttons.indexOf(document.activeElement),next=e.key==="ArrowDown"?idx+1:idx<0?buttons.length-1:idx-1;if(next<0)$("#commandInput").focus();else buttons[Math.min(next,buttons.length-1)].focus();});
  $("#advancedToggle").addEventListener("click",()=>{const form=$("#orderFilters"),open=form.hidden;form.hidden=!open;$("#advancedToggle").setAttribute("aria-expanded",String(open));if(open)form.querySelector("input").focus();});
  $("#quickFind").addEventListener("click",quickFind);
  document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!$("dialog[open]")){e.preventDefault();quickFind();}});
  $("#orderLookup").addEventListener("submit", e=>{e.preventDefault();const id=$("#lookupId").value.trim();if(id)openDetail(id,true);});
  $("#dialogFields").addEventListener("input", e=>{
    if(e.target.id==="clientSearch") {const select=$("#editForm [name=cliente_id]");select.innerHTML=clientOptions(select.value,e.target.value);}
    else if(e.target.classList.contains("product-search")){const select=e.target.closest(".item-row").querySelector(".item-product");select.innerHTML=optionsFor(select.value,e.target.value);}
    updateTotalPreview();
  });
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

  restoreOrderPreferences();
  show("dashboard");
  for (const name of Object.keys(state.pagination)) renderPagination(name);
  loadAll();
})();
