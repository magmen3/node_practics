const STORAGE_KEY = "downloads";

let clientId = null;
let selectedUrl = null;
let isDownloading = false;


const keywordInput =
  document.getElementById("keywordInput");

const searchBtn =
  document.getElementById("searchBtn");

const urlList =
  document.getElementById("urlList");

const progressBar =
  document.getElementById("progressBar");

const progressText =
  document.getElementById("progressText");

const savedList =
  document.getElementById("savedList");

const viewer =
  document.getElementById("viewer");

const errorBox =
  document.getElementById("errorBox");

const protocol =
  location.protocol === "https:"
    ? "wss:"
    : "ws:";

const ws =
  new WebSocket(
    `${protocol}//${location.host}`
  );


ws.onmessage = (event) => {

  const data =
    JSON.parse(event.data);

  switch (data.type) {

    case "connected":
      clientId =
        data.clientId;
      break;

    case "progress":
      updateProgress(data);
      break;

    case "complete":
      progressBar.value = 100;
      progressText.textContent =
        "100%";
      break;

    case "error":
      showError(data.message);
      break;
  }
};

searchBtn.addEventListener(
  "click",
  searchUrls
);

async function searchUrls() {

  clearError();

  const keyword =
    keywordInput.value.trim();

  if (!keyword) {
    return showError(
      "Enter keyword"
    );
  }

  try {

    const response =
      await fetch(
        `/api/urls?keyword=${encodeURIComponent(keyword)}`
      );

    const data =
      await response.json();

    if (!response.ok) {
      throw new Error(
        data.error
      );
    }

    renderUrls(data);

  } catch (error) {

    showError(
      error.message
    );
  }
}

function renderUrls(urls) {

  urlList.innerHTML = "";

  selectedUrl = null;

  urls.forEach((url) => {

    const row =
      document.createElement("div");

    const radio =
      document.createElement("input");

    radio.type = "radio";
    radio.name = "url";

    radio.addEventListener(
      "change",
      () => {
        selectedUrl = url;
      }
    );

    const text =
      document.createElement("span");

    text.textContent = url;

    row.append(
      radio,
      text
    );

    urlList.appendChild(row);
  });

  const btn =
    document.createElement("button");

  btn.id = "downloadBtn";

  btn.textContent =
    "Скачать";

  btn.addEventListener(
    "click",
    downloadContent
  );

  urlList.appendChild(btn);
}

async function downloadContent() {

  if (isDownloading)
    return;

  clearError();

  if (!selectedUrl) {
    return showError(
      "Выберите ссылку"
    );
  }

  const btn =
    document.getElementById(
      "downloadBtn"
    );

  isDownloading = true;

  btn.disabled = true;
  btn.textContent =
    "Скачиваем...";

  progressBar.value = 0;
  progressText.textContent =
    "0%";

  try {

    const response =
      await fetch(
        "/api/download",
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json"
          },

          body: JSON.stringify({
            url: selectedUrl,
            clientId
          })
        }
      );

    const data =
      await response.json();

    if (!response.ok) {
      throw new Error(
        data.error
      );
    }

    saveContent(
      selectedUrl,
      data.content
    );

  } catch (error) {

    showError(
      error.message
    );

  } finally {

    isDownloading = false;

    btn.disabled = false;

    btn.textContent =
      "Скачать";
  }
}

function updateProgress(data) {

  progressBar.value =
    data.percent;

  progressText.textContent =
    `${data.percent}%`;
}

function getDownloads() {

  const raw =
    localStorage.getItem(
      STORAGE_KEY
    );

  if (!raw)
    return [];

  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveContent(
  url,
  content
) {

  const downloads =
    getDownloads();

  const existing =
    downloads.find(
      item => item.url === url
    );

  if (existing) {

    existing.content =
      content;

    existing.savedAt =
      new Date()
        .toISOString();

  } else {

    downloads.push({
      url,
      content,
      savedAt:
        new Date()
          .toISOString()
    });
  }

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(downloads)
  );

  loadSavedContent();
}

function deleteDownload(url) {

  const filtered =
    getDownloads().filter(
      item => item.url !== url
    );

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(filtered)
  );

  loadSavedContent();
}

function loadSavedContent() {

  savedList.innerHTML = "";

  const downloads =
    getDownloads();

  if (!downloads.length) {

    savedList.textContent =
      "Отстутвует контента";

    return;
  }

  downloads.forEach(item => {

    const wrapper =
      document.createElement("div");

    wrapper.className =
      "saved-item";

    const openBtn =
      document.createElement("button");

    openBtn.textContent =
      item.url;

    openBtn.onclick = () => {
      viewer.textContent =
        item.content;
    };

    const deleteBtn =
      document.createElement("button");

    deleteBtn.textContent =
      "Удалить";

    deleteBtn.onclick = () => {
      deleteDownload(
        item.url
      );
    };

    wrapper.append(
      openBtn,
      deleteBtn
    );

    savedList.appendChild(
      wrapper
    );
  });
}

function showError(message) {
  errorBox.textContent =
    message;
}

function clearError() {
  errorBox.textContent = "";
}

loadSavedContent();
