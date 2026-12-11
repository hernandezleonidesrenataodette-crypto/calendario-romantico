const SUPABASE_URL = "https://mfmmeoficnklbozlopyq.supabase.co";
const SUPABASE_KEY = "sb_publishable_EpQ7jywjnQlIUtGvPvtxNw_e8tSf77m";
const ADMIN_UID = "f2caad89-0a5e-473b-819c-3fd4d2829147";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);

const calendar = $("calendar");
const modal = $("modal");
const closeModal = $("closeModal");
const adminAccessButton = $("adminAccessButton");
const loginPanel = $("loginPanel");
const loginForm = $("loginForm");
const loginStatus = $("loginStatus");
const adminPanel = $("adminPanel");
const adminLogoutButton = $("adminLogoutButton");

const giftTitle = $("giftTitle");
const giftMessage = $("giftMessage");
const giftFile = $("giftFile");
const musicFile = $("musicFile");
const musicStart = $("musicStart");
const musicEnd = $("musicEnd");
const preview = $("preview");
const modalDay = $("modalDay");
const saveGift = $("saveGift");
const saveStatus = $("saveStatus");
const viewerGift = $("viewerGift");
const viewTitle = $("viewTitle");
const viewMessage = $("viewMessage");
const musicPlayer = $("musicPlayer");
const musicAudio = $("musicAudio");
const adminEditor = $("adminEditor");

const coverStage = $("coverStage");
const dayStage = $("dayDesignStage");

let gifts = {};
let isAdmin = false;
let currentDay = null;
let currentFileURL = null;

let musicStopAt = null;
let musicStartAt = 0;
let songUrlCache = {};

let coverDesign = defaultCover();
let dayDesign = defaultDay();

let selectedObjectId = null;
let activeDesignKind = "cover";
let dragState = null;

function defaultCover() {
  return {
    background: "#fff0f3",
    eyebrow: "UN REGALO HECHO CON AMOR",
    title: "Un pedazo de nuestra\nhistoria",
    subtitle: "24 días, 24 recuerdos y un millón de razones para amarte.",
    titleFont: "'Playfair Display', serif",
    titleSize: 66,
    titleColor: "#613d49",
    objects: []
  };
}

function defaultDay() {
  return { background: "#fffaf9", objects: [] };
}

function newId() {
  return "obj-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
}

function localDateString() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function parseTime(value) {
  const s = String(value || "").trim();
  if (!s) return null;
  if (!/^\d{1,3}:[0-5]\d$/.test(s)) return NaN;

  const [minutes, seconds] = s.split(":").map(Number);
  return minutes * 60 + seconds;
}

function formatTime(total) {
  const n = Math.max(0, Number(total) || 0);
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
}

function safeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function showStatus(message) {
  $("calendarStatus").textContent = message;
}

function activeDesign() {
  return activeDesignKind === "cover" ? coverDesign : dayDesign;
}

function getDesign(kind) {
  return kind === "cover" ? coverDesign : dayDesign;
}

function getStage(kind) {
  return kind === "cover" ? coverStage : dayStage;
}

// Los mismos controles sirven para la portada y para cada sorpresa.
function moveObjectControls(kind) {
  const controls = $("objectControls");
  const host = $(kind === "cover" ? "coverObjectControlsHost" : "dayObjectControlsHost");
  if (host && controls && controls.parentElement !== host) host.appendChild(controls);
}

// Crear el panel de edición compartido para portada y sorpresas.
$("coverObjectControlsHost").innerHTML = '<div class="object-controls" id="objectControls" hidden>\n  <label>Texto del elemento\n    <input id="objectText" type="text" placeholder="Escribe tu frase">\n  </label>\n  <label>Tipografía\n    <select id="objectFont">\n      <option value="\'Playfair Display\', serif">Playfair Display</option>\n      <option value="\'DM Sans\', sans-serif">DM Sans</option>\n      <option value="\'Cormorant Garamond\', serif">Cormorant Garamond</option>\n      <option value="\'Great Vibes\', cursive">Great Vibes</option>\n      <option value="\'Lora\', serif">Lora</option>\n      <option value="\'Montserrat\', sans-serif">Montserrat</option>\n      <option value="\'Caveat\', cursive">Caveat</option>\n      <option value="Georgia, serif">Georgia</option>\n      <option value="Arial, sans-serif">Arial</option>\n    </select>\n  </label>\n  <label>Color <input type="color" id="objectColor" value="#bd687e"></label>\n  <label>Tamaño de letra <input type="range" id="objectSize" min="10" max="160" value="28"></label>\n  <label>Giro <input type="range" id="objectRotation" min="-180" max="180" value="0"></label>\n  <button type="button" id="bringForward">Traer adelante</button>\n  <button type="button" id="sendBackward">Enviar atrás</button>\n  <button type="button" id="deleteObject" class="delete-button">Eliminar seleccionado</button>\n</div>';

