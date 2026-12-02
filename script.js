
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

let coverDesign = {
  background: "#fff0f3",
  eyebrow: "UN REGALO HECHO CON AMOR",
  title: "Un pedazo de nuestra\nhistoria",
  subtitle: "24 días, 24 recuerdos y un millón de razones para amarte.",
  titleFont: "'Playfair Display', serif",
  titleSize: 66,
  titleColor: "#613d49",
  objects: []
};

let dayDesign = { background: "#fffaf9", objects: [] };

let selectedObjectId = null;
let activeDesignKind = "day";
let dragState = null;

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

function showStatus(message) {
  $("calendarStatus").textContent = message;
}

function safeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function newId() {
  return "obj-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
}

function activeDesign() {
  return activeDesignKind === "cover" ? coverDesign : dayDesign;
}

function activeStage() {
  return activeDesignKind === "cover" ? coverStage : dayStage;
}

/* =========================
   ACCESO Y CARGA DEL CALENDARIO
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

  if (isAdmin) {
    $("coverEyebrowInput").value = coverDesign.eyebrow;
    $("coverTitleInput").value = coverDesign.title;
    $("coverSubtitleInput").value = coverDesign.subtitle;
    $("coverFont").value = coverDesign.titleFont;
    $("coverTitleSize").value = coverDesign.titleSize;
    $("coverTitleColor").value = coverDesign.titleColor;
  }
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
  musicStopAt = gift.musica_fin == null
    ? null
    : Number(gift.musica_fin);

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
  musicEnd.value = gift.musica_fin == null
    ? ""
    : formatTime(gift.musica_fin);

  stopAndClearMusic();

  if (currentFileURL) {
    URL.revokeObjectURL(currentFileURL);
    currentFileURL = null;
  }

  preview.innerHTML = "<span>♡ Tu sorpresa aparecerá aquí ♡</span>";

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

  if (mediaPath) {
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
   GUARDAR SORPRESA Y MÚSICA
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

      const path =
        `${currentDay}/${Date.now()}-${safeName(file.name)}`;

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

    if (error) {
      throw new Error("No se pudo guardar: " + error.message);
    }

    gifts[currentDay] = data;
    createCalendar();

    saveStatus.textContent = "¡Tu sorpresa quedó guardada! ♡";

    songUrlCache[currentDay] = null;

    if (data.musica_url) {
      await loadSong(data, false);
    } else {
      stopAndClearMusic();
    }

    preloadSongs();

    if (!isAdmin) {
      viewTitle.textContent = data.titulo || "";
      viewMessage.textContent = data.mensaje || "";
    }

  } catch (error) {
    console.error(error);
    saveStatus.textContent =
      error.message || "Ocurrió un error al guardar.";
  } finally {
    saveGift.disabled = false;
  }
});

/* =========================
   PORTADA: TEXTOS EDITABLES
========================= */

