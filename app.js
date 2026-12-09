const cards = [...document.querySelectorAll(".menu-card")];
const homeView = document.getElementById("homeView");
const nextView = document.getElementById("nextView");
const backButton = document.getElementById("backButton");
const homeLink = document.getElementById("homeLink");
const actionContent = document.getElementById("actionContent");

const API_BASE = "https://ohserver-production.up.railway.app/api";
const SERVER_HEALTH_URL = "https://ohserver-production.up.railway.app/";
const SERVER_PING_INTERVAL = 4 * 60 * 1000;
let apiKey = null;
let editingPostId = null;
let editingApiUrl = null;
let editingSubmitId = null;

const sectionNames = {
  agenda: "Agenda",
  nieuws: "Nieuws",
  heb: "HEB",
  yep: "YEP"
};

const sectionConfig = {
  agenda: {
    createUrl: `${API_BASE}/createAgendaPost`,
    getUrl: `${API_BASE}/getAgendaPosts`,
    title: "Create Agenda Post",
    editorId: "editor",
    titleId: "postTitle",
    docId: "docIdAgenda",
    images: ["image1", "image2", "image3"],
    includeForm: "includeFormAgenda",
    formLink: "formLinkAgenda"
  },
  nieuws: {
    createUrl: `${API_BASE}/createNieuwsPost`,
    getUrl: `${API_BASE}/getNieuwsPosts`,
    title: "Create Nieuws Post",
    editorId: "editorNieuws",
    titleId: "postTitleNieuws",
    docId: "docIdNieuws",
    images: ["image1Nieuws", "image2Nieuws", "image3Nieuws"],
    includeForm: "includeFormNieuws",
    formLink: "formLinkNieuws"
  },
  heb: {
    createUrl: `${API_BASE}/createHEBPost`,
    getUrl: `${API_BASE}/getHEBPosts`,
    title: "Create HEB Post",
    editorId: "editorHEB",
    titleId: "postTitleHEB",
    docId: "docIdHEB",
    images: ["image1HEB", "image2HEB", "image3HEB"],
    includeForm: "includeFormHEB",
    formLink: "formLinkHEB"
  },
  yep: {
    createUrl: `${API_BASE}/createYEPPost`,
    getUrl: `${API_BASE}/getYEPPosts`,
    title: "Create YEP Post",
    editorId: "editorYEP",
    titleId: "postTitleYEP",
    docId: "docIdYEP",
    images: ["image1YEP", "image2YEP", "image3YEP"],
    includeForm: "includeFormYEP",
    formLink: "formLinkYEP"
  }
};

// Reuse the API key saved in this browser. localStorage persists it across
// refreshes and browser restarts for this site/origin.
const API_KEY_STORAGE_KEY = "contentDashboardApiKey";

function requestApiKey() {
  if (apiKey) return apiKey;

  // Read the previously saved key first.
  try {
    const savedKey = localStorage.getItem(API_KEY_STORAGE_KEY);
    if (savedKey && savedKey.trim()) {
      apiKey = savedKey.trim();
      return apiKey;
    }
  } catch (error) {
    // Storage can be unavailable in private/restricted browser contexts.
    console.warn("Could not read the saved API key from localStorage:", error);
  }

  // Ask only when no saved key is available.
  while (!apiKey) {
    const enteredKey = prompt("Please enter your API key to access the dashboard:");
    if (enteredKey && enteredKey.trim()) {
      apiKey = enteredKey.trim();
      try {
        localStorage.setItem(API_KEY_STORAGE_KEY, apiKey);
      } catch (error) {
        // Keep working for this page session even if persistent storage is blocked.
        console.warn("Could not save the API key to localStorage:", error);
      }
    } else {
      alert("API key is required to proceed.");
    }
  }

  return apiKey;
}

requestApiKey();

// Keep the serverless service warm while this dashboard page remains open.
// A no-cors request is sufficient for a simple GET ping; we do not need to
// read the response body or expose the API key to the health-check endpoint.
function pingServer() {
  fetch(SERVER_HEALTH_URL, {
    method: "GET",
    mode: "no-cors",
    cache: "no-store"
  }).catch(error => {
    console.warn("Dashboard server keep-alive request failed:", error);
  });
}