/* =========================
   ACCESO Y CALENDARIO
========================= */

adminAccessButton.addEventListener("click", () => {
  loginPanel.hidden = !loginPanel.hidden;

  if (!loginPanel.hidden) {
    loginStatus.textContent = "";
    $("adminEmail").focus();
  }
});

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  loginStatus.textContent = "Iniciando sesión... ♡";

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: $("adminEmail").value.trim(),
      password: $("adminPassword").value
    });

    if (error) throw error;

    if (data.user.id !== ADMIN_UID) {
      await db.auth.signOut();
      throw new Error("Esta cuenta no tiene permisos de administración.");
    }

    loginForm.reset();
    loginStatus.textContent = "";
    await loadGifts();

  } catch (error) {
    loginStatus.textContent = error.message || "No se pudo iniciar sesión.";
  }
});

adminLogoutButton.addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    showStatus("No se pudo cerrar sesión: " + error.message);
    return;
  }

  isAdmin = false;
  loginPanel.hidden = true;
  closeGift();
  await loadGifts();
});

async function loadGifts() {
  showStatus("Cargando nuestras sorpresas... ♡");

  try {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;

    isAdmin = !!sessionData.session &&
      sessionData.session.user.id === ADMIN_UID;

    updateAdminView();

    const { data, error } = await db
      .from("sorpresas")
      .select("*")
      .order("dia");

    if (error) throw error;

    gifts = {};
    (data || []).forEach(gift => {
      gifts[gift.dia] = gift;
    });

    createCalendar();
    showStatus("");
    preloadSongs();

    await loadDesign(0, "cover");

  } catch (error) {
    console.error(error);
    showStatus("Error al cargar las sorpresas: " + error.message);
    calendar.innerHTML = "";
  }
}

function updateAdminView() {
  adminPanel.hidden = !isAdmin;
  adminAccessButton.hidden = isAdmin;
  loginPanel.hidden = true;

  coverStage.classList.toggle("editing", isAdmin);
}

function createCalendar() {
  calendar.innerHTML = "";
  const today = localDateString();

  for (let day = 1; day <= 24; day++) {
    const button = document.createElement("button");
    button.className = "day";
    button.type = "button";
    button.innerHTML = `<span>${day}</span><span class="tiny-heart">♡</span>`;

    const gift = gifts[day];
    const unlocked = !!(
      gift &&
      gift.fecha_desbloqueo &&
      gift.fecha_desbloqueo <= today
    );

    if (isAdmin || (gift && unlocked)) {
      button.classList.add("has-gift");
      button.addEventListener("click", () => openGift(day));
    } else {
      button.disabled = true;
      button.title = "Esta sorpresa todavía no está disponible";
    }

    calendar.appendChild(button);
  }
}

/* =========================
   MÚSICA
========================= */

async function preloadSongs() {
  songUrlCache = {};

  const allowed = Object.values(gifts).filter(gift =>
    gift.musica_url &&
    (isAdmin || gift.fecha_desbloqueo <= localDateString())
  );

  await Promise.all(allowed.map(async gift => {
    try {
      const { data, error } = await db.storage
        .from("sorpresas")
        .createSignedUrl(gift.musica_url, 3600);

      if (!error && data?.signedUrl) {
        songUrlCache[gift.dia] = data.signedUrl;
      }
    } catch (error) {
      console.warn("No se pudo precargar canción", gift.dia, error);
    }
  }));
}

async function loadSong(gift, autoPlay = false) {
  let url = songUrlCache[gift.dia];

  if (!url) {
    const { data, error } = await db.storage
      .from("sorpresas")
      .createSignedUrl(gift.musica_url, 3600);

    if (error || !data?.signedUrl) {
      console.error(error);
      saveStatus.textContent = "No se pudo cargar la canción.";
      return;
    }

    url = data.signedUrl;
    songUrlCache[gift.dia] = url;
  }

  musicStartAt = Math.max(0, Number(gift.musica_inicio) || 0);
  musicStopAt = gift.musica_fin == null ? null : Number(gift.musica_fin);

  musicAudio.src = url;
  musicAudio.load();
  musicPlayer.hidden = false;

  if (autoPlay) {
    const playPromise = musicAudio.play();

    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        saveStatus.textContent =
          "Toca reproducir en el control de audio si tu navegador bloqueó el inicio automático ♡";
      });
    }
  }
}

function stopAndClearMusic() {
  musicAudio.pause();
  musicAudio.removeAttribute("src");
  musicAudio.load();

  musicPlayer.hidden = true;
  musicStopAt = null;
  musicStartAt = 0;
}

