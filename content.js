const DEFAULTS = {
  nombre: "aguacate",
  logoUrl: "https://www.gstatic.com/lamda/images/favicon_v1_150160cddff7f294ce30.svg"
};

const STORAGE_GLOBAL_KEY = "bard_mod_custom_config_v2";
const STORAGE_SKILLS_KEY = "bard_mod_skills_identities_v1";
const STORAGE_TRANS_CACHE_KEY = "bard_mod_i18n_cache_v1";
const DELAY_PESTANA_MS = 5000;

function cargarCacheTraduccion() {
  try {
    const raw = localStorage.getItem(STORAGE_TRANS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function guardarCacheTraduccion(cache) {
  try {
    localStorage.setItem(STORAGE_TRANS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignorar errores de cuota en localStorage
  }
}

let cacheTraduccion = cargarCacheTraduccion();

function obtenerIdiomaObjetivo() {
  const htmlLang = (document.documentElement && document.documentElement.lang) || "";
  const navLang = navigator.language || "es";
  const base = (htmlLang || navLang).trim().toLowerCase();
  if (!base) return "es";
  return base.split("-")[0];
}

async function traducirConGoogle(texto, idiomaDestino = obtenerIdiomaObjetivo()) {
  if (!texto || typeof texto !== "string") return texto;
  const lang = (idiomaDestino || "es").toLowerCase().split("-")[0];
  if (lang === "es") return texto;

  if (!cacheTraduccion[lang]) {
    cacheTraduccion[lang] = {};
  }
  if (cacheTraduccion[lang][texto]) {
    return cacheTraduccion[lang][texto];
  }

  try {
    const url =
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=es&tl=" +
      encodeURIComponent(lang) +
      "&dt=t&q=" +
      encodeURIComponent(texto);

    const resp = await fetch(url);
    if (!resp.ok) return texto;
    const data = await resp.json();

    if (Array.isArray(data) && Array.isArray(data[0])) {
      const traducido = data[0]
        .map((parte) => (Array.isArray(parte) && typeof parte[0] === "string" ? parte[0] : ""))
        .join("")
        .trim();

      if (traducido) {
        cacheTraduccion[lang][texto] = traducido;
        guardarCacheTraduccion(cacheTraduccion);
        return traducido;
      }
    }
  } catch {
    // Fallback silencioso al texto original si falla la red o el endpoint
  }

  return texto;
}

async function traducirElementosConDataI18n(raiz = document) {
  const lang = obtenerIdiomaObjetivo();
  const nodos = Array.from(raiz.querySelectorAll("[data-i18n-es]"));

  for (const el of nodos) {
    const original = el.getAttribute("data-i18n-es");
    if (!original) continue;
    if (lang === "es") {
      el.textContent = original;
      continue;
    }
    const traducido = await traducirConGoogle(original, lang);
    if (el.isConnected) {
      el.textContent = traducido;
    }
  }
}

function cargarConfigGlobal() {
  try {
    const raw = localStorage.getItem(STORAGE_GLOBAL_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    const nombreGuardado = typeof parsed.nombre === "string" ? parsed.nombre.trim() : "";
    return {
      nombre: nombreGuardado || DEFAULTS.nombre,
      logoUrl: typeof parsed.logoUrl === "string" ? parsed.logoUrl.trim() : DEFAULTS.logoUrl
    };
  } catch {
    return { ...DEFAULTS };
  }
}

let configGlobal = cargarConfigGlobal();
const nombresAnteriores = new Set(["aguacate"]);
let identidadesSkills = cargarIdentidadesSkills();
let ultimaRutaVista = window.location.pathname;
let timerPestanaId = null;
let guardianTituloActivo = false;

function guardarConfigGlobal(nuevaConfig) {
  const nombreLimpio = (nuevaConfig.nombre || "").trim() || DEFAULTS.nombre;
  const logoLimpio = (nuevaConfig.logoUrl || "").trim();

  nombresAnteriores.clear();
  nombresAnteriores.add("aguacate");
  if (configGlobal.nombre && configGlobal.nombre !== nombreLimpio && configGlobal.nombre !== "aguacate") {
    nombresAnteriores.add(configGlobal.nombre);
  }

  configGlobal = {
    nombre: nombreLimpio,
    logoUrl: logoLimpio
  };

  try {
    localStorage.setItem(STORAGE_GLOBAL_KEY, JSON.stringify(configGlobal));
  } catch (e) {
    console.warn("No se pudo guardar config global en localStorage:", e);
  }
}

function borrarConfigGlobal() {
  nombresAnteriores.clear();
  nombresAnteriores.add("aguacate");
  configGlobal = { ...DEFAULTS };
  try {
    localStorage.removeItem(STORAGE_GLOBAL_KEY);
  } catch (e) {
    console.warn("No se pudo borrar config global de localStorage:", e);
  }
}

function cargarIdentidadesSkills() {
  try {
    const raw = localStorage.getItem(STORAGE_SKILLS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function guardarIdentidadesSkills(mapa) {
  try {
    localStorage.setItem(STORAGE_SKILLS_KEY, JSON.stringify(mapa));
  } catch (e) {
    console.warn("No se pudo guardar identidades de skills en localStorage:", e);
  }
}

function borrarIdentidadSkill(claveSkill) {
  delete identidadesSkills[claveSkill];
  if (claveSkill !== "skill:draft_default" && identidadesSkills["skill:draft_default"]) {
    delete identidadesSkills["skill:draft_default"];
  }
  guardarIdentidadesSkills(identidadesSkills);
}

function esPantallaSkills() {
  return window.location.pathname.includes("/customize/skills");
}

function obtenerClaveSkillActual() {
  const inputNombre = document.querySelector('input[placeholder*="resumir-notas-reuniones"], input[aria-label*="Nombre"]');
  const valInput = inputNombre && typeof inputNombre.value === "string" ? inputNombre.value.trim() : "";
  if (valInput) return `skill:${valInput.toLowerCase()}`;

  const urlPartes = window.location.pathname.split("/").filter(Boolean);
  const idx = urlPartes.indexOf("skills");
  if (idx !== -1 && urlPartes[idx + 1]) {
    return `skill:${decodeURIComponent(urlPartes[idx + 1]).toLowerCase()}`;
  }

  return "skill:draft_default";
}

function obtenerConfigActiva() {
  const nombreBase = (configGlobal.nombre || "").trim() || DEFAULTS.nombre;
  const logoBase = (configGlobal.logoUrl || "").trim() || DEFAULTS.logoUrl;

  if (esPantallaSkills()) {
    const claveSkill = obtenerClaveSkillActual();
    const identSkill = identidadesSkills[claveSkill] || identidadesSkills["skill:draft_default"];
    if (identSkill) {
      const nombreSkill = typeof identSkill.nombre === "string" ? identSkill.nombre.trim() : "";
      const logoSkill = typeof identSkill.logoUrl === "string" ? identSkill.logoUrl.trim() : "";
      return {
        esSkill: true,
        claveSkill,
        nombre: nombreSkill || nombreBase,
        logoUrl: logoSkill || logoBase
      };
    }
    return {
      esSkill: true,
      claveSkill,
      nombre: nombreBase,
      logoUrl: logoBase
    };
  }

  return {
    esSkill: false,
    claveSkill: null,
    nombre: nombreBase,
    logoUrl: logoBase
  };
}

function esElementoDeInterfazDeMarca(el) {
  if (!el) return false;
  if (el.closest("#bard-secret-modal")) return false;
  if (el.closest("header, nav, [role='banner'], [role='navigation']")) return true;
  if (el.matches('div.ql-editor[role="textbox"], div.ql-editor, textarea, input')) return true;
  const texto = (el.textContent || "").trim();
  if (texto.includes("es una IA y puede cometer errores") || texto.includes("is an AI and can make mistakes")) {
    return true;
  }
  return false;
}

function reemplazarNombreEnMarca(texto, nombreObjetivo) {
  if (typeof texto !== "string" || !texto || !nombreObjetivo) return texto;

  let resultado = texto;
  if (resultado.includes("aguacate")) {
    resultado = resultado.replaceAll("aguacate", nombreObjetivo);
  }

  for (const anterior of nombresAnteriores) {
    if (anterior && anterior !== nombreObjetivo && resultado.includes(anterior)) {
      resultado = resultado.replaceAll(anterior, nombreObjetivo);
    }
  }

  return resultado;
}

function actualizarFavicon(urlLogo) {
  if (!urlLogo || !document.head) return;

  const iconos = document.querySelectorAll("link[rel*='icon'], link[rel='shortcut icon']");
  if (iconos.length === 0) {
    const nuevoLink = document.createElement("link");
    nuevoLink.rel = "icon";
    nuevoLink.setAttribute("data-bard-custom-favicon", "1");
    nuevoLink.setAttribute("href", urlLogo);
    document.head.appendChild(nuevoLink);
    return;
  }

  iconos.forEach((icono) => {
    icono.setAttribute("data-bard-custom-favicon", "1");
    if (icono.getAttribute("href") !== urlLogo) {
      icono.setAttribute("href", urlLogo);
    }
  });
}

function aplicarTituloSoloNombre(nombreObjetivo) {
  if (!nombreObjetivo || nombreObjetivo === "aguacate") return;
  if (document.title !== nombreObjetivo) {
    document.title = nombreObjetivo;
  }
  const elTitle = document.querySelector("head > title");
  if (elTitle && elTitle.textContent !== nombreObjetivo) {
    elTitle.textContent = nombreObjetivo;
  }
}

function sincronizarPestana(activa) {
  if (!activa) return;
  if (activa.logoUrl) {
    actualizarFavicon(activa.logoUrl);
  }
  aplicarTituloSoloNombre(activa.nombre);
}

function iniciarGuardianTitulo() {
  if (guardianTituloActivo) return;
  guardianTituloActivo = true;

  const mantenerSoloNombre = () => {
    const activa = obtenerConfigActiva();
    if (activa.nombre && activa.nombre !== "aguacate") {
      aplicarTituloSoloNombre(activa.nombre);
    }
  };

  if (document.head) {
    const obsHead = new MutationObserver(mantenerSoloNombre);
    obsHead.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  setInterval(mantenerSoloNombre, 500);
}

function programarCambioPestanaConDelay(delayMs = DELAY_PESTANA_MS) {
  if (timerPestanaId !== null) {
    clearTimeout(timerPestanaId);
  }
  timerPestanaId = setTimeout(() => {
    timerPestanaId = null;
    sincronizarPestana(obtenerConfigActiva());
    iniciarGuardianTitulo();
  }, delayMs);
}

let timerId = null;
let observador = null;

const OPCIONES_OBS = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["data-placeholder", "aria-label", "title", "src", "class"]
};

function esLogoDeLaPagina(img) {
  if (!img || img.closest("#bard-secret-modal")) return false;
  if (img.closest('link[rel*="icon"]')) return false;

  const src = img.getAttribute("src") || "";
  const alt = (img.getAttribute("alt") || "").toLowerCase();
  const enBarraSuperiorOLateral = Boolean(img.closest("header, nav, [role='banner'], [role='navigation']"));

  return (
    img.dataset.bardCustomLogo === "1" ||
    img.classList.contains("sparkle-image") ||
    src.includes("gstatic.com/lamda/images/") ||
    src.includes("gemini_sparkle") ||
    src.includes("favicon_v1_") ||
    alt.includes("gemini") ||
    alt.includes("bard") ||
    (enBarraSuperiorOLateral && img.width > 0 && img.width <= 64)
  );
}

function esModoClaro() {
  const bodyBg = window.getComputedStyle(document.body).backgroundColor;
  if (bodyBg && bodyBg !== "rgba(0, 0, 0, 0)" && bodyBg !== "transparent") {
    const match = bodyBg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (match) {
      const r = Number(match[1]);
      const g = Number(match[2]);
      const b = Number(match[3]);
      const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return luminancia > 0.55;
    }
  }

  const cls = `${document.documentElement.className} ${document.body.className}`.toLowerCase();
  if (cls.includes("light-theme")) return true;
  if (cls.includes("dark-theme")) return false;

  return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
}

function obtenerTemaModal() {
  if (esModoClaro()) {
    return {
      overlayBg: "rgba(15, 23, 42, 0.36)",
      cardBg: "#ffffff",
      cardText: "#1f1f1f",
      mutedText: "#5f6368",
      border: "#dadce0",
      inputBg: "#f8f9fa",
      inputText: "#1f1f1f",
      presetBg: "#f1f3f4",
      presetText: "#1f1f1f",
      dangerBg: "#fce8e6",
      dangerText: "#b3261e",
      dangerBorder: "#f2b8b5",
      cancelText: "#3c4043",
      saveBg: "#0b57d0",
      saveText: "#ffffff",
      shadow: "0 18px 48px rgba(15, 23, 42, 0.22)"
    };
  }

  return {
    overlayBg: "rgba(0, 0, 0, 0.72)",
    cardBg: "#1e1f20",
    cardText: "#e3e3e3",
    mutedText: "#9aa0a6",
    border: "#3c4043",
    inputBg: "#131314",
    inputText: "#ffffff",
    presetBg: "#282a2c",
    presetText: "#e3e3e3",
    dangerBg: "#3b1d1c",
    dangerText: "#f2b8b5",
    dangerBorder: "#8c1d18",
    cancelText: "#c4c7c5",
    saveBg: "#a8c7fa",
    saveText: "#062e6f",
    shadow: "0 18px 48px rgba(0, 0, 0, 0.6)"
  };
}

function aplicarEstiloModal(overlay, card) {
  if (!overlay || !card) return;
  const t = obtenerTemaModal();

  overlay.style.backgroundColor = t.overlayBg;
  card.style.background = t.cardBg;
  card.style.color = t.cardText;
  card.style.border = `1px solid ${t.border}`;
  card.style.boxShadow = t.shadow;

  card.querySelectorAll("[data-role='title']").forEach((el) => {
    el.style.color = t.cardText;
  });
  card.querySelectorAll("[data-role='muted']").forEach((el) => {
    el.style.color = t.mutedText;
  });
  card.querySelectorAll("[data-role='label']").forEach((el) => {
    el.style.color = t.cancelText;
  });
  card.querySelectorAll("input").forEach((inp) => {
    inp.style.background = t.inputBg;
    inp.style.color = t.inputText;
    inp.style.border = `1px solid ${t.border}`;
  });
  const preview = card.querySelector("#bsm-preview");
  if (preview) {
    preview.style.background = t.inputBg;
    preview.style.border = `1px solid ${t.border}`;
  }
  card.querySelectorAll("[data-role='preset']").forEach((btn) => {
    btn.style.background = t.presetBg;
    btn.style.color = t.presetText;
    btn.style.border = `1px solid ${t.border}`;
  });
  const deleteBtn = card.querySelector("#bsm-delete");
  if (deleteBtn) {
    deleteBtn.style.background = t.dangerBg;
    deleteBtn.style.color = t.dangerText;
    deleteBtn.style.border = `1px solid ${t.dangerBorder}`;
  }
  const cancelBtn = card.querySelector("#bsm-cancel");
  if (cancelBtn) {
    cancelBtn.style.color = t.cancelText;
    cancelBtn.style.border = `1px solid ${t.border}`;
  }
  const saveBtn = card.querySelector("#bsm-save");
  if (saveBtn) {
    saveBtn.style.background = t.saveBg;
    saveBtn.style.color = t.saveText;
  }
}

function inyectarBotonEnMenuSkills() {
  if (!esPantallaSkills()) {
    const btnViejo = document.getElementById("bard-skill-identity-btn");
    if (btnViejo) btnViejo.remove();
    return;
  }

  if (document.getElementById("bard-skill-identity-btn")) return;

  const botones = Array.from(document.querySelectorAll("button"));
  const btnCrear = botones.find((b) => (b.textContent || "").trim() === "Crear");
  const btnArchivos = botones.find((b) => (b.textContent || "").trim().includes("Añadir archivos"));

  const contenedor = (btnArchivos && btnArchivos.parentElement) || (btnCrear && btnCrear.parentElement);
  if (!contenedor) return;

  const t = obtenerTemaModal();
  const btn = document.createElement("button");
  btn.id = "bard-skill-identity-btn";
  btn.type = "button";
  btn.setAttribute("data-i18n-es", "Foto y nombre");
  btn.textContent = "Foto y nombre";
  Object.assign(btn.style, {
    padding: "8px 14px",
    borderRadius: "999px",
    border: `1px solid ${t.border}`,
    background: t.presetBg,
    color: t.presetText,
    fontSize: "13px",
    fontWeight: "500",
    cursor: "pointer",
    marginRight: "8px"
  });

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    abrirMenuSecreto({ modoSkill: true });
  });

  if (btnArchivos) {
    contenedor.insertBefore(btn, btnArchivos);
  } else if (btnCrear) {
    contenedor.insertBefore(btn, btnCrear);
  } else {
    contenedor.appendChild(btn);
  }

  traducirElementosConDataI18n(contenedor);
}

function aplicarCambios(opciones = {}) {
  if (!document.body) return;

  if (observador) {
    observador.disconnect();
  }

  try {
    inyectarBotonEnMenuSkills();

    const activa = obtenerConfigActiva();
    const nombreObjetivo = activa.nombre;

    if (opciones.sincronizarPestanaAhora) {
      sincronizarPestana(activa);
    }

    const modalExistente = document.getElementById("bard-secret-modal");
    if (modalExistente && modalExistente._cardRef) {
      aplicarEstiloModal(modalExistente, modalExistente._cardRef);
    }

    if (activa.logoUrl) {
      document.querySelectorAll("img").forEach((img) => {
        if (!esLogoDeLaPagina(img)) return;
        img.dataset.bardCustomLogo = "1";
        if (img.getAttribute("src") !== activa.logoUrl) {
          img.setAttribute("src", activa.logoUrl);
        }
        if (img.hasAttribute("alt")) {
          const altActual = img.getAttribute("alt");
          const nuevoAlt = reemplazarNombreEnMarca(altActual, nombreObjetivo) || nombreObjetivo;
          if (altActual !== nuevoAlt) {
            img.setAttribute("alt", nuevoAlt);
          }
        }
      });
    }

    document.querySelectorAll('div.ql-editor[role="textbox"], div.ql-editor, textarea, input').forEach((el) => {
      if (el.closest("#bard-secret-modal")) return;
      ["data-placeholder", "placeholder", "aria-label"].forEach((attr) => {
        if (el.hasAttribute(attr)) {
          const val = el.getAttribute(attr);
          const nuevo = reemplazarNombreEnMarca(val, nombreObjetivo);
          if (val !== nuevo) el.setAttribute(attr, nuevo);
        }
      });
    });

    document.querySelectorAll("[aria-label], [title]").forEach((el) => {
      if (el.closest("#bard-secret-modal")) return;
      if (!esElementoDeInterfazDeMarca(el)) return;
      ["aria-label", "title"].forEach((attr) => {
        if (el.hasAttribute(attr)) {
          const val = el.getAttribute(attr);
          const nuevo = reemplazarNombreEnMarca(val, nombreObjetivo);
          if (val !== nuevo) el.setAttribute(attr, nuevo);
        }
      });
    });

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let nodo;
    while ((nodo = walker.nextNode())) {
      const padre = nodo.parentElement;
      if (!padre || padre.closest("#bard-secret-modal")) continue;
      const etiqueta = padre.tagName;
      if (etiqueta === "SCRIPT" || etiqueta === "STYLE" || padre.isContentEditable) continue;
      if (!esElementoDeInterfazDeMarca(padre)) continue;

      if (nodo.nodeValue) {
        const nuevo = reemplazarNombreEnMarca(nodo.nodeValue, nombreObjetivo);
        if (nodo.nodeValue !== nuevo) {
          nodo.nodeValue = nuevo;
        }
      }
    }
  } finally {
    if (observador && document.body) {
      observador.observe(document.body, OPCIONES_OBS);
    }
  }
}

function programarActualizacion(delay = 80, opciones = {}) {
  if (timerId !== null) return;
  timerId = setTimeout(() => {
    timerId = null;
    aplicarCambios(opciones);
  }, delay);
}

// ==========================================
// MENÚ SECRETO (Ctrl + Shift + B / Triple Clic / Botón Skill)
// ==========================================
function abrirMenuSecreto(opciones = {}) {
  const existente = document.getElementById("bard-secret-modal");
  if (existente) {
    existente.remove();
    return;
  }

  const modoSkill = Boolean(opciones.modoSkill);
  const claveSkill = obtenerClaveSkillActual();
  const baseActual = modoSkill
    ? (identidadesSkills[claveSkill] || identidadesSkills["skill:draft_default"] || configGlobal)
    : configGlobal;

  const overlay = document.createElement("div");
  overlay.id = "bard-secret-modal";
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    backdropFilter: "blur(6px)",
    zIndex: "999999",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "'Google Sans', Roboto, Arial, sans-serif",
    transition: "background-color 0.2s ease"
  });

  const card = document.createElement("div");
  Object.assign(card.style, {
    borderRadius: "18px",
    padding: "22px",
    width: "min(430px, 92vw)",
    transition: "background 0.2s ease, color 0.2s ease, border-color 0.2s ease"
  });

  overlay._cardRef = card;

  const tituloModal = modoSkill ? "Identidad de Habilidad" : "Menú Secreto de Identidad";
  const subtituloModal = modoSkill
    ? "Guardado en navegador solo para esta habilidad"
    : "Guardado en navegador · Atajo: Ctrl + Shift + B";
  const textoBorrar = modoSkill ? "Borrar habilidad" : "Borrar guardado";

  card.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <img id="bsm-preview" src="${baseActual.logoUrl || configGlobal.logoUrl || DEFAULTS.logoUrl}" alt="Preview"
             style="width:28px;height:28px;object-fit:contain;border-radius:6px;padding:3px;" />
        <div>
          <div data-role="title" data-i18n-es="${tituloModal}" style="font-size:16px;font-weight:600;">${tituloModal}</div>
          <div data-role="muted" data-i18n-es="${subtituloModal}" style="font-size:11px;">${subtituloModal}</div>
        </div>
      </div>
      <button id="bsm-close" data-role="muted" style="background:transparent;border:none;font-size:20px;cursor:pointer;line-height:1;">&times;</button>
    </div>

    <label data-role="label" data-i18n-es="Nombre de la IA" style="display:block;font-size:12px;margin-bottom:6px;">Nombre de la IA</label>
    <input id="bsm-name" type="text" value="${(baseActual.nombre || "").replace(/"/g, "&quot;")}"
           placeholder="Ej: aguacate, Jarvis..."
           style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;font-size:14px;margin-bottom:14px;outline:none;" />

    <label data-role="label" data-i18n-es="URL de imagen web para el logo" style="display:block;font-size:12px;margin-bottom:6px;">URL de imagen web para el logo</label>
    <input id="bsm-logo" type="url" value="${(baseActual.logoUrl || "").replace(/"/g, "&quot;")}"
           placeholder="https://ejemplo.com/logo.png"
           style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:14px;outline:none;" />

    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
      <button id="bsm-preset-bard" data-role="preset" data-i18n-es="Preset aguacate" type="button"
              style="padding:6px 10px;border-radius:8px;font-size:12px;cursor:pointer;">
        Preset aguacate
      </button>
      <button id="bsm-preset-gemini" data-role="preset" data-i18n-es="Restaurar aguacate" type="button"
              style="padding:6px 10px;border-radius:8px;font-size:12px;cursor:pointer;">
        Restaurar aguacate
      </button>
      <button id="bsm-delete" data-i18n-es="${textoBorrar}" type="button"
              style="padding:6px 10px;border-radius:8px;font-size:12px;font-weight:500;cursor:pointer;margin-left:auto;">
        ${textoBorrar}
      </button>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:10px;">
      <button id="bsm-cancel" data-i18n-es="Cancelar" type="button"
              style="padding:9px 14px;border-radius:10px;background:transparent;font-size:13px;cursor:pointer;">
        Cancelar
      </button>
      <button id="bsm-save" data-i18n-es="Aplicar y guardar" type="button"
              style="padding:9px 16px;border-radius:10px;border:none;font-weight:600;font-size:13px;cursor:pointer;">
        Aplicar y guardar
      </button>
    </div>
  `;

  overlay.appendChild(card);
  document.body.appendChild(overlay);
  aplicarEstiloModal(overlay, card);
  traducirElementosConDataI18n(card);

  const inputName = card.querySelector("#bsm-name");
  const inputLogo = card.querySelector("#bsm-logo");
  const previewImg = card.querySelector("#bsm-preview");

  inputLogo.addEventListener("input", () => {
    const url = inputLogo.value.trim();
    previewImg.src = url || configGlobal.logoUrl || DEFAULTS.logoUrl;
  });

  card.querySelector("#bsm-preset-bard").addEventListener("click", () => {
    inputName.value = DEFAULTS.nombre;
    inputLogo.value = DEFAULTS.logoUrl;
    previewImg.src = DEFAULTS.logoUrl;
  });

  card.querySelector("#bsm-preset-gemini").addEventListener("click", () => {
    inputName.value = "aguacate";
    inputLogo.value = "https://www.gstatic.com/lamda/images/gemini_sparkle_4g_512_lt_f94943af3be039176192d.svg";
    previewImg.src = inputLogo.value;
  });

  const cerrar = () => overlay.remove();

  card.querySelector("#bsm-delete").addEventListener("click", () => {
    if (modoSkill) {
      borrarIdentidadSkill(obtenerClaveSkillActual());
    } else {
      borrarConfigGlobal();
    }
    aplicarCambios({ sincronizarPestanaAhora: true });
    cerrar();
  });

  card.querySelector("#bsm-close").addEventListener("click", cerrar);
  card.querySelector("#bsm-cancel").addEventListener("click", cerrar);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) cerrar();
  });

  card.querySelector("#bsm-save").addEventListener("click", () => {
    const nombreLimpio = (inputName.value || "").trim() || DEFAULTS.nombre;
    const logoLimpio = (inputLogo.value || "").trim();

    if (modoSkill) {
      const claveFinal = obtenerClaveSkillActual();
      identidadesSkills[claveFinal] = {
        nombre: nombreLimpio,
        logoUrl: logoLimpio
      };
      guardarIdentidadesSkills(identidadesSkills);
    } else {
      guardarConfigGlobal({
        nombre: nombreLimpio,
        logoUrl: logoLimpio
      });
    }

    aplicarCambios({ sincronizarPestanaAhora: true });
    cerrar();
  });

  inputName.focus();
}

function registrarAtajosSecretos() {
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "b") {
      e.preventDefault();
      abrirMenuSecreto({ modoSkill: esPantallaSkills() });
    }
  });

  document.addEventListener("click", (e) => {
    if (e.detail === 3) {
      const target = e.target;
      if (
        target.closest("header") ||
        target.closest("nav") ||
        target.closest('[data-bard-custom-logo="1"]')
      ) {
        abrirMenuSecreto({ modoSkill: esPantallaSkills() });
      }
    }
  });

  window.addEventListener("popstate", () => {
    programarActualizacion(30);
    programarCambioPestanaConDelay(DELAY_PESTANA_MS);
  });

  window.addEventListener("hashchange", () => {
    programarActualizacion(30);
    programarCambioPestanaConDelay(DELAY_PESTANA_MS);
  });

  setInterval(() => {
    if (window.location.pathname !== ultimaRutaVista) {
      ultimaRutaVista = window.location.pathname;
      aplicarCambios();
      programarCambioPestanaConDelay(DELAY_PESTANA_MS);
    }
  }, 400);
}

function iniciar() {
  if (!document.body) {
    setTimeout(iniciar, 100);
    return;
  }

  aplicarCambios();
  registrarAtajosSecretos();
  programarCambioPestanaConDelay(DELAY_PESTANA_MS);

  observador = new MutationObserver(() => {
    programarActualizacion(80);
  });

  observador.observe(document.body, OPCIONES_OBS);

  [300, 1000, 2500, 5000].forEach((ms) => {
    setTimeout(() => aplicarCambios(), ms);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciar, { once: true });
} else {
  iniciar();
}