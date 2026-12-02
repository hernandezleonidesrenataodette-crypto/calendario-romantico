
const SUPABASE_URL = "https://mfmmeoficnklbozlopyq.supabase.co";
const SUPABASE_KEY = "sb_publishable_EpQ7jywjnQlIUtGvPvtxNw_e8tSf77m";
const ADMIN_UID = "f2caad89-0a5e-473b-819c-3fd4d2829147";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);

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

let gifts = {};
let isAdmin = false;
let currentDay = null;
let currentFileURL = null;
let musicStopAt = null;
let musicStartAt = 0;


// ======================================
// FECHA Y TIEMPOS
// ======================================

function localDateString() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function parseTime(value) {
  const text = String(value || "").trim();

  if (!text) return null;
  if (!/^\d{1,3}:[0-5]\d$/.test(text)) return NaN;

  const [minutes, seconds] = text.split(":").map(Number);
  return minutes * 60 + seconds;
}

function formatTime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);

  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function showStatus(message) {
  $("calendarStatus").textContent = message;
}


// ======================================
// ACCESO DE ADMINISTRACIÓN
// ======================================

adminAccessButton.addEventListener("click", () => {
  loginPanel.hidden = !loginPanel.hidden;

  if (!loginPanel.hidden) {
    loginStatus.textContent = "";
    $("adminEmail").focus();
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  loginStatus.textContent = "Iniciando sesión... ♡";

  const email = $("adminEmail").value.trim();
  const password = $("adminPassword").value;

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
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
    loginStatus.textContent =
      error.message || "No se pudo iniciar sesión.";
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
  await loadGifts();
});


// ======================================
// CARGAR SORPRESAS
// ======================================

async function loadGifts() {
  showStatus("Cargando nuestras sorpresas... ♡");

  try {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    const session = sessionData.session;

    isAdmin = !!session && session.user.id === ADMIN_UID;

    updateAdminView();

    const { data, error } = await db
      .from("sorpresas")
      .select("*")
      .order("dia");

    if (error) throw error;

    gifts = {};

    for (const gift of data || []) {
      gifts[gift.dia] = gift;
    }

    createCalendar();
    showStatus("");

    if (!data || data.length === 0) {
      showStatus("No se encontraron sorpresas en la base de datos.");
    }

  } catch (error) {
    console.error("Error al cargar el calendario:", error);
    showStatus("Error al cargar las sorpresas: " + error.message);
    calendar.innerHTML = "";
  }
}

function updateAdminView() {
  adminPanel.hidden = !isAdmin;
  adminAccessButton.hidden = isAdmin;
  loginPanel.hidden = true;
}


// ======================================
// CREAR LAS 24 VENTANAS
// ======================================

function createCalendar() {
  calendar.innerHTML = "";

  const todayString = localDateString();

  for (let day = 1; day <= 24; day++) {
    const button = document.createElement("button");

    button.className = "day";
    button.type = "button";

    button.innerHTML = `
      <span>${day}</span>
      <span class="tiny-heart">♡</span>
    `;

    const gift = gifts[day];

    const unlocked = !!(
      gift &&
      gift.fecha_desbloqueo &&
      gift.fecha_desbloqueo <= todayString
    );

    // La administradora puede abrir todos los días.
    // Los visitantes solo pueden abrir los desbloqueados.

    if (isAdmin || (gift && unlocked)) {
      button.classList.add("has-gift");

      button.addEventListener("click", () => {
        openGift(day);
      });
    } else {
      button.disabled = true;
      button.title = "Esta sorpresa todavía no está disponible";
    }

    calendar.appendChild(button);
  }
}


// ======================================
// ABRIR UNA SORPRESA
// ======================================

async function openGift(day) {
  const gift = gifts[day] || {};

  if (!isAdmin && !gift.fecha_desbloqueo) return;

  currentDay = day;

  modalDay.textContent = `Día ${day}`;
  saveStatus.textContent = "";

  viewerGift.hidden = isAdmin;
  adminEditor.hidden = !isAdmin;

  giftTitle.value = gift.titulo || "";
  giftMessage.value = gift.mensaje || "";

  giftFile.value = "";
  musicFile.value = "";

  if (musicStart) {
    musicStart.value = formatTime(gift.musica_inicio ?? 0);
  }

  if (musicEnd) {
    musicEnd.value = gift.musica_fin == null
      ? ""
      : formatTime(gift.musica_fin);
  }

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

  const mediaPath =
    gift.imagen_url ||
    gift.video_url ||
    gift.audio_url;

  if (mediaPath) {
    await showStoredMedia(mediaPath, gift);
  }

  if (gift.musica_url) {
    await loadSong(gift);
  }
}


// ======================================
// MÚSICA
// ======================================

async function loadSong(gift) {
  const { data, error } = await db.storage
    .from("sorpresas")
    .createSignedUrl(gift.musica_url, 3600);

  if (error || !data?.signedUrl) {
    console.error("Error al cargar la canción:", error);
    saveStatus.textContent = "No se pudo cargar la canción.";
    return;
  }

  musicStartAt = Math.max(0, Number(gift.musica_inicio) || 0);

  musicStopAt = gift.musica_fin == null
    ? null
    : Number(gift.musica_fin);

  musicAudio.src = data.signedUrl;
  musicAudio.load();

  musicPlayer.hidden = false;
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
  if (
    musicStopAt !== null &&
    musicAudio.currentTime >= musicStopAt
  ) {
    musicAudio.pause();
    musicAudio.currentTime = musicStartAt;
  }
});