musicAudio.addEventListener("loadedmetadata", () => {
  if (musicStartAt > 0 && Number.isFinite(musicAudio.duration)) {
    musicAudio.currentTime = Math.min(
      musicStartAt,
      Math.max(0, musicAudio.duration - 0.1)
    );
  }
});

musicAudio.addEventListener("play", () => {
  if (
    musicAudio.currentTime < musicStartAt ||
    (musicStopAt !== null && musicAudio.currentTime >= musicStopAt)
  ) {
    musicAudio.currentTime = musicStartAt;
  }
});

musicAudio.addEventListener("timeupdate", () => {
  if (musicStopAt !== null && musicAudio.currentTime >= musicStopAt) {
    musicAudio.pause();
    musicAudio.currentTime = musicStartAt;
  }
});

/* =========================
   ABRIR Y CERRAR SORPRESAS
========================= */

async function openGift(day) {
  const gift = gifts[day] || {};

  if (!isAdmin && !gift.fecha_desbloqueo) return;

  currentDay = day;
  modalDay.textContent = `Día ${day}`;

  saveStatus.textContent = "";
  $("dayDesignStatus").textContent = "";

  viewerGift.hidden = isAdmin;
  adminEditor.hidden = !isAdmin;

  giftTitle.value = gift.titulo || "";
  giftMessage.value = gift.mensaje || "";
  giftFile.value = "";
  musicFile.value = "";

  musicStart.value = formatTime(gift.musica_inicio ?? 0);
  musicEnd.value = gift.musica_fin == null ? "" : formatTime(gift.musica_fin);

  stopAndClearMusic();

  if (currentFileURL) {
    URL.revokeObjectURL(currentFileURL);
    currentFileURL = null;
  }

  // ÚNICO CAMBIO: ocultar el espacio de medios cuando no hay archivo.
  preview.innerHTML = "";
  preview.style.display = "none";

  if (!isAdmin) {
    viewTitle.textContent = gift.titulo || "";
    viewMessage.textContent = gift.mensaje || "";
  }

  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");

  const songTask = gift.musica_url
    ? loadSong(gift, true)
    : Promise.resolve();

  const mediaPath = gift.imagen_url || gift.video_url || gift.audio_url;

  // Si existe imagen, video o audio, mostrar el espacio de medios.
  if (mediaPath) {
    preview.style.display = "";
    await showStoredMedia(mediaPath, gift);
  }

  await songTask;
  await loadDesign(day, "day");
}

function closeGift() {
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");

  stopAndClearMusic();

  if (currentFileURL) {
    URL.revokeObjectURL(currentFileURL);
    currentFileURL = null;
  }

  currentDay = null;
  selectedObjectId = null;
  $("objectControls").hidden = true;
  moveObjectControls("cover");
}

closeModal.addEventListener("click", closeGift);

modal.addEventListener("click", event => {
  if (event.target === modal) closeGift();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && modal.classList.contains("show")) {
    closeGift();
  }
});

/* =========================
   ARCHIVOS PRINCIPALES
========================= */

async function showStoredMedia(path, gift) {
  preview.style.display = "";
  preview.innerHTML = "<span>Cargando recuerdo... ♡</span>";

  const { data, error } = await db.storage
    .from("sorpresas")
    .createSignedUrl(path, 3600);

  if (error || !data?.signedUrl) {
    preview.textContent = "No se pudo cargar el archivo.";
    console.error(error);
    return;
  }

  const type = gift.video_url
    ? "video"
    : gift.audio_url
      ? "audio"
      : "image";

  showMedia(data.signedUrl, type);
}

function showMedia(url, type) {
  preview.style.display = "";
  preview.innerHTML = "";
  let element;

  if (type === "image") {
    element = document.createElement("img");
  } else if (type === "video") {
    element = document.createElement("video");
    element.controls = true;
  } else if (type === "audio") {
    element = document.createElement("audio");
    element.controls = true;
  } else {
    preview.textContent = "Archivo no compatible.";
    return;
  }

  element.src = url;
  preview.appendChild(element);
}

giftFile.addEventListener("change", () => {
  const file = giftFile.files[0];
  if (!file) return;

  if (currentFileURL) URL.revokeObjectURL(currentFileURL);

  currentFileURL = URL.createObjectURL(file);

  showMedia(
    currentFileURL,
    file.type.startsWith("video/")
      ? "video"
      : file.type.startsWith("audio/")
        ? "audio"
        : "image"
  );
});

/* =========================
   GUARDAR SORPRESA
========================= */

