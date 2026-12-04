const DEFAULTS = {
  nombre: "Bard",
  logoUrl: "https://www.gstatic.com/lamda/images/favicon_v1_150160cddff7f294ce30.svg", // URL estable de Bard
  logoEscala: 100,
  logoOffsetX: 0,
  logoOffsetY: 0,
  logoFit: "contain",
  colorAcento: "#9cd2ff",
  tamanoInput: "48px",
  fuenteTexto: "default"
};

const STORAGE_GLOBAL_KEY = "bard_mod_custom_config_v2";
const STORAGE_SKILLS_KEY = "bard_mod_skills_identities_v1";
const DELAY_PESTANA_MS = 5000;
const MAX_DATA_URL_CHARS = 2_500_000; // ~1.8 MB aprox para no reventar localStorage

let timerPestanaId = null;
let guardianTituloActivo = false;

function normalizarAjusteLogo(cfg = {}) {
  const escalaNum = Number(cfg.logoEscala);
  const offsetXNum = Number(cfg.logoOffsetX);
  const offsetYNum = Number(cfg.logoOffsetY);
  const fitVal = ["contain", "cover", "fill"].includes(cfg.logoFit)
    ? cfg.logoFit
    : DEFAULTS.logoFit;

  return {
    logoEscala: Number.isFinite(escalaNum) ? Math.min(300, Math.max(40, escalaNum)) : DEFAULTS.logoEscala,
    logoOffsetX: Number.isFinite(offsetXNum) ? Math.min(50, Math.max(-50, offsetXNum)) : DEFAULTS.logoOffsetX,
    logoOffsetY: Number.isFinite(offsetYNum) ? Math.min(50, Math.max(-50, offsetYNum)) : DEFAULTS.logoOffsetY,
    logoFit: fitVal
  };
}

