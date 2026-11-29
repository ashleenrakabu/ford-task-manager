const storageKey = "fordTaskManager.tasks.v1";
const statuses = ["Pending", "In Progress", "Completed"];
const priorities = ["Low", "Medium", "High"];
const taskForm = document.querySelector("#taskForm");
const taskList = document.querySelector("#list");
const emptyState = document.querySelector("#empty");
const searchInput = document.querySelector("#search");
const statusFilter = document.querySelector("#fStatus");
const priorityFilter = document.querySelector("#fPriority");
const sortSelect = document.querySelector("#sort");
const toast = document.querySelector("#toast");
const sidebar = document.querySelector("#sidebar");
const scrim = document.querySelector("#scrim");
const viewDialog = document.querySelector("#viewDlg");
const deleteDialog = document.querySelector("#delDlg");

let storageLoadFailed = false;
let tasks = loadTasks();
let activeView = "";
let editingId = null;
let deletingId = null;
let toastTimer;

const today = new Date();
document.querySelector("#todayText").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric"
}).format(today);

function isTask(value) {
  return value && typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.description === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.due) &&
    priorities.includes(value.priority) &&
    typeof value.category === "string" &&
    statuses.includes(value.status);
}

function loadTasks() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed) || !parsed.every(isTask)) {
      throw new Error("Saved task data has an unexpected format.");
    }
    return parsed;
  } catch (error) {
    storageLoadFailed = true;
    console.error("Could not load saved tasks.", error);
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(tasks));
    return true;
  } catch (error) {
    console.error("Could not save tasks.", error);
    showToast("Your changes could not be saved in this browser.");
    return false;
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date(year, month - 1, day));
}

function isOverdue(task) {
  return task.status !== "Completed" && task.due < localDateString();
}

function taskMarkup(task) {
  const overdue = isOverdue(task);
  const statusClass = task.status.replace(" ", "");
  const dueLabel = overdue ? "Overdue" : `Due ${formatDate(task.due)}`;
  const description = task.description
    ? `<p>${escapeHTML(task.description)}</p>`
    : "";
  const nextStatusLabel = task.status === "Completed" ? "Reopen" : "Mark done";

  return `
    <article class="task ${task.priority} ${task.status.replace(" ", "")}${editingId === task.id ? " editingNow" : ""}">
      <div class="tags">
        <span class="tag ${escapeHTML(task.priority)}">${escapeHTML(task.priority)} priority</span>
        <span class="tag st-${statusClass}">${escapeHTML(task.status)}</span>
        ${overdue ? '<span class="tag overdue">Overdue</span>' : ""}
      </div>
      <h3>${escapeHTML(task.title)}</h3>
      ${description}
      <div class="tags"><span class="tag">${escapeHTML(task.category)}</span></div>
      <div class="due${overdue ? " late" : ""}">${dueLabel}</div>
      <div class="card-actions">
        <button class="btn sm" data-action="view" data-id="${escapeHTML(task.id)}">View</button>
        <button class="btn sm" data-action="edit" data-id="${escapeHTML(task.id)}">Edit</button>
        <button class="btn sm" data-action="complete" data-id="${escapeHTML(task.id)}">${nextStatusLabel}</button>
        <button class="btn sm" data-action="delete" data-id="${escapeHTML(task.id)}">Delete</button>
      </div>
    </article>`;
}

function updateDashboard() {
  const total = tasks.length;
  const completed = tasks.filter(task => task.status === "Completed").length;
  const pending = tasks.filter(task => task.status === "Pending").length;
  const inProgress = tasks.filter(task => task.status === "In Progress").length;
  const overdue = tasks.filter(isOverdue).length;
  const percentage = total ? Math.round(completed / total * 100) : 0;

  document.querySelector("#s-total").textContent = total;
  document.querySelector("#s-pending").textContent = pending;
  document.querySelector("#s-prog").textContent = `${inProgress} in progress`;
  document.querySelector("#s-done").textContent = completed;
  document.querySelector("#s-late").textContent = overdue;
  document.querySelector("#c-all").textContent = total;
  document.querySelector("#c-Pending").textContent = pending;
  document.querySelector("#c-InProgress").textContent = inProgress;
  document.querySelector("#c-Completed").textContent = completed;
  document.querySelector("#progPct").textContent = `${percentage}%`;
  document.querySelector("#progText").textContent = total
    ? `${completed} of ${total} tasks completed`
    : "Add a task to start tracking progress";

  const bar = document.querySelector(".bar");
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", "Completed tasks");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", "100");
  bar.setAttribute("aria-valuenow", String(percentage));
  document.querySelector("#barFill").style.width = `${percentage}%`;
}