// ======================================
// MOSTRAR ARCHIVOS GUARDADOS
// ======================================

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


// ======================================
// PREVISUALIZAR ARCHIVO NUEVO
// ======================================

giftFile.addEventListener("change", () => {
  const file = giftFile.files[0];

  if (!file) return;

  if (currentFileURL) {
    URL.revokeObjectURL(currentFileURL);
  }

  currentFileURL = URL.createObjectURL(file);

  const type = file.type.startsWith("video/")
    ? "video"
    : file.type.startsWith("audio/")
      ? "audio"
      : "image";

  showMedia(currentFileURL, type);
});


// ======================================
// GUARDAR SORPRESA
// ======================================

saveGift.addEventListener("click", async () => {
  if (!isAdmin || !currentDay) return;

  const start = parseTime(musicStart?.value ?? "00:00");
  const end = parseTime(musicEnd?.value ?? "");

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
    const previousGift = gifts[currentDay] || {};

    const updatedGift = {
      dia: currentDay,
      titulo: giftTitle.value,
      mensaje: giftMessage.value,
      imagen_url: previousGift.imagen_url || null,
      video_url: previousGift.video_url || null,
      audio_url: previousGift.audio_url || null,
      musica_url: previousGift.musica_url || null,
      musica_inicio: start ?? 0,
      musica_fin: end
    };

    // Archivo del recuerdo.

    const file = giftFile.files[0];

    if (file) {
      if (
        !file.type.startsWith("image/") &&
        !file.type.startsWith("video/") &&
        !file.type.startsWith("audio/")
      ) {
        throw new Error("El archivo del recuerdo no es compatible.");
      }

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const filePath = `${currentDay}/${Date.now()}-${safeName}`;

      const { error } = await db.storage
        .from("sorpresas")
        .upload(filePath, file);

      if (error) throw new Error("Error al subir el recuerdo: " + error.message);

      updatedGift.imagen_url = null;
      updatedGift.video_url = null;
      updatedGift.audio_url = null;

      if (file.type.startsWith("image/")) {
        updatedGift.imagen_url = filePath;
      } else if (file.type.startsWith("video/")) {
        updatedGift.video_url = filePath;
      } else {
        updatedGift.audio_url = filePath;
      }
    }

    // Canción especial.

    const song = musicFile.files[0];

    if (song) {
      if (!song.type.startsWith("audio/")) {
        throw new Error("El archivo de música debe ser un audio.");
      }

      const safeSongName = song.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const songPath = `${currentDay}/music-${Date.now()}-${safeSongName}`;

      const { error } = await db.storage
        .from("sorpresas")
        .upload(songPath, song);

      if (error) throw new Error("Error al subir la canción: " + error.message);

      updatedGift.musica_url = songPath;
    }

    if (!updatedGift.musica_url) {
      updatedGift.musica_inicio = 0;
      updatedGift.musica_fin = null;
    }

    const { data, error } = await db
      .from("sorpresas")
      .update({
        titulo: updatedGift.titulo,
        mensaje: updatedGift.mensaje,
        imagen_url: updatedGift.imagen_url,
        video_url: updatedGift.video_url,
        audio_url: updatedGift.audio_url,
        musica_url: updatedGift.musica_url,
        musica_inicio: updatedGift.musica_inicio,
        musica_fin: updatedGift.musica_fin
      })
      .eq("dia", currentDay)
      .select()
      .single();

    if (error) throw new Error("No se pudo guardar: " + error.message);

    gifts[currentDay] = data;

    createCalendar();

    saveStatus.textContent = "¡Tu sorpresa quedó guardada! ♡";

    if (data.musica_url) {
      await loadSong(data);
    } else {
      stopAndClearMusic();
    }

  } catch (error) {
    console.error("Error al guardar:", error);
    saveStatus.textContent = error.message || "Ocurrió un error al guardar.";

  } finally {
    saveGift.disabled = false;
  }
});


// ======================================
// CERRAR VENTANA
// ======================================

function closeGift() {
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");

  stopAndClearMusic();

  if (currentFileURL) {
    URL.revokeObjectURL(currentFileURL);
    currentFileURL = null;
  }
}

closeModal.addEventListener("click", closeGift);

modal.addEventListener("click", (event) => {
  if (event.target === modal) closeGift();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modal.classList.contains("show")) {
    closeGift();
  }
});


// ======================================
// PERSONALIZACIÓN DE COLORES
// ======================================

const colorSettings = [
  ["bgColor", "--bg"],
  ["cardColor", "--card"],
  ["accentColor", "--accent"],
  ["textColor", "--text"]
];

colorSettings.forEach(([id, variable]) => {
  const input = $(id);
  if (!input) return;

  const savedColor = localStorage.getItem(variable);

  if (savedColor) {
    input.value = savedColor;
    document.documentElement.style.setProperty(variable, savedColor);
  }

  input.addEventListener("input", () => {
    document.documentElement.style.setProperty(variable, input.value);
    localStorage.setItem(variable, input.value);
  });
});


// ======================================
// INICIAR PÁGINA
// ======================================

loadGifts();