function cargarConfigGlobal() {
  try {
    const raw = localStorage.getItem(STORAGE_GLOBAL_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    const nombreGuardado = typeof parsed.nombre === "string" ? parsed.nombre.trim() : "";
    const ajuste = normalizarAjusteLogo(parsed);
    return {
      nombre: nombreGuardado || DEFAULTS.nombre,
      logoUrl: typeof parsed.logoUrl === "string" ? parsed.logoUrl.trim() : DEFAULTS.logoUrl,
      ...ajuste,
      colorAcento: typeof parsed.colorAcento === "string" ? parsed.colorAcento.trim() : DEFAULTS.colorAcento,
      tamanoInput: typeof parsed.tamanoInput === "string" ? parsed.tamanoInput.trim() : DEFAULTS.tamanoInput,
      fuenteTexto: typeof parsed.fuenteTexto === "string" ? parsed.fuenteTexto.trim() : DEFAULTS.fuenteTexto
    };
  } catch {
    return { ...DEFAULTS };
  }
}

function guardarConfigGlobal(nuevaConfig) {
  const nombreLimpio = (nuevaConfig.nombre || "").trim() || DEFAULTS.nombre;
  const logoLimpio = (nuevaConfig.logoUrl || "").trim();
  const ajuste = normalizarAjusteLogo(nuevaConfig);
  const colorLimpio = (nuevaConfig.colorAcento || "").trim() || DEFAULTS.colorAcento;
  const tamanoLimpio = (nuevaConfig.tamanoInput || "").trim() || DEFAULTS.tamanoInput;
  const fuenteLimpia = (nuevaConfig.fuenteTexto || "").trim() || DEFAULTS.fuenteTexto;

  if (configGlobal.nombre && configGlobal.nombre !== nombreLimpio && configGlobal.nombre !== "Gemini") {
    nombresAnteriores.add(configGlobal.nombre);
  }

  configGlobal = {
    nombre: nombreLimpio,
    logoUrl: logoLimpio,
    ...ajuste,
    colorAcento: colorLimpio,
    tamanoInput: tamanoLimpio,
    fuenteTexto: fuenteLimpia
  };

  try {
    localStorage.setItem(STORAGE_GLOBAL_KEY, JSON.stringify(configGlobal));
  } catch (e) {
    console.warn("No se pudo guardar config global en localStorage:", e);
  }
}

function borrarConfigGlobal() {
  if (configGlobal.nombre && configGlobal.nombre !== DEFAULTS.nombre && configGlobal.nombre !== "Gemini") {
    nombresAnteriores.add(configGlobal.nombre);
  }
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
  const actual = identidadesSkills[claveSkill];
  if (actual && actual.nombre && actual.nombre !== configGlobal.nombre) {
    nombresAnteriores.add(actual.nombre);
  }

  delete identidadesSkills[claveSkill];
  if (claveSkill !== "skill:draft_default" && identidadesSkills["skill:draft_default"]) {
    const draft = identidadesSkills["skill:draft_default"];
    if (draft.nombre && draft.nombre !== configGlobal.nombre) {
      nombresAnteriores.add(draft.nombre);
    }
    delete identidadesSkills["skill:draft_default"];
  }

  guardarIdentidadesSkills(identidadesSkills);
}

let configGlobal = cargarConfigGlobal();
let identidadesSkills = cargarIdentidadesSkills();
const nombresAnteriores = new Set(["Gemini"]);
let ultimaRutaVista = window.location.pathname;

function registrarNombresDeSkillsComoAnteriores() {
  Object.values(identidadesSkills).forEach((item) => {
    if (item && typeof item.nombre === "string") {
      const n = item.nombre.trim();
      if (n && n !== configGlobal.nombre && n !== "Gemini") {
        nombresAnteriores.add(n);
      }
    }
  });
}

registrarNombresDeSkillsComoAnteriores();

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
  const ajusteBase = normalizarAjusteLogo(configGlobal);
  const colorBase = (configGlobal.colorAcento || "").trim() || DEFAULTS.colorAcento;
  const tamanoBase = (configGlobal.tamanoInput || "").trim() || DEFAULTS.tamanoInput;
  const fuenteBase = (configGlobal.fuenteTexto || "").trim() || DEFAULTS.fuenteTexto;

  if (esPantallaSkills()) {
    const claveSkill = obtenerClaveSkillActual();
    const identSkill = identidadesSkills[claveSkill] || identidadesSkills["skill:draft_default"];
    if (identSkill) {
      const nombreSkill = typeof identSkill.nombre === "string" ? identSkill.nombre.trim() : "";
      const logoSkill = typeof identSkill.logoUrl === "string" ? identSkill.logoUrl.trim() : "";
      const ajusteSkill = normalizarAjusteLogo({
        logoEscala: identSkill.logoEscala ?? ajusteBase.logoEscala,
        logoOffsetX: identSkill.logoOffsetX ?? ajusteBase.logoOffsetX,
        logoOffsetY: identSkill.logoOffsetY ?? ajusteBase.logoOffsetY,
        logoFit: identSkill.logoFit ?? ajusteBase.logoFit
      });
      const colorSkill = typeof identSkill.colorAcento === "string" ? identSkill.colorAcento.trim() : "";
      const tamanoSkill = typeof identSkill.tamanoInput === "string" ? identSkill.tamanoInput.trim() : "";
      const fuenteSkill = typeof identSkill.fuenteTexto === "string" ? identSkill.fuenteTexto.trim() : "";
      return {
        esSkill: true,
        claveSkill,
        nombre: nombreSkill || nombreBase,
        logoUrl: logoSkill || logoBase,
        ...ajusteSkill,
        colorAcento: colorSkill || colorBase,
        tamanoInput: tamanoSkill || tamanoBase,
        fuenteTexto: fuenteSkill || fuenteBase
      };
    }
    return {
      esSkill: true,
      claveSkill,
      nombre: nombreBase,
      logoUrl: logoBase,
      ...ajusteBase,
      colorAcento: colorBase,
      tamanoInput: tamanoBase,
      fuenteTexto: fuenteBase
    };
  }

  return {
    esSkill: false,
    claveSkill: null,
    nombre: nombreBase,
    logoUrl: logoBase,
    ...ajusteBase,
    colorAcento: colorBase,
    tamanoInput: tamanoBase,
    fuenteTexto: fuenteBase
  };
}

function construirCssAjusteLogo(ajuste) {
  const { logoEscala, logoOffsetX, logoOffsetY, logoFit } = normalizarAjusteLogo(ajuste);
  const factor = (logoEscala / 100).toFixed(2);
  const tx = `${logoOffsetX}%`;
  const ty = `${logoOffsetY}%`;
  return {
    transform: `translate(${tx}, ${ty}) scale(${factor})`,
    objectFit: logoFit,
    backgroundSize: logoFit === "cover" ? "cover" : logoFit === "fill" ? "100% 100%" : "contain",
    backgroundPosition: `${50 + logoOffsetX}% ${50 + logoOffsetY}%`
  };
}