function updateActiveView() {
  const viewNames = {
    "": "All tasks",
    Pending: "Pending tasks",
    "In Progress": "In progress",
    Completed: "Completed tasks",
    overdue: "Overdue tasks"
  };
  document.querySelector("#viewTitle").textContent = viewNames[activeView];

  document.querySelectorAll("#nav [data-view]").forEach(button => {
    button.classList.toggle("active", button.dataset.view === activeView);
  });
  document.querySelectorAll(".stat[data-filter]").forEach(button => {
    button.classList.toggle("active", button.dataset.filter === activeView);
  });
}

function render() {
  updateDashboard();
  updateActiveView();

  const query = searchInput.value.trim().toLocaleLowerCase();
  const visibleTasks = tasks
    .filter(task => {
      const matchesView = activeView === "overdue"
        ? isOverdue(task)
        : !activeView || task.status === activeView;
      const matchesStatus = !statusFilter.value || task.status === statusFilter.value;
      const matchesPriority = !priorityFilter.value || task.priority === priorityFilter.value;
      const matchesSearch = !query ||
        task.title.toLocaleLowerCase().includes(query) ||
        task.description.toLocaleLowerCase().includes(query);
      return matchesView && matchesStatus && matchesPriority && matchesSearch;
    })
    .sort((first, second) => {
      const dateOrder = first.due.localeCompare(second.due);
      return sortSelect.value === "desc" ? -dateOrder : dateOrder;
    });

  taskList.innerHTML = visibleTasks.map(taskMarkup).join("");
  taskList.hidden = visibleTasks.length === 0;
  emptyState.hidden = visibleTasks.length > 0;

  if (tasks.length === 0) {
    emptyState.innerHTML = `
      <div class="big" aria-hidden="true">🗂️</div>
      <h2>Your task list starts here</h2>
      <p>Add your first task and keep everything important in one place.</p>
      <button class="btn primary" id="emptyNew">Create your first task</button>`;
  } else {
    emptyState.innerHTML = `
      <div class="big" aria-hidden="true">🔎</div>
      <h2>No tasks found</h2>
      <p>Try changing your search or filters to see more tasks.</p>
      <button class="btn" id="clearFilters">Clear filters</button>`;
  }
}

function clearValidation() {
  document.querySelector("#titleErr").textContent = "";
  document.querySelector("#dueErr").textContent = "";
  document.querySelector("#title").classList.remove("bad");
  document.querySelector("#due").classList.remove("bad");
  document.querySelector("#title").removeAttribute("aria-invalid");
  document.querySelector("#due").removeAttribute("aria-invalid");
}

function setFormMode(isEditing) {
  document.querySelector("#formTitle").textContent = isEditing ? "Edit task" : "Create a new task";
  document.querySelector("#saveBtn").textContent = isEditing ? "Save changes" : "Add task";
  document.querySelector("#resetBtn").hidden = isEditing;
  document.querySelector("#cancelEdit").hidden = !isEditing;
  document.querySelector("#editBadge").hidden = !isEditing;
}

function finishEditing() {
  editingId = null;
  taskForm.reset();
  clearValidation();
  setFormMode(false);
  render();
}

function startEditing(task) {
  editingId = task.id;
  document.querySelector("#title").value = task.title;
  document.querySelector("#desc").value = task.description;
  document.querySelector("#due").value = task.due;
  document.querySelector("#priority").value = task.priority;
  document.querySelector("#category").value = task.category;
  document.querySelector("#status").value = task.status;
  clearValidation();
  setFormMode(true);
  render();
  document.querySelector("#taskFormCard").scrollIntoView({ behavior: "smooth", block: "start" });
  document.querySelector("#title").focus({ preventScroll: true });
}

function openTask(task) {
  document.querySelector("#viewBody").innerHTML = `
    <h2>${escapeHTML(task.title)}</h2>
    <dl class="detail">
      <dt>Description</dt><dd>${escapeHTML(task.description || "No description provided.")}</dd>
      <dt>Due date</dt><dd>${formatDate(task.due)}</dd>
      <dt>Priority</dt><dd>${escapeHTML(task.priority)}</dd>
      <dt>Category</dt><dd>${escapeHTML(task.category)}</dd>
      <dt>Status</dt><dd>${escapeHTML(task.status)}</dd>
    </dl>`;
  viewDialog.showModal();
}

