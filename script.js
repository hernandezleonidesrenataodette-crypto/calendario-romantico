
const SUPABASE_URL = "https://mfmmeoficnklbozlopyq.supabase.co";
const SUPABASE_KEY = "sb_publishable_EpQ7jywjnQlIUtGvPvtxNw_e8tSf77m";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const calendar = document.getElementById("calendar");
const modal = document.getElementById("modal");
const closeModal = document.getElementById("closeModal");
const adminAccessButton = document.getElementById("adminAccessButton");
const loginPanel = document.getElementById("loginPanel");
const loginForm = document.getElementById("loginForm");
const loginStatus = document.getElementById("loginStatus");
const adminPanel = document.getElementById("adminPanel");
const adminLogoutButton = document.getElementById("adminLogoutButton");
const giftTitle = document.getElementById("giftTitle");
const giftMessage = document.getElementById("giftMessage");
const giftFile = document.getElementById("giftFile");
const musicFile = document.getElementById("musicFile");
const preview = document.getElementById("preview");
const modalDay = document.getElementById("modalDay");
const saveGift = document.getElementById("saveGift");
const saveStatus = document.getElementById("saveStatus");
const viewerGift = document.getElementById("viewerGift");
const viewTitle = document.getElementById("viewTitle");
const viewMessage = document.getElementById("viewMessage");
const musicPlayer = document.getElementById("musicPlayer");
const musicAudio = document.getElementById("musicAudio");
const adminEditor = document.getElementById("adminEditor");

let gifts = {};
let isAdmin = false;
let currentDay = null;
let currentFileURL = null;

function showStatus(message) {
  document.getElementById("calendarStatus").textContent = message;
}

async function loadGifts() {
  showStatus("Cargando nuestras sorpresas... ♡");

  const { data: { session } } = await db.auth.getSession();

  isAdmin = !!session &&
    session.user.id === "f2caad89-0a5e-473b-819c-3fd4d2829147";

  const { data, error } = await db
    .from("sorpresas")
    .select("*")
    .order("dia");

  if (error) {
    showStatus("No se pudieron cargar las sorpresas. " + error.message);
    return;
  }

  gifts = {};

  for (const gift of data) {
    gifts[gift.dia] = gift;
  }

  updateAdminView();
  createCalendar();
  showStatus("");
}

function updateAdminView() {
  adminPanel.hidden = !isAdmin;
  adminAccessButton.hidden = isAdmin;
  loginPanel.hidden = true;
}


function createCalendar() {
  calendar.innerHTML = "";

  const now = new Date();
  const todayString =
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  for (let day = 1; day <= 24; day++) {
    const button = document.createElement("button");
    button.className = "day";
    button.type = "button";

    button.innerHTML = `
      <span>${day}</span>
      <span class="tiny-heart">♡</span>
    `;

    const gift = gifts[day];

    const unlocked =
      gift &&
      gift.fecha_desbloqueo &&
      gift.fecha_desbloqueo <= todayString;

    if (!gift || (!isAdmin && !unlocked)) {
      button.disabled = true;
      button.title = "Esta sorpresa todavía no está disponible";
    } else {
      button.classList.add("has-gift");
      button.addEventListener("click", () => openGift(day));
    }

    calendar.appendChild(button);
  }
}

  loginPanel.hidden = !loginPanel.hidden;
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginStatus.textContent = "Iniciando sesión... ♡";

  const email = document.getElementById("adminEmail").value;
  const password = document.getElementById("adminPassword").value;

  const { error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    loginStatus.textContent = "No se pudo iniciar sesión. Revisa tus datos.";
    return;
  }

  loginForm.reset();
  loginStatus.textContent = "";

  await loadGifts();
});

adminLogoutButton.addEventListener("click", async () => {
  await db.auth.signOut();
  isAdmin = false;
  await loadGifts();
});

async function openGift(day) {
  const gift = gifts[day];

  if (!gift) return;

  currentDay = day;

  modalDay.textContent = "Día " + day;
  saveStatus.textContent = "";

  viewerGift.hidden = isAdmin;
  adminEditor.hidden = !isAdmin;

  giftTitle.value = gift.titulo || "";
  giftMessage.value = gift.mensaje || "";
  giftFile.value = "";
  musicFile.value = "";

  // Detener y limpiar la canción anterior.
  musicAudio.pause();
  musicAudio.removeAttribute("src");
  musicAudio.load();
  musicPlayer.hidden = true;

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

  const mediaPath =
    gift.imagen_url ||
    gift.video_url ||
    gift.audio_url;

  if (mediaPath) {
    await showStoredMedia(mediaPath, gift);
  }

  // Cargar la canción especial de este día.
  if (gift.musica_url) {
    const { data, error } = await db.storage
      .from("sorpresas")
      .createSignedUrl(gift.musica_url, 3600);

    if (error) {
      console.error("Error al cargar la canción:", error);
    } else if (data?.signedUrl) {
      musicAudio.src = data.signedUrl;
      musicPlayer.hidden = false;
    }
  }
}