// Ping once on load, then every four minutes while the page is open.
pingServer();
const serverPingTimer = window.setInterval(pingServer, SERVER_PING_INTERVAL);

// If the browser throttles timers in a background tab, ping when the user
// returns to the dashboard.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") pingServer();
});

// ---------------------------------------------------------------------------
// Server wake-up handling
// The backend is serverless and needs time to boot after being idle. While it
// boots, requests fail (network error / CORS failure) or return a gateway
// error (502/503/504). We show a "loading" overlay and keep retrying until the
// server responds, then the original request goes through.
// ---------------------------------------------------------------------------
const RETRY_STATUS_CODES = [502, 503, 504];
const RETRY_DELAY_MS = 3000;

(function injectServerOverlay() {
  const style = document.createElement("style");
  style.textContent = `
    #serverLoadingOverlay {
      position: fixed; inset: 0; z-index: 9999;
      display: none; align-items: center; justify-content: center;
      background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(2px);
    }
    #serverLoadingOverlay.is-visible { display: flex; }
    #serverLoadingOverlay .server-loading-box {
      background: #fff; color: #1f2937; padding: 28px 32px; border-radius: 16px;
      max-width: 340px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,.25);
      font-family: inherit;
    }
    #serverLoadingOverlay .server-loading-spinner {
      width: 36px; height: 36px; margin: 0 auto 16px;
      border: 4px solid #e5e7eb; border-top-color: #4f46e5; border-radius: 50%;
      animation: serverLoadingSpin 0.9s linear infinite;
    }
    #serverLoadingOverlay strong { display: block; font-size: 1.05rem; margin-bottom: 6px; }
    #serverLoadingOverlay span { font-size: 0.9rem; color: #6b7280; }
    @keyframes serverLoadingSpin { to { transform: rotate(360deg); } }
  `;
  document.head.appendChild(style);

  const overlay = document.createElement("div");
  overlay.id = "serverLoadingOverlay";
  overlay.setAttribute("role", "alert");
  overlay.setAttribute("aria-live", "assertive");
  overlay.innerHTML = `
    <div class="server-loading-box">
      <div class="server-loading-spinner"></div>
      <strong>Loading, please wait...</strong>
      <span>The server is starting up. This can take a little while. Your request will continue automatically.</span>
    </div>`;
  document.body.appendChild(overlay);
})();

// Counter so overlapping requests don't hide the overlay too early.
let serverWaitCount = 0;

function showServerLoading() {
  serverWaitCount++;
  document.getElementById("serverLoadingOverlay").classList.add("is-visible");
}