function aplicarEstilosGlobalesLogo(activa) {
  if (!document.head) return;
  let styleEl = document.getElementById("bard-custom-logo-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "bard-custom-logo-style";
    document.head.appendChild(styleEl);
  }

  const ajuste = normalizarAjusteLogo(activa);
  const estilos = construirCssAjusteLogo(ajuste);
  const escalaPct = ajuste.logoEscala;

  // Si agrandamos más de 100%, también permitimos crecer un poco el tamaño base para que no quede encerrado
  const sizeBoost = escalaPct > 100 ? `${Math.round(24 * (escalaPct / 100))}px` : "auto";

  styleEl.textContent = `
    [data-bard-custom-logo="1"] {
      transform: ${estilos.transform} !important;
      transform-origin: center center !important;
      object-fit: ${estilos.objectFit} !important;
      max-width: none !important;
      max-height: none !important;
      ${escalaPct > 100 ? `min-width: ${sizeBoost} !important; min-height: ${sizeBoost} !important;` : ""}
    }
  `;
}

function aplicarAjusteAElementoImg(imgEl, ajuste) {
  if (!imgEl) return;
  const estilos = construirCssAjusteLogo(ajuste);
  imgEl.style.setProperty("transform", estilos.transform, "important");
  imgEl.style.setProperty("object-fit", estilos.objectFit, "important");
  imgEl.style.setProperty("transform-origin", "center center", "important");
  imgEl.style.setProperty("max-width", "none", "important");
  imgEl.style.setProperty("max-height", "none", "important");
}

function reemplazarNombre(texto, nombreObjetivo) {
  if (typeof texto !== "string" || !texto || !nombreObjetivo) return texto;
  registrarNombresDeSkillsComoAnteriores();

  let resultado = texto;

  if (resultado.includes("Gemini")) {
    resultado = resultado.replaceAll("Gemini", nombreObjetivo);
  }

  for (const anterior of nombresAnteriores) {
    if (anterior && anterior !== nombreObjetivo && resultado.includes(anterior)) {
      resultado = resultado.replaceAll(anterior, nombreObjetivo);
    }
  }

  return resultado;
}

function aplicarColorAcento(color) {
  if (!color) return;

  let styleEl = document.getElementById("bard-custom-accent-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "bard-custom-accent-style";
    document.head.appendChild(styleEl);
  }

  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  const brillo = (r * 299 + g * 587 + b * 114) / 1000;
  const colorTexto = brillo > 150 ? "#000000" : "#ffffff";

  styleEl.textContent = `
    :root, body, html {
      --mat-sys-primary: ${color} !important;
      --mat-sys-on-primary: ${colorTexto} !important;
      --mat-button-filled-container-color: ${color} !important;
      --mat-button-filled-label-text-color: ${colorTexto} !important;
      --gem-sys-color--primary: ${color} !important;
      --gem-sys-color--on-primary: ${colorTexto} !important;
      --gem-sys-color--primary-container: ${color} !important;
      --gem-sys-color--on-primary-container: ${colorTexto} !important;
    }

    .mat-mdc-unelevated-button,
    .mat-mdc-button,
    button[aria-label="Enviar mensaje"],
    button[aria-label="Send message"],
    button[aria-label*="Enviar"],
    button[aria-label*="Send"],
    button[aria-label*="Cambiar a plan"],
    button[aria-label*="Change plan"] {
      background: ${color} !important;
      background-color: ${color} !important;
      color: ${colorTexto} !important;
      border-color: ${color} !important;
    }

    .mat-mdc-unelevated-button svg,
    .mat-mdc-unelevated-button path,
    .mat-mdc-button svg,
    .mat-mdc-button path {
      fill: ${colorTexto} !important;
      color: ${colorTexto} !important;
    }
  `;
}

function aplicarTamanoInput(tamano) {
  if (!tamano) return;

  let styleEl = document.getElementById("bard-custom-input-size");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "bard-custom-input-size";
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = `
    .ql-editor, 
    div[contenteditable="true"],
    .text-input-field {
      min-height: ${tamano} !important;
      max-height: 80vh !important;
      overflow-y: auto !important;
    }
  `;
}

function aplicarFuenteTexto(fuente) {
  if (!fuente) return;

  let styleEl = document.getElementById("bard-custom-font-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "bard-custom-font-style";
    document.head.appendChild(styleEl);
  }

  if (fuente === "default") {
    styleEl.textContent = "";
    return;
  }

  const fuentesMapeadas = {
    "roboto": "'Roboto', sans-serif",
    "arial": "Arial, sans-serif",
    "verdana": "Verdana, sans-serif",
    "courier": "'Courier New', monospace",
    "georgia": "Georgia, serif",
    "comic": "'Comic Sans MS', cursive, sans-serif"
  };

  const fuenteReal = fuentesMapeadas[fuente] || fuente;

  styleEl.textContent = `
    body, p, div, span, textarea, input, .ql-editor {
      font-family: ${fuenteReal} !important;
    }
  `;
}