function applyCoverFields() {
  $("coverEyebrow").textContent = coverDesign.eyebrow || "";
  $("coverTitle").textContent = coverDesign.title || "";
  $("coverSubtitle").textContent = coverDesign.subtitle || "";

  $("coverTitle").style.fontFamily =
    coverDesign.titleFont || "'Playfair Display', serif";

  $("coverTitle").style.fontSize =
    `clamp(20px, ${Number(coverDesign.titleSize) || 66}px, 100px)`;

  $("coverTitle").style.color =
    coverDesign.titleColor || "var(--text)";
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
   CARGAR Y MOSTRAR DISEÑOS
========================= */

async function loadDesign(day, kind) {
  activeDesignKind = kind;
  selectedObjectId = null;

  if (kind === "cover") {
    coverDesign = {
      ...coverDesign,
      objects: []
    };
  } else {
    dayDesign = { background: "#fffaf9", objects: [] };
  }

  const { data, error } = await db
    .from("disenos_calendario")
    .select("elementos")
    .eq("dia", day)
    .maybeSingle();

  if (error) {
    console.warn("No se pudo leer el diseño", error);
    renderDesign(kind);
    return;
  }

  const raw = data?.elementos || {};

  if (kind === "cover") {
    coverDesign = {
      ...coverDesign,
      ...raw,
      background: raw.background || "#fff0f3",
      objects: Array.isArray(raw.objects) ? raw.objects : []
    };

    $("coverEyebrowInput").value = coverDesign.eyebrow || "";
    $("coverTitleInput").value = coverDesign.title || "";
    $("coverSubtitleInput").value = coverDesign.subtitle || "";
    $("coverFont").value = coverDesign.titleFont ||
      "'Playfair Display', serif";
    $("coverTitleSize").value = coverDesign.titleSize || 66;
    $("coverTitleColor").value = coverDesign.titleColor || "#613d49";
    $("coverBg").value = coverDesign.background;

    applyCoverFields();

  } else {
    dayDesign = {
      background: raw.background || "#fffaf9",
      objects: Array.isArray(raw.objects) ? raw.objects : []
    };

    $("dayBg").value = dayDesign.background;
  }

  await refreshDesignUrls(kind);
  renderDesign(kind);
}

function renderDesign(kind) {
  const stage = kind === "cover" ? coverStage : dayStage;
  const design = kind === "cover" ? coverDesign : dayDesign;

  stage.querySelectorAll(".design-object").forEach(element => {
    element.remove();
  });

  stage.style.background = design.background || "transparent";

  if (kind === "day") {
    $("dayDesignSection").hidden =
      !design.objects || design.objects.length === 0;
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
      img.src = obj.src || obj.url || "";
      element.appendChild(img);

    } else if (obj.type === "sticker") {
      const span = document.createElement("span");
      span.className = "sticker";
      span.textContent = obj.text || "♡";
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
        startDrag(event, obj, kind);
      });

      element.addEventListener("click", event => {
        event.stopPropagation();
        selectObject(obj.id, kind);
      });

      element.addEventListener("dblclick", event => {
        event.stopPropagation();

        if (obj.type === "text" || obj.type === "sticker") {
          const newText = prompt("Modifica el texto:", obj.text || "");
          if (newText !== null) {
            obj.text = newText;
            renderDesign(kind);
            selectObject(obj.id, kind);
          }
        }
      });

      if (
        selectedObjectId === obj.id &&
        activeDesignKind === kind
      ) {
        element.classList.add("selected");

        const handle = document.createElement("span");
        handle.className = "resize-handle";
        handle.addEventListener("pointerdown", event => {
          startResize(event, obj, kind);
        });

        element.appendChild(handle);
      }
    }

    stage.appendChild(element);
  });

  if (isAdmin && selectedObjectId) {
    const selected = design.objects.find(
      obj => obj.id === selectedObjectId
    );

    $("objectControls").hidden = !selected;

    if (selected) {
      $("objectFont").value =
        selected.fontFamily || "'Playfair Display', serif";
      $("objectColor").value = selected.color || "#bd687e";
      $("objectSize").value = selected.fontSize || 28;
      $("objectRotation").value = selected.rotation || 0;
    }
  } else {
    $("objectControls").hidden = true;
  }

  if (kind === "day" && design.objects.length === 0) {
    $("dayDesignSection").hidden = true;
  }
}

/* =========================
   SELECCIONAR ELEMENTOS
========================= */

function selectObject(id, kind) {
  activeDesignKind = kind;
  selectedObjectId = id;

  const design = kind === "cover" ? coverDesign : dayDesign;
  const obj = design.objects.find(item => item.id === id);

  $("objectControls").hidden = !isAdmin || !obj;

  if (obj) {
    $("objectFont").value =
      obj.fontFamily || "'Playfair Display', serif";
    $("objectColor").value = obj.color || "#bd687e";
    $("objectSize").value = obj.fontSize || 28;
    $("objectRotation").value = obj.rotation || 0;
  }

  renderDesign(kind);
}