taskForm.addEventListener("submit", event => {
  event.preventDefault();
  clearValidation();

  const titleInput = document.querySelector("#title");
  const dueInput = document.querySelector("#due");
  const title = titleInput.value.trim();
  let valid = true;

  if (!title) {
    document.querySelector("#titleErr").textContent = "Enter a task title.";
    titleInput.classList.add("bad");
    titleInput.setAttribute("aria-invalid", "true");
    valid = false;
  }
  if (!dueInput.value) {
    document.querySelector("#dueErr").textContent = "Choose a due date.";
    dueInput.classList.add("bad");
    dueInput.setAttribute("aria-invalid", "true");
    valid = false;
  }
  if (!valid) return;

  const existingTask = tasks.find(task => task.id === editingId);
  const task = {
    id: editingId || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`),
    title,
    description: document.querySelector("#desc").value.trim(),
    due: dueInput.value,
    priority: document.querySelector("#priority").value,
    category: document.querySelector("#category").value,
    status: document.querySelector("#status").value,
    createdAt: existingTask?.createdAt || new Date().toISOString()
  };

  if (editingId) {
    tasks = tasks.map(item => item.id === editingId ? task : item);
  } else {
    tasks.push(task);
  }

  const wasEditing = Boolean(editingId);
  finishEditing();
  if (saveTasks()) showToast(wasEditing ? "Task updated." : "Task added.");
});

document.querySelector("#cancelEdit").addEventListener("click", finishEditing);
document.querySelector("#nav").addEventListener("click", event => {
  const button = event.target.closest("[data-view]");
  if (!button) return;
  activeView = button.dataset.view;
  render();
  closeSidebar();
});

document.querySelector(".stats").addEventListener("click", event => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  activeView = button.dataset.filter;
  render();
});

[searchInput, statusFilter, priorityFilter, sortSelect].forEach(control => {
  control.addEventListener(control === searchInput ? "input" : "change", render);
});

taskList.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const task = tasks.find(item => item.id === button.dataset.id);
  if (!task) return;

  switch (button.dataset.action) {
    case "view":
      openTask(task);
      break;
    case "edit":
      startEditing(task);
      break;
    case "complete":
      task.status = task.status === "Completed" ? "Pending" : "Completed";
      render();
      if (saveTasks()) showToast(task.status === "Completed" ? "Task completed." : "Task reopened.");
      break;
    case "delete":
      deletingId = task.id;
      document.querySelector("#delText").textContent = `“${task.title}” will be permanently removed.`;
      deleteDialog.showModal();
      break;
  }
});

document.querySelector("#confirmDel").addEventListener("click", () => {
  tasks = tasks.filter(task => task.id !== deletingId);
  deletingId = null;
  deleteDialog.close();
  render();
  if (saveTasks()) showToast("Task deleted.");
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => button.closest("dialog").close());
});

[viewDialog, deleteDialog].forEach(dialog => {
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
});

function closeSidebar() {
  sidebar.classList.remove("open");
  scrim.classList.remove("show");
  document.querySelector("#menuBtn").setAttribute("aria-expanded", "false");
}

document.querySelector("#menuBtn").addEventListener("click", () => {
  const isOpen = sidebar.classList.toggle("open");
  scrim.classList.toggle("show", isOpen);
  document.querySelector("#menuBtn").setAttribute("aria-expanded", String(isOpen));
});
scrim.addEventListener("click", closeSidebar);
document.querySelector("#sideNew").addEventListener("click", closeSidebar);
document.querySelector("#menuBtn").setAttribute("aria-expanded", "false");

emptyState.addEventListener("click", event => {
  if (event.target.id === "emptyNew") {
    document.querySelector("#taskFormCard").scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelector("#title").focus({ preventScroll: true });
  }
  if (event.target.id === "clearFilters") {
    activeView = "";
    searchInput.value = "";
    statusFilter.value = "";
    priorityFilter.value = "";
    sortSelect.value = "asc";
    render();
  }
});

render();
if (storageLoadFailed) {
  showToast("Saved tasks could not be read. Check the browser console for details.");
}