function renderizarFaviconAjustado(activa, callback) {
  const urlLogo = activa && activa.logoUrl ? activa.logoUrl : "";
  if (!urlLogo) return;

  const { logoEscala, logoOffsetX, logoOffsetY, logoFit } = normalizarAjusteLogo(activa);
  const sinAjuste = logoEscala === 100 && logoOffsetX === 0 && logoOffsetY === 0 && logoFit === "contain";
  if (sinAjuste || urlLogo.startsWith("data:image/svg+xml")) {
    callback(urlLogo);
    return;
  }

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    try {
      const size = 64;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        callback(urlLogo);
        return;
      }

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(size / 2 + (logoOffsetX / 100) * size, size / 2 + (logoOffsetY / 100) * size);
      ctx.scale(logoEscala / 100, logoEscala / 100);

      let dw = size;
      let dh = size;
      if (logoFit === "contain") {
        const ratio = Math.min(size / (img.width || size), size / (img.height || size));
        dw = (img.width || size) * ratio;
        dh = (img.height || size) * ratio;
      } else if (logoFit === "cover") {
        const ratio = Math.max(size / (img.width || size), size / (img.height || size));
        dw = (img.width || size) * ratio;
        dh = (img.height || size) * ratio;
      }

      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
      callback(canvas.toDataURL("image/png"));
    } catch {
      callback(urlLogo);
    }
  };
  img.onerror = () => callback(urlLogo);
  img.src = urlLogo;
}

function actualizarFaviconConHref(hrefFinal) {
  if (!hrefFinal || !document.head) return;

  const iconos = document.querySelectorAll("link[rel*='icon'], link[rel='shortcut icon']");
  if (iconos.length === 0) {
    const nuevoLink = document.createElement("link");
    nuevoLink.rel = "icon";
    nuevoLink.setAttribute("data-bard-custom-favicon", "1");
    nuevoLink.setAttribute("href", hrefFinal);
    document.head.appendChild(nuevoLink);
    return;
  }

  iconos.forEach((icono) => {
    icono.setAttribute("data-bard-custom-favicon", "1");
    if (icono.getAttribute("href") !== hrefFinal) {
      icono.setAttribute("href", hrefFinal);
    }
  });
}

function actualizarFavicon(activa) {
  const urlLogo = typeof activa === "string" ? activa : activa && activa.logoUrl;
  if (!urlLogo || !document.head) return;

  if (typeof activa === "string") {
    actualizarFaviconConHref(urlLogo);
    return;
  }

  renderizarFaviconAjustado(activa, (hrefFinal) => {
    actualizarFaviconConHref(hrefFinal);
  });
}

function aplicarTituloSoloNombre(nombreObjetivo) {
  if (!nombreObjetivo || nombreObjetivo === "Gemini") return;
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
    actualizarFavicon(activa);
  }
  aplicarTituloSoloNombre(activa.nombre);
}