/* =========================
   MOVER ELEMENTOS
========================= */

function startDrag(event, obj, kind) {
  if (!isAdmin) return;
  if (event.target.classList.contains("resize-handle")) return;

  event.preventDefault();
  event.stopPropagation();

  selectObject(obj.id, kind);

  const stage = kind === "cover" ? coverStage : dayStage;
  const rect = stage.getBoundingClientRect();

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
  window.addEventListener("pointerup", endPointer, { once: true });
}

function startResize(event, obj, kind) {
  if (!isAdmin) return;

  event.preventDefault();
  event.stopPropagation();

  const stage = kind === "cover" ? coverStage : dayStage;
  const rect = stage.getBoundingClientRect();

  dragState = {
    mode: "resize",
    id: obj.id,
    kind,
    startX: event.clientX,
    startY: event.clientY,
    startW: obj.w ?? 25,
    startH: obj.h ?? 18,
    rect
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", endPointer, { once: true });
}

function onPointerMove(event) {
  if (!dragState) return;

  const design = dragState.kind === "cover"
    ? coverDesign
    : dayDesign;

  const obj = design.objects.find(item => item.id === dragState.id);
  if (!obj) return;

  const dx =
    (event.clientX - dragState.startX) /
    dragState.rect.width * 100;

  const dy =
    (event.clientY - dragState.startY) /
    dragState.rect.height * 100;

  if (dragState.mode === "move") {
    obj.x = Math.max(0, Math.min(98, dragState.startLeft + dx));
    obj.y = Math.max(0, Math.min(98, dragState.startTop + dy));
  } else {
    obj.w = Math.max(5, Math.min(100, dragState.startW + dx));
    obj.h = Math.max(5, Math.min(100, dragState.startH + dy));
  }

  renderDesign(dragState.kind);
}

function endPointer() {
  dragState = null;
  window.removeEventListener("pointermove", onPointerMove);
}

/* =========================
   AGREGAR TEXTOS Y STICKERS
========================= */

function addText(kind) {
  const text = prompt("¿Qué frase quieres agregar?");
  if (!text) return;

  const design = kind === "cover" ? coverDesign : dayDesign;

  const obj = {
    id: newId(),
    type: "text",
    text,
    x: 12,
    y: 18,
    w: 42,
    h: 18,
    color: "#bd687e",
    fontSize: 28,
    fontFamily: "'Playfair Display', serif",
    rotation: 0,
    z: design.objects.length + 1
  };

  design.objects.push(obj);
  activeDesignKind = kind;
  selectedObjectId = obj.id;

  renderDesign(kind);
  selectObject(obj.id, kind);
}

function addSticker(kind) {
  const text = prompt(
    "Escribe un sticker o emoji:",
    "♡ ✨ 🌷 🦋 💌"
  );

  if (!text) return;

  const design = kind === "cover" ? coverDesign : dayDesign;

  const obj = {
    id: newId(),
    type: "sticker",
    text,
    x: 65,
    y: 18,
    w: 18,
    h: 18,
    rotation: 0,
    z: design.objects.length + 1
  };

  design.objects.push(obj);
  activeDesignKind = kind;
  selectedObjectId = obj.id;

  renderDesign(kind);
  selectObject(obj.id, kind);
}

/* =========================
   AGREGAR FOTOS DEL DISPOSITIVO
========================= */

async function addImages(files, kind) {
  if (!files?.length || !isAdmin) return;

  const design = kind === "cover" ? coverDesign : dayDesign;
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

      const index = design.objects.length;

      design.objects.push({
        id: newId(),
        type: "image",
        path,
        url: data.signedUrl,
        x: 8 + (index % 3) * 8,
        y: 10 + (index % 4) * 7,
        w: 36,
        h: 30,
        rotation: 0,
        z: index + 1
      });
    }

    activeDesignKind = kind;
    selectedObjectId = null;

    renderDesign(kind);
    status.textContent = "Fotos añadidas. Puedes moverlas y guardarlas ♡";

  } catch (error) {
    console.error(error);
    status.textContent =
      "No se pudieron subir las fotos: " + error.message;
  }
}