async function showStoredMedia(path, gift) {
  preview.innerHTML = "<span>Cargando recuerdo... ♡</span>";

  const { data, error } = await db.storage
    .from("sorpresas")
    .createSignedUrl(path, 3600);

  if (error) {
    preview.textContent = "No se pudo cargar el archivo.";
    console.error("Error al cargar el recuerdo:", error);
    return;
  }

  let type = "image";

  if (gift.video_url) type = "video";
  if (gift.audio_url) type = "audio";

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

  if (currentFileURL) {
    URL.revokeObjectURL(currentFileURL);
  }

  currentFileURL = URL.createObjectURL(file);

  let type = "image";
  if (file.type.startsWith("video/")) type = "video";
  if (file.type.startsWith("audio/")) type = "audio";

  showMedia(currentFileURL, type);
});

saveGift.addEventListener("click", async () => {
  if (!isAdmin || !currentDay) return;

  saveGift.disabled = true;
  saveStatus.textContent = "Guardando tu sorpresa... ♡";

  const previousGift = gifts[currentDay] || {};

  const updatedGift = {
    dia: currentDay,
    titulo: giftTitle.value,
    mensaje: giftMessage.value,
    imagen_url: previousGift.imagen_url || null,
    video_url: previousGift.video_url || null,
    audio_url: previousGift.audio_url || null,
    musica_url: previousGift.musica_url || null
  };

  // Guardar foto, video o audio del recuerdo.
  const file = giftFile.files[0];

  if (file) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${currentDay}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await db.storage
      .from("sorpresas")
      .upload(filePath, file);

    if (uploadError) {
      saveStatus.textContent =
        "No se pudo subir el archivo: " + uploadError.message;
      saveGift.disabled = false;
      return;
    }

    updatedGift.imagen_url = null;
    updatedGift.video_url = null;
    updatedGift.audio_url = null;

    if (file.type.startsWith("image/")) {
      updatedGift.imagen_url = filePath;
    } else if (file.type.startsWith("video/")) {
      updatedGift.video_url = filePath;
    } else if (file.type.startsWith("audio/")) {
      updatedGift.audio_url = filePath;
    } else {
      saveStatus.textContent = "El archivo no es compatible.";
      saveGift.disabled = false;
      return;
    }
  }

  // Subir la canción especial, si seleccionaste una.
  const song = musicFile.files[0];

  if (song) {
    if (!song.type.startsWith("audio/")) {
      saveStatus.textContent = "El archivo de música debe ser un audio.";
      saveGift.disabled = false;
      return;
    }

    const safeSongName = song.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const songPath = `${currentDay}/music-${Date.now()}-${safeSongName}`;

    const { error: musicUploadError } = await db.storage
      .from("sorpresas")
      .upload(songPath, song);

    if (musicUploadError) {
      saveStatus.textContent =
        "No se pudo subir la canción: " + musicUploadError.message;
      saveGift.disabled = false;
      return;
    }

    updatedGift.musica_url = songPath;
  }

  const { data, error } = await db
    .from("sorpresas")
    .update({
      titulo: updatedGift.titulo,
      mensaje: updatedGift.mensaje,
      imagen_url: updatedGift.imagen_url,
      video_url: updatedGift.video_url,
      audio_url: updatedGift.audio_url,
      musica_url: updatedGift.musica_url
    })
    .eq("dia", currentDay)
    .select()
    .single();

  if (error) {
    saveStatus.textContent =
      "No se pudo guardar: " + error.message;
    saveGift.disabled = false;
    return;
  }

  gifts[currentDay] = data;
  musicFile.value = "";

  createCalendar();

  saveStatus.textContent = "¡Tu sorpresa quedó guardada! ♡";
  saveGift.disabled = false;
});

function closeGift() {
  modal.classList.remove("show");

  // Detener la música al cerrar la sorpresa.
  musicAudio.pause();
  musicAudio.currentTime = 0;
  musicAudio.removeAttribute("src");
  musicAudio.load();
  musicPlayer.hidden = true;

  if (currentFileURL) {
    URL.revokeObjectURL(currentFileURL);
    currentFileURL = null;
  }
}

closeModal.addEventListener("click", closeGift);

modal.addEventListener("click", (event) => {
  if (event.target === modal) closeGift();
});

// Colores del diseño en este navegador.
const colorSettings = [
  ["bgColor", "--bg"],
  ["cardColor", "--card"],
  ["accentColor", "--accent"],
  ["textColor", "--text"]
];

colorSettings.forEach(([id, variable]) => {
  const input = document.getElementById(id);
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

// Recuperar sesión y cargar calendario.
db.auth.onAuthStateChange(() => {
  setTimeout(() => loadGifts(), 0);
});

loadGifts();