saveGift.addEventListener("click", async () => {
  if (!isAdmin || !currentDay) return;

  const start = parseTime(musicStart.value);
  const end = parseTime(musicEnd.value);

  if (Number.isNaN(start) || Number.isNaN(end)) {
    saveStatus.textContent =
      "Escribe los tiempos como mm:ss. Ejemplo: 01:15.";
    return;
  }

  if (end !== null && end <= start) {
    saveStatus.textContent =
      "El final debe ser mayor que el inicio de la canción.";
    return;
  }

  saveGift.disabled = true;
  saveStatus.textContent = "Guardando tu sorpresa... ♡";

  try {
    const previous = gifts[currentDay] || {};

    const updated = {
      dia: currentDay,
      titulo: giftTitle.value,
      mensaje: giftMessage.value,
      imagen_url: previous.imagen_url || null,
      video_url: previous.video_url || null,
      audio_url: previous.audio_url || null,
      musica_url: previous.musica_url || null,
      musica_inicio: start ?? 0,
      musica_fin: end
    };

    const file = giftFile.files[0];

    if (file) {
      if (
        !file.type.startsWith("image/") &&
        !file.type.startsWith("video/") &&
        !file.type.startsWith("audio/")
      ) {
        throw new Error("El archivo del recuerdo no es compatible.");
      }

      const path = `${currentDay}/${Date.now()}-${safeName(file.name)}`;

      const { error } = await db.storage
        .from("sorpresas")
        .upload(path, file);

      if (error) {
        throw new Error("Error al subir el recuerdo: " + error.message);
      }

      updated.imagen_url = null;
      updated.video_url = null;
      updated.audio_url = null;

      if (file.type.startsWith("image/")) updated.imagen_url = path;
      else if (file.type.startsWith("video/")) updated.video_url = path;
      else updated.audio_url = path;
    }

    const song = musicFile.files[0];

    if (song) {
      if (!song.type.startsWith("audio/")) {
        throw new Error("El archivo de música debe ser un audio.");
      }

      const path =
        `${currentDay}/music-${Date.now()}-${safeName(song.name)}`;

      const { error } = await db.storage
        .from("sorpresas")
        .upload(path, song);

      if (error) {
        throw new Error("Error al subir la canción: " + error.message);
      }

      updated.musica_url = path;
    }

    if (!updated.musica_url) {
      updated.musica_inicio = 0;
      updated.musica_fin = null;
    }

    const { data, error } = await db
      .from("sorpresas")
      .update({
        titulo: updated.titulo,
        mensaje: updated.mensaje,
        imagen_url: updated.imagen_url,
        video_url: updated.video_url,
        audio_url: updated.audio_url,
        musica_url: updated.musica_url,
        musica_inicio: updated.musica_inicio,
        musica_fin: updated.musica_fin
      })
      .eq("dia", currentDay)
      .select()
      .single();

    if (error) throw new Error("No se pudo guardar: " + error.message);

    gifts[currentDay] = data;
    createCalendar();

    saveStatus.textContent = "¡Tu sorpresa quedó guardada! ♡";

    songUrlCache[currentDay] = null;

    if (data.musica_url) await loadSong(data, false);
    else stopAndClearMusic();

    preloadSongs();

  } catch (error) {
    console.error(error);
    saveStatus.textContent = error.message || "Ocurrió un error al guardar.";
  } finally {
    saveGift.disabled = false;
  }
});

/* =========================
   PORTADA: TEXTOS
========================= */

function applyCoverFields() {
  $("coverEyebrow").textContent = coverDesign.eyebrow || "";
  $("coverTitle").textContent = coverDesign.title || "";
  $("coverSubtitle").textContent = coverDesign.subtitle || "";

  $("coverTitle").style.fontFamily =
    coverDesign.titleFont || "'Playfair Display', serif";

  $("coverTitle").style.fontSize =
    `clamp(20px, ${Number(coverDesign.titleSize) || 66}px, 100px)`;

  $("coverTitle").style.color = coverDesign.titleColor || "var(--text)";
}

function syncCoverInputs() {
  $("coverEyebrowInput").value = coverDesign.eyebrow || "";
  $("coverTitleInput").value = coverDesign.title || "";
  $("coverSubtitleInput").value = coverDesign.subtitle || "";
  $("coverFont").value = coverDesign.titleFont || "'Playfair Display', serif";
  $("coverTitleSize").value = coverDesign.titleSize || 66;
  $("coverTitleColor").value = coverDesign.titleColor || "#613d49";
  $("coverBg").value = coverDesign.background || "#fff0f3";
}

$("coverEyebrowInput").addEventListener("input", event => {
  coverDesign.eyebrow = event.target.value;
  applyCoverFields();
});

$("coverTitleInput").addEventListener("input", event => {
  coverDesign.title = event.target.value;
  applyCoverFields();
});