function hideServerLoading() {
  serverWaitCount = Math.max(0, serverWaitCount - 1);
  if (serverWaitCount === 0) {
    document.getElementById("serverLoadingOverlay").classList.remove("is-visible");
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function fetchWithApiKey(url, options = {}) {
  if (!apiKey) requestApiKey();

  const headers = new Headers(options.headers || {});
  headers.set("x-api-key", apiKey);

  let waiting = false;

  try {
    while (true) {
      let response = null;
      let failed = false;

      try {
        response = await fetch(url, { ...options, headers });
        // Gateway errors mean the server is still booting.
        if (RETRY_STATUS_CODES.includes(response.status)) failed = true;
      } catch (error) {
        // Network/CORS failure: typical while a serverless host is cold-starting.
        failed = true;
      }

      if (!failed) return response;

      if (!waiting) {
        waiting = true;
        showServerLoading();
      }

      // Nudge the server awake and wait before retrying the original request.
      pingServer();
      await sleep(RETRY_DELAY_MS);
    }
  } finally {
    if (waiting) hideServerLoading();
  }
}

function closeCards(exceptCard = null) {
  cards.forEach(card => {
    if (card !== exceptCard) card.classList.remove("is-open");
  });
}

cards.forEach(card => {
  card.addEventListener("click", event => {
    const actionButton = event.target.closest("button[data-action]");

    if (actionButton) {
      event.stopPropagation();
      openNextView(card.dataset.section, actionButton.dataset.action);
      return;
    }

    const willOpen = !card.classList.contains("is-open");
    closeCards(card);
    card.classList.toggle("is-open", willOpen);
  });
});

function openNextView(section, action) {
  const sectionName = sectionNames[section];
  const actionName = action.charAt(0).toUpperCase() + action.slice(1);

  document.getElementById("nextHeading").textContent = `${actionName} ${sectionName}`;
  document.getElementById("nextDescription").textContent =
    action === "create"
      ? `Create and publish a new ${sectionName} post.`
      : action === "edit"
        ? `Choose an existing ${sectionName} post to edit.`
        : `Choose an existing ${sectionName} post to delete.`;
  document.getElementById("selectedSection").textContent = sectionName;
  document.getElementById("selectedAction").textContent = actionName;
  // document.getElementById("nextIcon").textContent = sectionName.slice(0, 1);

  if (action === "create") {
    renderCreateView(section);
  } else if (action === "edit") {
    renderEditView(section);
  } else if (action === "delete") {
    renderDeleteView(section);
  }

  homeView.classList.add("hidden");
  nextView.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function goHome() {
  nextView.classList.add("hidden");
  homeView.classList.remove("hidden");
  closeCards();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

backButton.addEventListener("click", goHome);
homeLink.addEventListener("click", event => {
  event.preventDefault();
  goHome();
});

function renderCreateView(section) {
  const config = sectionConfig[section];
  editingPostId = null;
  editingApiUrl = null;
  editingSubmitId = null;

  actionContent.innerHTML = `
    <div class="create-layout">
      <form class="create-form" id="createPostForm">
        <h2 class="form-heading">${config.title}</h2>

        <div class="field">
          <label for="${config.titleId}">Title</label>
          <input id="${config.titleId}" name="title" type="text" placeholder="Enter post title" required />
        </div>

        <div class="field">
          <label for="${config.docId}">Link Name</label>
          <input id="${config.docId}" name="docId" type="text" placeholder="e.g. workshop-ai-2026" />
        </div>

        <div class="field">
          <span class="field-label">Text</span>
          <div class="editor-toolbar">
            <button type="button" data-format="bold">Bold</button>
            <button type="button" data-format="header">Header</button>
          </div>
          <div id="${config.editorId}" class="editor" contenteditable="true" role="textbox" aria-label="Post text" aria-multiline="true"></div>
        </div>

        <div class="field">
          <span class="field-label">Images (up to 3)</span>
          <div class="upload-grid">
            ${config.images.map(id => `<input id="${id}" type="file" accept="image/*" />`).join("")}
          </div>
          <div class="image-preview" id="imagePreview"></div>
        </div>

        <label class="form-toggle">
          <input type="checkbox" id="${config.includeForm}" />
          Include form
        </label>

        <div class="field form-link-wrap hidden" id="formLinkWrapper">
          <label for="${config.formLink}">Form link</label>
          <input id="${config.formLink}" type="url" placeholder="https://forms.google.com/..." />
        </div>

        <div class="submit-row">
          <button class="submit-post" id="submitPost" type="submit">Submit</button>
          <p class="form-status" id="createStatus" aria-live="polite"></p>
        </div>
      </form>

      <aside class="existing-posts">
        <h2 class="form-heading">Existing Posts</h2>
        <div class="post-list" id="postsContainer"><p class="empty-posts">Loading posts...</p></div>
      </aside>
    </div>`;

  const editor = document.getElementById(config.editorId);
  actionContent.querySelectorAll("[data-format]").forEach(button => {
    button.addEventListener("click", () => formatText(button.dataset.format, config.editorId));
  });

  const checkbox = document.getElementById(config.includeForm);
  const formLinkWrapper = document.getElementById("formLinkWrapper");
  checkbox.addEventListener("change", () => {
    formLinkWrapper.classList.toggle("hidden", !checkbox.checked);
  });

  setupImagePreview(config.images, "imagePreview");
  document.getElementById("createPostForm").addEventListener("submit", event => {
    event.preventDefault();
    submitPost(section);
  });

  loadPosts(config.getUrl, "postsContainer");
}

function renderDeleteView(section) {
  const config = sectionConfig[section];
  actionContent.innerHTML = `
    <section class="existing-posts delete-post-view">
      <div class="form-heading-row">
        <h2 class="form-heading">Delete ${sectionNames[section]} Posts</h2>
        <span class="delete-warning-label">Permanent action</span>
      </div>
      <p class="delete-description">Select a post to permanently delete it. This action cannot be undone.</p>
      <div class="post-list" id="postsContainer"><p class="empty-posts">Loading posts...</p></div>
      <p class="form-status" id="deleteStatus" aria-live="polite"></p>
    </section>`;
  loadPosts(config.getUrl, "postsContainer", { allowDelete: true, section });
}

async function deletePost(section, post, button) {
  if (post.id === undefined || post.id === null || post.id === "") {
    const status = document.getElementById("deleteStatus");
    status.textContent = "This post does not have an ID, so it cannot be deleted.";
    status.className = "form-status error";
    return;
  }
  const postTitle = post.title || "Untitled post";
  if (!window.confirm(`Are you sure you want to permanently delete "${postTitle}" (ID: ${post.id})?`)) return;

  const config = sectionConfig[section];
  // Preserve the existing backend convention: get endpoint -> delete endpoint, then append the post ID.
  const deleteUrl = `${config.getUrl.replace("get", "delete")}/${encodeURIComponent(post.id)}`;
  const status = document.getElementById("deleteStatus");
  button.disabled = true;
  button.textContent = "Deleting...";
  status.className = "form-status";
  status.textContent = `Deleting "${postTitle}"...`;

  try {
    const response = await fetchWithApiKey(deleteUrl, { method: "DELETE" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
    status.textContent = `"${postTitle}" was successfully deleted.`;
    status.className = "form-status success";
    await loadPosts(config.getUrl, "postsContainer", { allowDelete: true, section });
  } catch (error) {
    console.error("Could not delete post:", error);
    status.textContent = `Could not delete post: ${error.message || "Unknown error."}`;
    status.className = "form-status error";
    button.disabled = false;
    button.textContent = "Delete";
  }
}

function renderEditView(section) {
  const config = sectionConfig[section];
  editingPostId = null;
  editingApiUrl = null;
  editingSubmitId = null;

  actionContent.innerHTML = `
    <div class="create-layout">
      <section class="existing-posts edit-post-picker">
        <h2 class="form-heading">Select a ${sectionNames[section]} post</h2>
        <p class="empty-posts">Choose a post below to load it into the editor.</p>
        <div class="post-list" id="postsContainer"></div>
      </section>
      <form class="create-form" id="createPostForm">
        <div class="form-heading-row">
          <h2 class="form-heading">Edit ${sectionNames[section]} Post</h2>
          <span class="editing-indicator" id="editingIndicator">No post selected</span>
        </div>
        <div class="field">
          <label for="${config.titleId}">Title</label>
          <input id="${config.titleId}" name="title" type="text" placeholder="Select a post first" required disabled />
        </div>
        <div class="field">
          <label for="${config.docId}">Link Name</label>
          <input id="${config.docId}" name="docId" type="text" placeholder="e.g. workshop-ai-2026" disabled />
        </div>
        <div class="field">
          <span class="field-label">Text</span>
          <div class="editor-toolbar">
            <button type="button" data-format="bold" disabled>Bold</button>
            <button type="button" data-format="header" disabled>Header</button>
          </div>
          <div id="${config.editorId}" class="editor is-disabled" contenteditable="false" role="textbox" aria-label="Post text" aria-multiline="true"></div>
        </div>
        <div class="field">
          <span class="field-label">Replace/add images (optional)</span>
          <div class="upload-grid">${config.images.map(id => `<input id="${id}" type="file" accept="image/*" disabled />`).join("")}</div>
          <div class="image-preview" id="imagePreview"></div>
          <p class="field-hint">Only newly selected images are uploaded. Leave a file input empty to keep the existing image.</p>
        </div>
        <label class="form-toggle"><input type="checkbox" id="${config.includeForm}" disabled /> Include form</label>
        <div class="field form-link-wrap hidden" id="formLinkWrapper">
          <label for="${config.formLink}">Form link</label>
          <input id="${config.formLink}" type="url" placeholder="https://forms.google.com/..." disabled />
        </div>
        <div class="submit-row">
          <button class="submit-post" id="submitPost" type="submit" disabled>Update Post</button>
          <p class="form-status" id="createStatus" aria-live="polite"></p>
        </div>
      </form>
    </div>`;

  actionContent.querySelectorAll("[data-format]").forEach(button => {
    button.addEventListener("click", () => formatText(button.dataset.format, config.editorId));
  });
  document.getElementById(config.includeForm).addEventListener("change", event => {
    document.getElementById("formLinkWrapper").classList.toggle("hidden", !event.target.checked);
  });
  setupImagePreview(config.images, "imagePreview");
  document.getElementById("createPostForm").addEventListener("submit", event => {
    event.preventDefault();
    submitPost(section);
  });
  loadPosts(config.getUrl, "postsContainer", { allowEdit: true, section });
}

function enableEditForm(config) {
  document.getElementById(config.titleId).disabled = false;
  document.getElementById(config.docId).disabled = false;
  const editor = document.getElementById(config.editorId);
  editor.contentEditable = "true";
  editor.classList.remove("is-disabled");
  document.querySelectorAll("#actionContent [data-format], #actionContent input[type=file]").forEach(el => el.disabled = false);
  document.getElementById(config.includeForm).disabled = false;
  document.getElementById(config.formLink).disabled = false;
  document.getElementById("submitPost").disabled = false;
}

function selectPostForEditing(section, post, button) {
  const config = sectionConfig[section];
  editingPostId = post.id;
  editingApiUrl = config.createUrl.replace("create", "update");
  editingSubmitId = "submitPost";
  enableEditForm(config);
  document.getElementById(config.titleId).value = post.title || "";
  document.getElementById(config.docId).value = post.docId || "";
  document.getElementById(config.editorId).innerHTML = post.text || "";
  const includeForm = post.IncludeForm === true || String(post.IncludeForm).toLowerCase() === "true";
  document.getElementById(config.includeForm).checked = includeForm;
  document.getElementById(config.formLink).value = post.formLink || "";
  document.getElementById("formLinkWrapper").classList.toggle("hidden", !includeForm);
  document.getElementById("editingIndicator").textContent = `Editing #${post.id}`;
  const status = document.getElementById("createStatus");
  status.textContent = `Loaded "${post.title || "Untitled post"}". Make your changes and select Update Post.`;
  status.className = "form-status";
  document.querySelectorAll("#postsContainer .post-item").forEach(item => item.classList.remove("is-selected"));
  button.closest(".post-item")?.classList.add("is-selected");
}

function formatText(command, editorId) {
  const editor = document.getElementById(editorId);
  editor.focus();

  if (command === "header") {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    const selectedText = range.toString();
    if (!selectedText.trim()) return;

    const header = document.createElement("h2");
    header.textContent = selectedText;
    range.deleteContents();
    range.insertNode(header);
    return;
  }

  document.execCommand(command, false, null);
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = event => resolve(event.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function setupImagePreview(inputIds, previewId) {
  inputIds.forEach(id => {
    document.getElementById(id).addEventListener("change", async () => {
      const preview = document.getElementById(previewId);
      preview.innerHTML = "";

      const files = inputIds
        .map(inputId => document.getElementById(inputId).files[0])
        .filter(Boolean);

      for (const file of files) {
        if (!file.type.startsWith("image/")) continue;
        const src = await readImage(file);
        const img = document.createElement("img");
        img.src = src;
        img.alt = file.name;
        preview.appendChild(img);
      }
    });
  });
}

async function loadPosts(apiUrl, containerId, options = {}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = '<p class="empty-posts">Loading posts...</p>';

  try {
    const response = await fetchWithApiKey(apiUrl);
    if (!response.ok) throw new Error(`Request failed (${response.status})`);

    const posts = await response.json();
    container.innerHTML = "";

    if (!Array.isArray(posts) || posts.length === 0) {
      container.innerHTML = '<p class="empty-posts">No posts yet.</p>';
      return;
    }

    posts.forEach(post => {
      const item = document.createElement("div");
      item.className = "post-item";

      const title = document.createElement("strong");
      title.textContent = post.title || "Untitled post";

      const label = document.createElement("span");
      label.textContent = post.id ? `#${post.id}` : "Published";

      item.append(title, label);
      if (options.allowEdit) {
        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "post-edit-button";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => selectPostForEditing(options.section, post, editButton));
        item.appendChild(editButton);
      }
      if (options.allowDelete) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "post-delete-button";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener("click", () => deletePost(options.section, post, deleteButton));
        item.appendChild(deleteButton);
      }
      container.appendChild(item);
    });
  } catch (error) {
    console.error("Could not load posts:", error);
    container.innerHTML = '<p class="empty-posts">Could not load posts. Check your API key or connection.</p>';
  }
}

async function submitPost(section) {
  const config = sectionConfig[section];
  const title = document.getElementById(config.titleId).value.trim();
  const editor = document.getElementById(config.editorId);
  const text = editor.innerHTML.trim();
  const checkbox = document.getElementById(config.includeForm);
  const formLinkInput = document.getElementById(config.formLink);
  const status = document.getElementById("createStatus");
  const submitButton = document.getElementById("submitPost");

  status.className = "form-status";
  if (!title || !text) {
    status.textContent = "Please enter a title and post text.";
    status.classList.add("error");
    return;
  }

  const formData = new FormData();
  formData.append("title", title);
  formData.append("text", text);
  formData.append("IncludeForm", checkbox.checked ? "true" : "false");

  if (checkbox.checked && formLinkInput.value.trim()) {
    formData.append("formLink", formLinkInput.value.trim());
  }

  formData.append("docId", document.getElementById(config.docId).value.trim());

  config.images.forEach(id => {
    const file = document.getElementById(id).files[0];
    if (file) formData.append(id, file);
  });

  const isEditing = editingPostId !== null;
  if (isEditing) formData.append("id", editingPostId);

  submitButton.disabled = true;
  submitButton.textContent = isEditing ? "Updating..." : "Creating...";
  status.textContent = "Sending your post...";

  try {
    const requestUrl = isEditing
      ? (editingApiUrl || config.createUrl.replace("create", "update"))
      : config.createUrl;

    const response = await fetchWithApiKey(requestUrl, {
      method: isEditing ? "PUT" : "POST",
      body: formData
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || `Request failed (${response.status})`);
    }

    status.textContent = isEditing ? "Post successfully updated!" : "Post successfully created!";
    status.classList.add("success");

    document.getElementById("createPostForm").reset();
    editor.innerHTML = "";
    document.getElementById("imagePreview").innerHTML = "";
    document.getElementById("formLinkWrapper").classList.add("hidden");

    editingPostId = null;
    editingApiUrl = null;
    editingSubmitId = null;

    if (document.getElementById("editingIndicator")) {
      document.getElementById("editingIndicator").textContent = "No post selected";
      document.getElementById(config.titleId).disabled = true;
      document.getElementById(config.docId).disabled = true;
      editor.contentEditable = "false";
      editor.classList.add("is-disabled");
      document.querySelectorAll("#actionContent [data-format], #actionContent input[type=file]").forEach(el => el.disabled = true);
      document.getElementById(config.includeForm).disabled = true;
      document.getElementById(config.formLink).disabled = true;
      submitButton.disabled = true;
    } else {
      submitButton.textContent = "Submit";
    }

    await loadPosts(config.getUrl, "postsContainer", {
      allowEdit: Boolean(document.getElementById("editingIndicator")),
      section
    });
  } catch (error) {
    console.error("Could not submit post:", error);
    status.textContent = `Error: ${error.message || "Could not submit post."}`;
    status.classList.add("error");
  } finally {
    submitButton.disabled = false;
    if (submitButton.textContent === "Creating..." || submitButton.textContent === "Updating...") {
      submitButton.textContent = "Submit";
    }
  }
}
