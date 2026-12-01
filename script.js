
const calendar = document.getElementById("calendar");
const modal = document.getElementById("modal");
const closeModal = document.getElementById("closeModal");

const giftTitle = document.getElementById("giftTitle");
const giftMessage = document.getElementById("giftMessage");
const giftFile = document.getElementById("giftFile");
const preview = document.getElementById("preview");
const modalDay = document.getElementById("modalDay");
const saveGift = document.getElementById("saveGift");
const saveStatus = document.getElementById("saveStatus");

let gifts = JSON.parse(localStorage.getItem("ourGifts") || "{}");
let currentDay = null;
let currentFileURL = null;

function createCalendar() {
  calendar.innerHTML = "";

  for (let i = 1; i <= 24; i++) {
    const button = document.createElement("button");
    button.className = "day";
    button.type = "button";

    button.innerHTML = `
      <span>${i}</span>
      <span class="tiny-heart">♡</span>
    `;

    if (gifts[i]?.title || gifts[i]?.message) {
      button.classList.add("has-gift");
    }

    button.addEventListener("click", () => openGift(i));
    calendar.appendChild(button);
  }
}

function openGift(day) {
  currentDay = day;
  const gift = gifts[day] || {};

  modalDay.textContent = "Día " + day;
  giftTitle.value = gift.title || "";
  giftMessage.value = gift.message || "";
  giftFile.value = "";
  saveStatus.textContent = "";

  if (currentFileURL) {
    URL.revokeObjectURL(currentFileURL);
    currentFileURL = null;
  }

  preview.innerHTML = "<span>♡ Tu sorpresa aparecerá aquí ♡</span>";

  if (gift.file) {
    showMedia(gift.file, gift.fileType);
  }

  modal.classList.add("show");
}

function showMedia(url, type) {
  preview.innerHTML = "";

  let element;

  if (type.startsWith("image/")) {
    element = document.createElement("img");
  } else if (type.startsWith("video/")) {
    element = document.createElement("video");
    element.controls = true;
  } else if (type.startsWith("audio/")) {
    element = document.createElement("audio");
    element.controls = true;
  } else {
    preview.textContent = "Archivo no compatible";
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
  showMedia(currentFileURL, file.type);
});

saveGift.addEventListener("click", () => {
  const file = giftFile.files[0];
  const previousGift = gifts[currentDay] || {};

  gifts[currentDay] = {
    title: giftTitle.value,
    message: giftMessage.value,
    file: file ? currentFileURL : previousGift.file || null,
    fileType: file ? file.type : previousGift.fileType || ""
  };

  const textGifts = {};

  for (const day in gifts) {
    textGifts[day] = {
      title: gifts[day].title,
      message: gifts[day].message
    };
  }

  localStorage.setItem("ourGifts", JSON.stringify(textGifts));

  createCalendar();
  saveStatus.textContent = "¡Tu sorpresa quedó preparada! ♡";
});

function closeGift() {
  modal.classList.remove("show");
}

closeModal.addEventListener("click", closeGift);

modal.addEventListener("click", (event) => {
  if (event.target === modal) closeGift();
});

const colorSettings = [
  ["bgColor", "--bg"],
  ["cardColor", "--card"],
  ["accentColor", "--accent"],
  ["textColor", "--text"]
];

colorSettings.forEach(([id, variable]) => {
  const input = document.getElementById(id);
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

createCalendar();