$("coverSubtitleInput").addEventListener("input", event => {
  coverDesign.subtitle = event.target.value;
  applyCoverFields();
});

$("coverFont").addEventListener("change", event => {
  coverDesign.titleFont = event.target.value;
  applyCoverFields();
});

$("coverTitleSize").addEventListener("input", event => {
  coverDesign.titleSize = Number(event.target.value);
  applyCoverFields();
});

$("coverTitleColor").addEventListener("input", event => {
  coverDesign.titleColor = event.target.value;
  applyCoverFields();
});

/* =========================
   CARGAR DISEÑOS
========================= */

async function loadDesign(day, kind) {
  activeDesignKind = kind;
  selectedObjectId = null;
  moveObjectControls(kind);

  if (kind === "cover") coverDesign = defaultCover();
  else dayDesign = defaultDay();

  const { data, error } = await db
    .from("disenos_calendario")
    .select("elementos")
    .eq("dia", day)
    .maybeSingle();

  if (error) {
    console.error("Error leyendo diseño:", error);
    if (kind === "cover") {
      applyCoverFields();
      renderDesign("cover");
    } else {
      renderDesign("day");
    }

    if (isAdmin) {
      $(kind === "cover" ? "coverStatus" : "dayDesignStatus").textContent =
        "No se pudo cargar el diseño guardado: " + error.message;
    }
    return;
  }

  const raw = data?.elementos || {};

  if (kind === "cover") {
    coverDesign = {
      ...defaultCover(),
      ...raw,
      objects: Array.isArray(raw.objects) ? raw.objects : []
    };

    syncCoverInputs();
    applyCoverFields();

  } else {
    dayDesign = {
      ...defaultDay(),
      ...raw,
      objects: Array.isArray(raw.objects) ? raw.objects : []
    };

    $("dayBg").value = dayDesign.background || "#fffaf9";
  }

  await refreshDesignUrls(kind);
  renderDesign(kind);
}

/* =========================
   MOSTRAR ELEMENTOS
========================= */

function renderDesign(kind) {
  moveObjectControls(kind);
  const stage = getStage(kind);
  const design = getDesign(kind);

  stage.querySelectorAll(".design-object").forEach(element => {
    element.remove();
  });

  stage.style.background = design.background || "transparent";

  if (kind === "day") {
    $("dayDesignSection").hidden =
      !isAdmin && design.objects.length === 0;
  }

  design.objects.forEach(obj => {
    const element = document.createElement("div");

    element.className = "design-object";
    element.dataset.id = obj.id;

    element.style.left = (obj.x ?? 10) + "%";
    element.style.top = (obj.y ?? 10) + "%";
    element.style.width = (obj.w ?? 25) + "%";
    element.style.height = (obj.h ?? 18) + "%";
    element.style.transform = `rotate(${obj.rotation || 0}deg)`;
    element.style.zIndex = obj.z || 1;

    if (obj.type === "image") {
      const img = document.createElement("img");
      img.alt = "Imagen decorativa";
      img.draggable = false;
      img.src = obj.url || obj.src || "";
      element.appendChild(img);

    } else if (obj.type === "sticker") {
      const span = document.createElement("span");
      span.className = "sticker";
      span.textContent = obj.text || "♡";
      span.style.fontSize = (obj.fontSize || 52) + "px";
      element.appendChild(span);

    } else {
      const span = document.createElement("span");
      span.className = "object-text";
      span.textContent = obj.text || "Escribe aquí";
      span.style.color = obj.color || "#bd687e";
      span.style.fontSize = (obj.fontSize || 28) + "px";
      span.style.fontFamily = obj.fontFamily || "'Playfair Display', serif";
      element.appendChild(span);
    }

    if (isAdmin) {
      element.addEventListener("pointerdown", event => {
        if (event.target.classList.contains("resize-handle")) return;
        startDrag(event, obj, kind);
      });

      element.addEventListener("click", event => {
        event.stopPropagation();
        selectObject(obj.id, kind);
      });

      if (
        selectedObjectId === obj.id &&
        activeDesignKind === kind
      ) {
        element.classList.add("selected");

        ["nw", "ne", "sw", "se"].forEach(corner => {
          const handle = document.createElement("span");
          handle.className = `resize-handle ${corner}`;

          handle.addEventListener("pointerdown", event => {
            startResize(event, obj, kind, corner);
          });

          element.appendChild(handle);
        });
      }
    }

    stage.appendChild(element);
  });

  updateObjectControls();
}

function selectObject(id, kind) {
  activeDesignKind = kind;
  selectedObjectId = id;
  renderDesign(kind);
}