/* =========================
   AGREGAR IMÁGENES DE INTERNET
========================= */

function addInternetImage(kind) {
  if (!isAdmin) return;

  const url = prompt(
    "Pega el enlace directo de la imagen de internet:"
  );

  if (!url) return;

  let parsed;

  try {
    parsed = new URL(url.trim());
  } catch {
    alert("El enlace no parece válido.");
    return;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    alert("El enlace debe comenzar con https:// o http://");
    return;
  }

  const design = kind === "cover" ? coverDesign : dayDesign;

  const obj = {
    id: newId(),
    type: "image",
    src: parsed.href,
    x: 20,
    y: 20,
    w: 36,
    h: 30,
    rotation: 0,
    z: design.objects.length + 1
  };

  const testImage = new Image();

  testImage.onload = () => {
    design.objects.push(obj);
    activeDesignKind = kind;
    selectedObjectId = obj.id;

    renderDesign(kind);
    selectObject(obj.id, kind);

    $(kind === "cover" ? "coverStatus" : "dayDesignStatus")
      .textContent = "Imagen añadida. Recuerda guardar el diseño ♡";
  };

  testImage.onerror = () => {
    alert(
      "No se pudo mostrar esta imagen. Prueba con un enlace directo a un archivo de imagen. Algunos sitios bloquean que sus imágenes se muestren fuera de su página."
    );
  };

  testImage.src = parsed.href;
}

/* =========================
   GUARDAR DISEÑOS EN SUPABASE
========================= */

async function saveDesign(kind) {
  if (!isAdmin) return;

  const design = kind === "cover" ? coverDesign : dayDesign;
  const day = kind === "cover" ? 0 : currentDay;

  const status = $(
    kind === "cover" ? "coverStatus" : "dayDesignStatus"
  );

  if (day === null || day === undefined) {
    status.textContent = "Abre primero un día del calendario.";
    return;
  }

  status.textContent = "Guardando diseño... ♡";

  try {
    const cleanObjects = design.objects.map(obj => {
      const copy = { ...obj };

      // No guardar enlaces temporales firmados.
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
        dia,
        elementos: clean,
        actualizado_en: new Date().toISOString()
      }, { onConflict: "dia" });

    if (error) throw error;

    status.textContent = "¡Diseño guardado correctamente! ♡";

  } catch (error) {
    console.error(error);
    status.textContent =
      "No se pudo guardar el diseño: " + error.message;
  }
}

async function refreshDesignUrls(kind) {
  const design = kind === "cover" ? coverDesign : dayDesign;

  for (const obj of design.objects) {
    if (obj.type === "image" && obj.path) {
      const { data, error } = await db.storage
        .from("disenos")
        .createSignedUrl(obj.path, 3600);

      if (!error && data?.signedUrl) {
        obj.url = data.signedUrl;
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

$("saveCoverDesign").addEventListener("click", () => {
  saveDesign("cover");
});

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

$("saveDayDesign").addEventListener("click", () => {
  saveDesign("day");
});

$("dayBg").addEventListener("input", event => {
  dayDesign.background = event.target.value;
  renderDesign("day");
});

/* =========================
   CONTROLES DEL ELEMENTO SELECCIONADO
========================= */

function getSelectedObject() {
  const design = activeDesign();
  return design.objects.find(obj => obj.id === selectedObjectId);
}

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

  if (obj && obj.type === "text") {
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

$("deleteObject").addEventListener("click", () => {
  const design = activeDesign();

  design.objects = design.objects.filter(
    obj => obj.id !== selectedObjectId
  );

  selectedObjectId = null;
  renderDesign(activeDesignKind);
  $("objectControls").hidden = true;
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
   PERSONALIZACIÓN DE COLORES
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