function iniciarGuardianTitulo() {
  if (guardianTituloActivo) return;
  guardianTituloActivo = true;

  const mantenerSoloNombre = () => {
    const activa = obtenerConfigActiva();
    if (activa.nombre && activa.nombre !== "Gemini") {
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

function esLogoDeLaPagina(el) {
  if (!el || typeof el.closest !== "function" || el.closest("#bard-secret-modal")) return false;
  if (el.closest('link[rel*="icon"]')) return false;

  if (el.dataset && el.dataset.bardCustomLogo === "1") return true;

  const src = el.getAttribute("src") || "";
  const alt = (el.getAttribute("alt") || "").toLowerCase();
  const cls = (typeof el.className === "string" ? el.className : "").toLowerCase();
  const role = (el.getAttribute("role") || "").toLowerCase();

  const activa = obtenerConfigActiva();
  if (activa && activa.logoUrl && src === activa.logoUrl) {
    if (el.dataset) el.dataset.bardCustomLogo = "1";
    return true;
  }

  const enBarraSuperiorOLateral = Boolean(
    el.closest("header, nav, [role='banner'], [role='navigation'], .side-nav, .top-bar, mat-toolbar, .mat-toolbar")
  );

  return (
    cls.includes("sparkle") ||
    cls.includes("logo") ||
    src.includes("gstatic.com/lamda/images/") ||
    src.includes("gemini_sparkle") ||
    src.includes("favicon_v1_") ||
    alt.includes("gemini") ||
    alt.includes("bard") ||
    role === "img" ||
    (enBarraSuperiorOLateral && ((el.width > 0 && el.width <= 100) || !el.width))
  );
}

function esMensajeDelUsuario(el) {
  if (!el || typeof el.closest !== "function") return false;
  return Boolean(
    el.closest(
      ".user-query, .query-text, [data-test-id*='user'], [class*='user-query'], [class*='query-content']"
    )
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
  card.querySelectorAll("input[type='text'], input[type='url'], select").forEach((inp) => {
    inp.style.background = t.inputBg;
    inp.style.color = t.inputText;
    inp.style.border = `1px solid ${t.border}`;
  });
  const previewWrap = card.querySelector("#bsm-preview-wrap");
  if (previewWrap) {
    previewWrap.style.background = t.inputBg;
    previewWrap.style.border = `1px solid ${t.border}`;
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
}

function aplicarCambios(opciones = {}) {
  if (!document.body) return;

  if (observador) {
    observador.disconnect();
  }

  try {
    try { inyectarBotonEnMenuSkills(); } catch (e) { console.warn("Error botón skills:", e); }

    const activa = obtenerConfigActiva();
    const nombreObjetivo = activa.nombre;
    const estilosLogo = construirCssAjusteLogo(activa);

    try { aplicarEstilosGlobalesLogo(activa); } catch (e) { console.warn("Error estilos logo:", e); }
    try { aplicarColorAcento(activa.colorAcento); } catch (e) { console.warn("Error color acento:", e); }
    try { aplicarTamanoInput(activa.tamanoInput); } catch (e) { console.warn("Error tamaño input:", e); }
    try { aplicarFuenteTexto(activa.fuenteTexto); } catch (e) { console.warn("Error fuente:", e); }

    if (opciones.sincronizarPestanaAhora) {
      try { sincronizarPestana(activa); } catch (e) { console.warn("Error pestaña:", e); }
    }

    try {
      const modalExistente = document.getElementById("bard-secret-modal");
      if (modalExistente && modalExistente._cardRef) {
        aplicarEstiloModal(modalExistente, modalExistente._cardRef);
      }
    } catch (e) { console.warn("Error estilo modal:", e); }

    try {
      if (activa.logoUrl) {
        document.querySelectorAll("img, div[role='img'], .sparkle-image, .logo").forEach((el) => {
          if (!esLogoDeLaPagina(el)) return;
          el.dataset.bardCustomLogo = "1";

          if (el.tagName.toLowerCase() === "img") {
            if (el.getAttribute("src") !== activa.logoUrl) {
              el.setAttribute("src", activa.logoUrl);
            }
            aplicarAjusteAElementoImg(el, activa);
          } else {
            el.style.setProperty("background-image", `url("${activa.logoUrl}")`, "important");
            el.style.setProperty("background-size", estilosLogo.backgroundSize, "important");
            el.style.setProperty("background-repeat", "no-repeat", "important");
            el.style.setProperty("background-position", estilosLogo.backgroundPosition, "important");
            el.style.setProperty("transform", estilosLogo.transform, "important");
          }

          if (el.hasAttribute("alt")) {
            const altActual = el.getAttribute("alt");
            const nuevoAlt = reemplazarNombre(altActual, nombreObjetivo) || nombreObjetivo;
            if (altActual !== nuevoAlt) {
              el.setAttribute("alt", nuevoAlt);
            }
          }
        });
      }
    } catch (e) { console.warn("Error aplicando logos:", e); }

    try {
      document.querySelectorAll('div.ql-editor[role="textbox"], div.ql-editor, textarea, input').forEach((el) => {
        if (el.closest("#bard-secret-modal")) return;
        ["data-placeholder", "placeholder", "aria-label"].forEach((attr) => {
          if (el.hasAttribute(attr)) {
            const val = el.getAttribute(attr);
            const nuevo = reemplazarNombre(val, nombreObjetivo);
            if (val !== nuevo) el.setAttribute(attr, nuevo);
          }
        });
      });

      document.querySelectorAll("[aria-label], [title]").forEach((el) => {
        if (el.closest("#bard-secret-modal")) return;
        ["aria-label", "title"].forEach((attr) => {
          if (el.hasAttribute(attr)) {
            const val = el.getAttribute(attr);
            const nuevo = reemplazarNombre(val, nombreObjetivo);
            if (val !== nuevo) el.setAttribute(attr, nuevo);
          }
        });
      });
    } catch (e) { console.warn("Error atributos:", e); }

    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let nodo;
      while ((nodo = walker.nextNode())) {
        const padre = nodo.parentElement;
        if (!padre || padre.closest("#bard-secret-modal")) continue;
        const etiqueta = padre.tagName;
        if (
          etiqueta === "SCRIPT" ||
          etiqueta === "STYLE" ||
          etiqueta === "CODE" ||
          etiqueta === "PRE" ||
          padre.isContentEditable ||
          padre.closest("code, pre") ||
          esMensajeDelUsuario(padre)
        ) {
          continue;
        }

        if (nodo.nodeValue) {
          const nuevo = reemplazarNombre(nodo.nodeValue, nombreObjetivo);
          if (nodo.nodeValue !== nuevo) {
            nodo.nodeValue = nuevo;
          }
        }
      }
    } catch (e) { console.warn("Error TreeWalker:", e); }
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
  const ajusteActual = normalizarAjusteLogo(baseActual);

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
    width: "min(450px, 92vw)",
    maxHeight: "88vh",
    overflowY: "auto",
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
        <div id="bsm-preview-wrap" style="width:36px;height:36px;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          <img id="bsm-preview" src="${(baseActual.logoUrl || configGlobal.logoUrl || DEFAULTS.logoUrl).replace(/"/g, "&quot;")}" alt="Preview"
               style="width:100%;height:100%;display:block;" />
        </div>
        <div>
          <div data-role="title" style="font-size:16px;font-weight:600;">${tituloModal}</div>
          <div data-role="muted" style="font-size:11px;">${subtituloModal}</div>
        </div>
      </div>
      <button id="bsm-close" data-role="muted" style="background:transparent;border:none;font-size:20px;cursor:pointer;line-height:1;">&times;</button>
    </div>

    <label data-role="label" style="display:block;font-size:12px;margin-bottom:6px;">Nombre de la IA</label>
    <input id="bsm-name" type="text" value="${(baseActual.nombre || "").replace(/"/g, "&quot;")}"
           placeholder="Ej: Bard, Jarvis, ChatGPT..."
           style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;font-size:14px;margin-bottom:14px;outline:none;" />

    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
      <label data-role="label" style="display:block;font-size:12px;">URL o imagen importada para el logo</label>
      <div style="display:flex;gap:6px;">
        <button id="bsm-import-img" data-role="preset" type="button"
                style="padding:4px 9px;border-radius:7px;font-size:11px;cursor:pointer;">
          Importar imagen
        </button>
        <input id="bsm-file-input" type="file" accept="image/*" style="display:none;" />
      </div>
    </div>
    <input id="bsm-logo" type="text" value="${(baseActual.logoUrl || "").replace(/"/g, "&quot;")}"
           placeholder="https://ejemplo.com/logo.gif o usa Importar imagen"
           style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:6px;outline:none;" />
    <div id="bsm-img-status" data-role="muted" style="font-size:11px;margin-bottom:12px;min-height:14px;"></div>

    <div style="padding:10px 12px;border-radius:12px;border:1px solid rgba(128,128,128,0.25);margin-bottom:14px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <span data-role="label" style="font-size:12px;font-weight:500;">Ajustar imagen</span>
        <button id="bsm-reset-img-adjust" data-role="preset" type="button"
                style="padding:3px 8px;border-radius:6px;font-size:11px;cursor:pointer;">
          Centrar / 100%
        </button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:8px;">
        <div>
          <label data-role="muted" style="display:block;font-size:11px;margin-bottom:3px;">
            Escala: <span id="bsm-scale-val">${ajusteActual.logoEscala}%</span>
          </label>
          <input id="bsm-scale" type="range" min="40" max="300" step="5" value="${ajusteActual.logoEscala}"
                 style="width:100%;cursor:pointer;" />
        </div>
        <div>
          <label data-role="muted" style="display:block;font-size:11px;margin-bottom:3px;">Ajuste</label>
          <select id="bsm-fit" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:8px;font-size:12px;cursor:pointer;">
            <option value="contain" ${ajusteActual.logoFit === "contain" ? "selected" : ""}>Contener (contain)</option>
            <option value="cover" ${ajusteActual.logoFit === "cover" ? "selected" : ""}>Cubrir (cover)</option>
            <option value="fill" ${ajusteActual.logoFit === "fill" ? "selected" : ""}>Estirar (fill)</option>
          </select>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div>
          <label data-role="muted" style="display:block;font-size:11px;margin-bottom:3px;">
            Mover X: <span id="bsm-x-val">${ajusteActual.logoOffsetX}%</span>
          </label>
          <input id="bsm-offset-x" type="range" min="-50" max="50" step="2" value="${ajusteActual.logoOffsetX}"
                 style="width:100%;cursor:pointer;" />
        </div>
        <div>
          <label data-role="muted" style="display:block;font-size:11px;margin-bottom:3px;">
            Mover Y: <span id="bsm-y-val">${ajusteActual.logoOffsetY}%</span>
          </label>
          <input id="bsm-offset-y" type="range" min="-50" max="50" step="2" value="${ajusteActual.logoOffsetY}"
                 style="width:100%;cursor:pointer;" />
        </div>
      </div>
    </div>

    <label data-role="label" style="display:block;font-size:12px;margin-bottom:6px;">Color de Acento</label>
    <input id="bsm-accent" type="color" value="${baseActual.colorAcento || DEFAULTS.colorAcento}"
           style="width:100%;box-sizing:border-box;padding:2px 4px;height:40px;border-radius:10px;font-size:14px;margin-bottom:14px;outline:none;cursor:pointer;background:transparent;" />

    <label data-role="label" style="display:block;font-size:12px;margin-bottom:6px;">Tamaño de la caja de texto (ej. 48px, 100px)</label>
    <input id="bsm-input-size" type="text" value="${baseActual.tamanoInput || DEFAULTS.tamanoInput}"
           placeholder="Ej: 60px"
           style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:14px;outline:none;" />

    <label data-role="label" style="display:block;font-size:12px;margin-bottom:6px;">Fuente de texto</label>
    <select id="bsm-font" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:16px;outline:none;cursor:pointer;">
      <option value="default" ${baseActual.fuenteTexto === "default" ? "selected" : ""}>Predeterminada de Gemini</option>
      <option value="roboto" ${baseActual.fuenteTexto === "roboto" ? "selected" : ""}>Roboto</option>
      <option value="arial" ${baseActual.fuenteTexto === "arial" ? "selected" : ""}>Arial</option>
      <option value="verdana" ${baseActual.fuenteTexto === "verdana" ? "selected" : ""}>Verdana</option>
      <option value="georgia" ${baseActual.fuenteTexto === "georgia" ? "selected" : ""}>Georgia</option>
      <option value="courier" ${baseActual.fuenteTexto === "courier" ? "selected" : ""}>Courier New (Mono)</option>
      <option value="comic" ${baseActual.fuenteTexto === "comic" ? "selected" : ""}>Comic Sans MS</option>
    </select>

    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
      <button id="bsm-preset-bard" data-role="preset" type="button"
              style="padding:6px 10px;border-radius:8px;font-size:12px;cursor:pointer;">
        Preset Bard
      </button>
      <button id="bsm-delete" type="button"
              style="padding:6px 10px;border-radius:8px;font-size:12px;font-weight:500;cursor:pointer;margin-left:auto;">
        ${textoBorrar}
      </button>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:10px;">
      <button id="bsm-cancel" type="button"
              style="padding:9px 14px;border-radius:10px;background:transparent;font-size:13px;cursor:pointer;">
        Cancelar
      </button>
      <button id="bsm-save" type="button"
              style="padding:9px 16px;border-radius:10px;border:none;font-weight:600;font-size:13px;cursor:pointer;">
        Aplicar y guardar
      </button>
    </div>
  `;

  overlay.appendChild(card);
  document.body.appendChild(overlay);
  aplicarEstiloModal(overlay, card);

  const inputName = card.querySelector("#bsm-name");
  const inputLogo = card.querySelector("#bsm-logo");
  const btnImportImg = card.querySelector("#bsm-import-img");
  const fileInput = card.querySelector("#bsm-file-input");
  const imgStatus = card.querySelector("#bsm-img-status");
  const btnResetAdjust = card.querySelector("#bsm-reset-img-adjust");
  const inputScale = card.querySelector("#bsm-scale");
  const inputFit = card.querySelector("#bsm-fit");
  const inputOffsetX = card.querySelector("#bsm-offset-x");
  const inputOffsetY = card.querySelector("#bsm-offset-y");
  const scaleVal = card.querySelector("#bsm-scale-val");
  const xVal = card.querySelector("#bsm-x-val");
  const yVal = card.querySelector("#bsm-y-val");
  const inputAccent = card.querySelector("#bsm-accent");
  const inputSize = card.querySelector("#bsm-input-size");
  const inputFont = card.querySelector("#bsm-font");
  const previewImg = card.querySelector("#bsm-preview");

  const actualizarVistaPrevia = () => {
    const url = inputLogo.value.trim();
    previewImg.src = url || configGlobal.logoUrl || DEFAULTS.logoUrl;
    const ajuste = normalizarAjusteLogo({
      logoEscala: inputScale.value,
      logoOffsetX: inputOffsetX.value,
      logoOffsetY: inputOffsetY.value,
      logoFit: inputFit.value
    });
    scaleVal.textContent = `${ajuste.logoEscala}%`;
    xVal.textContent = `${ajuste.logoOffsetX}%`;
    yVal.textContent = `${ajuste.logoOffsetY}%`;
    aplicarAjusteAElementoImg(previewImg, ajuste);
  };

  actualizarVistaPrevia();

  inputLogo.addEventListener("input", () => {
    imgStatus.textContent = inputLogo.value.trim().startsWith("data:image/")
      ? "Imagen importada cargada"
      : "";
    actualizarVistaPrevia();
  });

  btnImportImg.addEventListener("click", () => {
    fileInput.value = "";
    fileInput.click();
  });

  fileInput.addEventListener("change", () => {
    const archivo = fileInput.files && fileInput.files[0];
    if (!archivo) return;

    if (!archivo.type.startsWith("image/")) {
      imgStatus.textContent = "Selecciona un archivo de imagen válido.";
      return;
    }

    const lector = new FileReader();
    lector.onload = () => {
      const dataUrl = typeof lector.result === "string" ? lector.result : "";
      if (!dataUrl) return;
      if (dataUrl.length > MAX_DATA_URL_CHARS) {
        imgStatus.textContent = "Imagen algo pesada: puede fallar al guardar en localStorage.";
      } else {
        imgStatus.textContent = `Importada: ${archivo.name}`;
      }
      inputLogo.value = dataUrl;
      actualizarVistaPrevia();
    };
    lector.onerror = () => {
      imgStatus.textContent = "No se pudo leer la imagen.";
    };
    lector.readAsDataURL(archivo);
  });

  btnResetAdjust.addEventListener("click", () => {
    inputScale.value = DEFAULTS.logoEscala;
    inputOffsetX.value = DEFAULTS.logoOffsetX;
    inputOffsetY.value = DEFAULTS.logoOffsetY;
    inputFit.value = DEFAULTS.logoFit;
    actualizarVistaPrevia();
  });

  [inputScale, inputFit, inputOffsetX, inputOffsetY].forEach((ctrl) => {
    ctrl.addEventListener("input", actualizarVistaPrevia);
    ctrl.addEventListener("change", actualizarVistaPrevia);
  });

  card.querySelector("#bsm-preset-bard").addEventListener("click", () => {
    inputName.value = DEFAULTS.nombre;
    inputLogo.value = DEFAULTS.logoUrl;
    inputScale.value = DEFAULTS.logoEscala;
    inputOffsetX.value = DEFAULTS.logoOffsetX;
    inputOffsetY.value = DEFAULTS.logoOffsetY;
    inputFit.value = DEFAULTS.logoFit;
    imgStatus.textContent = "";
    inputAccent.value = DEFAULTS.colorAcento;
    inputSize.value = DEFAULTS.tamanoInput;
    inputFont.value = DEFAULTS.fuenteTexto;
    actualizarVistaPrevia();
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
    const ajusteLimpio = normalizarAjusteLogo({
      logoEscala: inputScale.value,
      logoOffsetX: inputOffsetX.value,
      logoOffsetY: inputOffsetY.value,
      logoFit: inputFit.value
    });
    const colorLimpio = inputAccent.value || DEFAULTS.colorAcento;
    const tamanoLimpio = (inputSize.value || "").trim() || DEFAULTS.tamanoInput;
    const fuenteLimpia = inputFont.value || DEFAULTS.fuenteTexto;

    if (modoSkill) {
      if (baseActual.nombre && baseActual.nombre !== nombreLimpio && baseActual.nombre !== "Gemini") {
        nombresAnteriores.add(baseActual.nombre);
      }
      const claveFinal = obtenerClaveSkillActual();
      identidadesSkills[claveFinal] = {
        nombre: nombreLimpio,
        logoUrl: logoLimpio,
        ...ajusteLimpio,
        colorAcento: colorLimpio,
        tamanoInput: tamanoLimpio,
        fuenteTexto: fuenteLimpia
      };
      guardarIdentidadesSkills(identidadesSkills);
      registrarNombresDeSkillsComoAnteriores();
    } else {
      guardarConfigGlobal({
        nombre: nombreLimpio,
        logoUrl: logoLimpio,
        ...ajusteLimpio,
        colorAcento: colorLimpio,
        tamanoInput: tamanoLimpio,
        fuenteTexto: fuenteLimpia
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