function updateObjectControls() {
  const obj = selectedObjectId
    ? getDesign(activeDesignKind).objects.find(item => item.id === selectedObjectId)
    : null;

  $("objectControls").hidden = !isAdmin || !obj;

  if (!obj) return;

  $("objectText").value = obj.text || "";
  $("objectFont").value = obj.fontFamily || "'Playfair Display', serif";
  $("objectColor").value = obj.color || "#bd687e";
  $("objectSize").value = obj.fontSize || 28;
  $("objectRotation").value = obj.rotation || 0;

  $("objectText").disabled = obj.type === "image";
  $("objectFont").disabled = obj.type !== "text";
  $("objectColor").disabled = obj.type !== "text";
  $("objectSize").disabled = !["text", "sticker"].includes(obj.type);
}

/* =========================
   MOVER Y CAMBIAR TAMAÑO
========================= */

function startDrag(event, obj, kind) {
  if (!isAdmin) return;

  event.preventDefault();
  event.stopPropagation();

  selectObject(obj.id, kind);

  const rect = getStage(kind).getBoundingClientRect();

  dragState = {
    mode: "move",
    id: obj.id,
    kind,
    startX: event.clientX,
    startY: event.clientY,
    startLeft: obj.x ?? 10,
    startTop: obj.y ?? 10,
    rect
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", endPointer);
  window.addEventListener("pointercancel", endPointer);
}

function startResize(event, obj, kind, corner) {
  if (!isAdmin) return;

  event.preventDefault();
  event.stopPropagation();

  const rect = getStage(kind).getBoundingClientRect();

  dragState = {
    mode: "resize",
    id: obj.id,
    kind,
    corner,
    startX: event.clientX,
    startY: event.clientY,
    startW: obj.w ?? 25,
    startH: obj.h ?? 18,
    startLeft: obj.x ?? 10,
    startTop: obj.y ?? 10,
    rect
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", endPointer);
  window.addEventListener("pointercancel", endPointer);
}

function onPointerMove(event) {
  if (!dragState) return;

  const design = getDesign(dragState.kind);
  const obj = design.objects.find(item => item.id === dragState.id);
  if (!obj) return;

  const dx =
    (event.clientX - dragState.startX) /
    dragState.rect.width * 100;

  const dy =
    (event.clientY - dragState.startY) /
    dragState.rect.height * 100;

  if (dragState.mode === "move") {
    obj.x = Math.max(0, Math.min(100, dragState.startLeft + dx));
    obj.y = Math.max(0, Math.min(100, dragState.startTop + dy));

  } else {
    const corner = dragState.corner;
    const changeX = corner.includes("w") ? -dx : dx;
    const changeY = corner.includes("n") ? -dy : dy;

    obj.w = Math.max(5, Math.min(100, dragState.startW + changeX));
    obj.h = Math.max(5, Math.min(100, dragState.startH + changeY));

    if (corner.includes("w")) {
      obj.x = dragState.startLeft + (dragState.startW - obj.w);
    }

    if (corner.includes("n")) {
      obj.y = dragState.startTop + (dragState.startH - obj.h);
    }
  }

  const stage = getStage(dragState.kind);
  const element = Array.from(stage.querySelectorAll(".design-object"))
    .find(node => node.dataset.id === obj.id);
  if (element) {
    element.style.left = obj.x + "%";
    element.style.top = obj.y + "%";
    element.style.width = obj.w + "%";
    element.style.height = obj.h + "%";
  }
}

function endPointer() {
  const completed = dragState;
  dragState = null;
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", endPointer);
  window.removeEventListener("pointercancel", endPointer);
  if (completed) renderDesign(completed.kind);
}

/* =========================
   AGREGAR TEXTO Y STICKERS
========================= */

function addText(kind) {
  const text = prompt("Escribe el texto que quieres agregar:");
  if (!text) return;

  const design = getDesign(kind);

  const obj = {
    id: newId(),
    type: "text",
    text,
    x: 30,
    y: 30,
    w: 40,
    h: 18,
    color: "#bd687e",
    fontSize: 28,
    fontFamily: "'Playfair Display', serif",
    rotation: 0,
    z: nextZ(design)
  };

  design.objects.push(obj);
  selectObject(obj.id, kind);
}

function addSticker(kind) {
  const text = prompt("Escribe un emoji para agregarlo como sticker independiente:", "♡");
  if (!text) return;

  const design = getDesign(kind);

  const obj = {
    id: newId(),
    type: "sticker",
    text,
    x: 35,
    y: 35,
    w: 18,
    h: 18,
    fontSize: 52,
    rotation: 0,
    z: nextZ(design)
  };

  design.objects.push(obj);
  selectObject(obj.id, kind);
}

function nextZ(design) {
  return design.objects.reduce((max, obj) => Math.max(max, Number(obj.z) || 1), 0) + 1;
}

/* =========================
   SUBIR FOTOS DESDE EL EQUIPO
========================= */

async function addImages(files, kind) {
  if (!files?.length || !isAdmin) return;

  const design = getDesign(kind);
  const day = kind === "cover" ? 0 : currentDay;

  if (kind === "day" && !day) return;

  const status = $(kind === "cover" ? "coverStatus" : "dayDesignStatus");
  status.textContent = "Subiendo tus fotos... ♡";

  try {
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;

      const path = `${day}/${Date.now()}-${safeName(file.name)}`;

      const { error: uploadError } = await db.storage
        .from("disenos")
        .upload(path, file);

      if (uploadError) throw uploadError;

      const { data, error } = await db.storage
        .from("disenos")
        .createSignedUrl(path, 3600);

      if (error) throw error;

      design.objects.push({
        id: newId(),
        type: "image",
        path,
        url: data.signedUrl,
        x: 25,
        y: 25,
        w: 35,
        h: 30,
        rotation: 0,
        z: nextZ(design)
      });
    }

    const last = design.objects[design.objects.length - 1];

    if (last) selectObject(last.id, kind);
    else renderDesign(kind);

    status.textContent = "Foto añadida. Puedes moverla y cambiar su tamaño ♡";

  } catch (error) {
    console.error(error);
    status.textContent = "No se pudieron subir las fotos: " + error.message;
  }
}

/* =========================
   IMÁGENES DE INTERNET
========================= */

function addInternetImage(kind) {
  if (!isAdmin) return;

  const input = $(kind === "cover" ? "coverImageUrl" : "dayImageUrl");
  const status = $(kind === "cover" ? "coverStatus" : "dayDesignStatus");
  const rawUrl = input.value.trim();

  if (!rawUrl) {
    status.textContent = "Primero pega el enlace de la imagen.";
    input.focus();
    return;
  }

  let parsed;

  try {
    parsed = new URL(rawUrl);
  } catch {
    status.textContent = "El enlace no parece válido. Revisa que esté completo.";
    return;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    status.textContent = "El enlace debe comenzar con https:// o http://";
    return;
  }

  const design = getDesign(kind);
  const testImage = new Image();

  status.textContent = "Comprobando la imagen... ♡";

  testImage.onload = () => {
    const obj = {
      id: newId(),
      type: "image",
      src: parsed.href,
      x: 25,
      y: 25,
      w: 35,
      h: 30,
      rotation: 0,
      z: nextZ(design)
    };

    design.objects.push(obj);
    input.value = "";

    selectObject(obj.id, kind);
    status.textContent = "¡Imagen agregada! Recuerda guardar el diseño ♡";
  };

  testImage.onerror = () => {
    status.textContent =
      "No se pudo cargar. Necesitas el enlace directo de la imagen, no el enlace de la página donde aparece. También puede ser que esa página bloquee imágenes externas.";
  };

  testImage.src = parsed.href;
}

/* =========================
   CONTROLES DEL OBJETO
========================= */

function getSelectedObject() {
  if (!selectedObjectId) return null;

  return getDesign(activeDesignKind).objects.find(
    obj => obj.id === selectedObjectId
  ) || null;
}

$("objectText").addEventListener("input", event => {
  const obj = getSelectedObject();

  if (obj && (obj.type === "text" || obj.type === "sticker")) {
    obj.text = event.target.value;
    renderDesign(activeDesignKind);
  }
});

$("objectFont").addEventListener("change", event => {
  const obj = getSelectedObject();

  if (obj && obj.type === "text") {
    obj.fontFamily = event.target.value;
    renderDesign(activeDesignKind);
  }
});

$("objectColor").addEventListener("input", event => {
  const obj = getSelectedObject();

  if (obj && obj.type === "text") {
    obj.color = event.target.value;
    renderDesign(activeDesignKind);
  }
});

$("objectSize").addEventListener("input", event => {
  const obj = getSelectedObject();

  if (obj && ["text", "sticker"].includes(obj.type)) {
    obj.fontSize = Number(event.target.value);
    renderDesign(activeDesignKind);
  }
});

$("objectRotation").addEventListener("input", event => {
  const obj = getSelectedObject();

  if (obj) {
    obj.rotation = Number(event.target.value);
    renderDesign(activeDesignKind);
  }
});

$("bringForward").addEventListener("click", () => {
  const obj = getSelectedObject();
  if (!obj) return;

  obj.z = nextZ(activeDesign());
  renderDesign(activeDesignKind);
});

$("sendBackward").addEventListener("click", () => {
  const obj = getSelectedObject();
  if (!obj) return;

  obj.z = 0;
  activeDesign().objects
    .filter(item => item.id !== obj.id)
    .forEach((item, index) => {
      item.z = index + 1;
    });

  renderDesign(activeDesignKind);
});

$("deleteObject").addEventListener("click", () => {
  const design = activeDesign();

  design.objects = design.objects.filter(
    obj => obj.id !== selectedObjectId
  );

  selectedObjectId = null;
  renderDesign(activeDesignKind);
});

/* =========================
   GUARDAR DISEÑOS
========================= */

async function saveDesign(kind) {
  if (!isAdmin) return;

  const design = getDesign(kind);
  const day = kind === "cover" ? 0 : currentDay;
  const status = $(kind === "cover" ? "coverStatus" : "dayDesignStatus");
  const button = $(kind === "cover" ? "saveCoverDesign" : "saveDayDesign");

  if (day === null || day === undefined) {
    status.textContent = "Abre primero una sorpresa del calendario.";
    return;
  }

  button.disabled = true;
  status.textContent = "Guardando diseño... ♡";

  try {
    const cleanObjects = design.objects.map(obj => {
      const copy = { ...obj };
      delete copy.url;
      return copy;
    });

    const clean = {
      background: design.background || "#fffaf9",
      objects: cleanObjects
    };

    if (kind === "cover") {
      clean.eyebrow = coverDesign.eyebrow;
      clean.title = coverDesign.title;
      clean.subtitle = coverDesign.subtitle;
      clean.titleFont = coverDesign.titleFont;
      clean.titleSize = coverDesign.titleSize;
      clean.titleColor = coverDesign.titleColor;
    }

    const { error } = await db
      .from("disenos_calendario")
      .upsert({
        dia: day,
        elementos: clean,
        actualizado_en: new Date().toISOString()
      }, { onConflict: "dia" });

    if (error) throw error;

    status.textContent = "¡Diseño guardado correctamente! ♡";

  } catch (error) {
    console.error("Error guardando diseño:", error);
    status.textContent = "No se pudo guardar: " + error.message;
  } finally {
    button.disabled = false;
  }
}

/* =========================
   RECUPERAR ENLACES DE FOTOS SUBIDAS
========================= */

async function refreshDesignUrls(kind) {
  const design = getDesign(kind);

  for (const obj of design.objects) {
    if (obj.type === "image" && obj.path) {
      const { data, error } = await db.storage
        .from("disenos")
        .createSignedUrl(obj.path, 3600);

      if (!error && data?.signedUrl) {
        obj.url = data.signedUrl;
      } else {
        console.warn("No se pudo recuperar la foto:", obj.path, error);
      }
    }
  }
}

/* =========================
   BOTONES DE PORTADA
========================= */

$("coverAddText").addEventListener("click", () => addText("cover"));
$("coverAddSticker").addEventListener("click", () => addSticker("cover"));
$("coverAddInternet").addEventListener("click", () => addInternetImage("cover"));

$("coverImages").addEventListener("change", event => {
  addImages(event.target.files, "cover");
  event.target.value = "";
});

$("saveCoverDesign").addEventListener("click", () => saveDesign("cover"));

$("coverBg").addEventListener("input", event => {
  coverDesign.background = event.target.value;
  renderDesign("cover");
});

/* =========================
   BOTONES DE CADA DÍA
========================= */

$("dayAddText").addEventListener("click", () => addText("day"));
$("dayAddSticker").addEventListener("click", () => addSticker("day"));
$("dayAddInternet").addEventListener("click", () => addInternetImage("day"));

$("dayImages").addEventListener("change", event => {
  addImages(event.target.files, "day");
  event.target.value = "";
});

$("saveDayDesign").addEventListener("click", () => saveDesign("day"));

$("dayBg").addEventListener("input", event => {
  dayDesign.background = event.target.value;
  renderDesign("day");
});

/* =========================
   CLIC EN ZONA VACÍA
========================= */

coverStage.addEventListener("click", event => {
  if (event.target === coverStage) {
    selectedObjectId = null;
    renderDesign("cover");
  }
});

dayStage.addEventListener("click", event => {
  if (event.target === dayStage) {
    selectedObjectId = null;
    renderDesign("day");
  }
});

/* =========================
   PERSONALIZAR COLORES GENERALES
========================= */

const colorSettings = [
  ["bgColor", "--bg"],
  ["cardColor", "--card"],
  ["accentColor", "--accent"],
  ["textColor", "--text"]
];

colorSettings.forEach(([id, variable]) => {
  const input = $(id);
  if (!input) return;

  const saved = localStorage.getItem(variable);

  if (saved) {
    input.value = saved;
    document.documentElement.style.setProperty(variable, saved);
  }

  input.addEventListener("input", () => {
    document.documentElement.style.setProperty(variable, input.value);
    localStorage.setItem(variable, input.value);
  });
});

/* =========================
   INICIAR
========================= */

loadGifts();
