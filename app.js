/**
 * COMMAND — Advanced Task Manager
 * app.js — Main application logic
 * Modular, well-commented vanilla JS with full feature set
 */

'use strict';

// ============================================================
// 1. STATE & STORAGE 
// ============================================================

const APP_KEY = 'command_tasks_v1';
const BRAIN_KEY = 'command_brain_v1';
const THEME_KEY = 'command_theme';

/** Application state */
const state = {
  tasks: [],        // Main task array
  brainDump: [],    // Brain dump items
  editingId: null,  // ID of task being edited
  deleteId: null,   // ID of task to be deleted
  filters: { status: 'all', priority: 'all', category: 'all' },
  sortBy: 'created',
  activeTab: 'list',
  dragSrcId: null,   // Kanban drag source task ID
  brainDragIdx: null // Brain dump drag index
};

/** Load tasks from localStorage */
function loadState() {
  try {
    const raw = localStorage.getItem(APP_KEY);
    state.tasks = raw ? JSON.parse(raw) : getSampleTasks();
    const brainRaw = localStorage.getItem(BRAIN_KEY);
    state.brainDump = brainRaw ? JSON.parse(brainRaw) : [];
  } catch (e) {
    state.tasks = getSampleTasks();
    state.brainDump = [];
  }
}

/** Persist tasks to localStorage */
function saveState() {
  localStorage.setItem(APP_KEY, JSON.stringify(state.tasks));
  localStorage.setItem(BRAIN_KEY, JSON.stringify(state.brainDump));
}

/** Generate a unique ID */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

/** Sample seed tasks for first-time users */
function getSampleTasks() {
  const now = Date.now();
  const hour = 3600000;
  return [
    {
      id: uid(), title: 'Define Q3 product strategy', description: 'Align on OKRs with leadership team and set milestones.',
      priority: 'high', status: 'inprogress', category: 'strategic',
      urgent: true, important: true, focusCategory: 'mustwin',
      deadline: new Date(now + 2 * hour * 24).toISOString().slice(0, 16),
      createdAt: now - hour * 48, startedAt: now - hour * 24, completedAt: null
    },
    {
      id: uid(), title: 'Review onboarding module draft', description: 'Check all slides and add facilitator notes.',
      priority: 'medium', status: 'todo', category: 'operational',
      urgent: false, important: true, focusCategory: 'none',
      deadline: new Date(now + 5 * hour * 24).toISOString().slice(0, 16),
      createdAt: now - hour * 24, startedAt: null, completedAt: null
    },
    {
      id: uid(), title: 'Update The Report', description: 'Refresh with latest updates.',
      priority: 'low', status: 'todo', category: 'strategic',
      urgent: false, important: false, focusCategory: 'quickwin',
      deadline: new Date(now + 10 * hour * 24).toISOString().slice(0, 16),
      createdAt: now - hour * 12, startedAt: null, completedAt: null
    }
  ];
}

// ============================================================
// 2. TASK CRUD
// ============================================================

/** Create a new task from modal form data */
function createTask() {
  const title = document.getElementById('task-title').value.trim();
  if (!title) { showNotification('Task title is required.', 'error'); return; }

  const task = {
    id: state.editingId || uid(),
    title,
    description: document.getElementById('task-desc').value.trim(),
    priority: document.querySelector('.priority-btn.active')?.dataset.priority || 'medium',
    category: document.querySelector('.category-btn.active')?.dataset.category || 'operational',
    status: document.getElementById('task-status').value,
    deadline: document.getElementById('task-deadline').value,
    urgent: document.querySelector('.toggle-btn[data-urgent].active')?.dataset.urgent === 'true',
    important: document.querySelector('.toggle-btn[data-important].active')?.dataset.important === 'true',
    focusCategory: document.getElementById('task-focus').value,
    createdAt: Date.now(),
    startedAt: null,
    completedAt: null
  };

  if (state.editingId) {
    // Preserve timestamps from existing task
    const existing = state.tasks.find(t => t.id === state.editingId);
    if (existing) {
      task.createdAt = existing.createdAt;
      task.startedAt = existing.startedAt;
      task.completedAt = existing.completedAt;
    }
    // If status changed to inprogress, record start time
    if (task.status === 'inprogress' && !task.startedAt) task.startedAt = Date.now();
    if (task.status === 'done' && !task.completedAt) task.completedAt = Date.now();
    state.tasks = state.tasks.map(t => t.id === state.editingId ? task : t);
    showNotification('Task updated.', 'success');
  } else {
    if (task.status === 'inprogress') task.startedAt = Date.now();
    if (task.status === 'done') { task.startedAt = task.startedAt || Date.now(); task.completedAt = Date.now(); }
    state.tasks.unshift(task);
    showNotification('Task created.', 'success');
  }

  saveState();
  closeModal();
  renderAll();
  checkDeadlineNotifications();
}

/** Delete a task by ID */
function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  saveState();
  renderAll();
  showNotification('Task deleted.', 'info');
}

/** Toggle task status between todo/done quickly */
function toggleTaskDone(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  if (task.status === 'done') {
    task.status = 'todo';
    task.completedAt = null;
  } else {
    task.status = 'done';
    if (!task.startedAt) task.startedAt = task.createdAt;
    task.completedAt = Date.now();
  }
  saveState();
  renderAll();
}

/** Move task to a different kanban status */
function moveTaskStatus(id, newStatus) {
  const task = state.tasks.find(t => t.id === id);
  if (!task || task.status === newStatus) return;
  task.status = newStatus;
  if (newStatus === 'inprogress' && !task.startedAt) task.startedAt = Date.now();
  if (newStatus === 'done') {
    if (!task.startedAt) task.startedAt = task.createdAt;
    task.completedAt = Date.now();
  }
  if (newStatus !== 'done') task.completedAt = null;
  saveState();
  renderAll();
}

// ============================================================
// 3. MODAL
// ============================================================

function openModal(taskId = null) {
  console.log('Opening modal for task ID:', taskId);
  state.editingId = taskId;
  const modal = document.getElementById('task-modal');
  const title = document.getElementById('modal-title');

  if (taskId) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;
    title.textContent = 'Edit Task';
    document.getElementById('task-title').value = task.title;
    document.getElementById('task-desc').value = task.description || '';
    document.getElementById('task-deadline').value = task.deadline || '';
    document.getElementById('task-status').value = task.status;
    document.getElementById('task-focus').value = task.focusCategory || 'none';

    // Selectors
    setActiveSelector('.priority-btn', '[data-priority="' + task.priority + '"]');
    setActiveSelector('.category-btn', '[data-category="' + task.category + '"]');
    setActiveToggle('[data-urgent]', task.urgent ? '[data-urgent="true"]' : '[data-urgent="false"]');
    setActiveToggle('[data-important]', task.important ? '[data-important="true"]' : '[data-important="false"]');
  } else {
    title.textContent = 'New Task';
    document.getElementById('task-title').value = '';
    document.getElementById('task-desc').value = '';
    document.getElementById('task-deadline').value = '';
    document.getElementById('task-status').value = 'todo';
    document.getElementById('task-focus').value = 'none';
    setActiveSelector('.priority-btn', '[data-priority="medium"]');
    setActiveSelector('.category-btn', '[data-category="strategic"]');
    setActiveToggle('[data-urgent]', '[data-urgent="true"]');
    setActiveToggle('[data-important]', '[data-important="true"]');
  }

  modal.classList.remove('hidden');
  document.getElementById('task-title').focus();
}

function closeModal() {
  document.getElementById('task-modal').classList.add('hidden');
  state.editingId = null;
}

function setActiveSelector(allSelector, targetSelector) {
  document.querySelectorAll(allSelector).forEach(b => b.classList.remove('active'));
  const target = document.querySelector(targetSelector);
  if (target) target.classList.add('active');
}

function setActiveToggle(groupSelector, targetSelector) {
  document.querySelectorAll(groupSelector).forEach(b => b.classList.remove('active'));
  const target = document.querySelector(targetSelector);
  if (target) target.classList.add('active');
}

// ============================================================
// 4. FILTERING & SORTING
// ============================================================

/** Get filtered and sorted task list */
function getFilteredTasks() {
  let tasks = [...state.tasks];

  if (state.filters.status !== 'all') tasks = tasks.filter(t => t.status === state.filters.status);
  if (state.filters.priority !== 'all') tasks = tasks.filter(t => t.priority === state.filters.priority);
  if (state.filters.category !== 'all') tasks = tasks.filter(t => t.category === state.filters.category);

  const priorityOrder = { high: 0, medium: 1, low: 2 };
  tasks.sort((a, b) => {
    if (state.sortBy === 'deadline') {
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline) - new Date(b.deadline);
    }
    if (state.sortBy === 'priority') return priorityOrder[a.priority] - priorityOrder[b.priority];
    return b.createdAt - a.createdAt; // default: created
  });

  return tasks;
}

// ============================================================
// 5. RENDERING
// ============================================================

/** Render all views */
function renderAll() {
  renderTaskList();
  renderKanban();
  renderMatrix();
  renderFocus();
  renderAnalytics();
  renderBrainDump();
}

/* ---- Task List View ---- */
function renderTaskList() {
  const container = document.getElementById('task-cards');
  const emptyState = document.getElementById('empty-state');
  const tasks = getFilteredTasks();

  container.innerHTML = '';
  if (tasks.length === 0) {
    emptyState.style.display = 'block';
    container.style.display = 'none';
    return;
  }
  emptyState.style.display = 'none';
  container.style.display = 'flex';

  tasks.forEach(task => {
    container.appendChild(buildTaskCard(task));
  });
}

function buildTaskCard(task) {
  const el = document.createElement('div');
  const isOverdue = isTaskOverdue(task);
  el.className = `task-card priority-${task.priority} status-${task.status}${isOverdue ? ' overdue' : ''}`;
  el.dataset.id = task.id;

  el.innerHTML = `
    <div class="task-check ${task.status === 'done' ? 'checked' : ''}"
         onclick="toggleTaskDone('${task.id}')" title="Toggle complete">
      ${task.status === 'done' ? '✓' : ''}
    </div>
    <div class="task-body">
      <div class="task-title">${escapeHtml(task.title)}</div>
      ${task.description ? `<div class="task-desc">${escapeHtml(task.description)}</div>` : ''}
      <div class="task-meta" ">
        <span class="tag tag-priority-${task.priority}">${task.priority.toUpperCase()}</span>
        <span class="tag tag-${task.category}">${capitalize(task.category)}</span>
        <span class="tag tag-status-${task.status}">${statusLabel(task.status)}</span>
        ${task.deadline ? `<span class="deadline-tag ${isOverdue ? 'overdue' : ''}">
          ${isOverdue ? '⚠ OVERDUE — ' : '◷ '}${formatDeadline(task.deadline)}
          
        </span>` : ''}
      </div>
    </div>
    <div class="task-actions">
      <button class="action-btn" onclick="openModal('${task.id}')" title="Edit">✎</button>
      
      <button class="action-btn delete" onclick="promptDelete('${task.id}')" title="Delete">✕</button>
    </div>
  `;
  el.addEventListener('click', () => openModal(task.id));
  return el;
}

/* ---- Kanban View ---- */
function renderKanban() {
  const columns = ['todo', 'inprogress', 'done'];
  columns.forEach(status => {
    const col = document.getElementById(`kanban-${status}`);
    const countEl = document.getElementById(`kanban-count-${status}`);
    col.innerHTML = '';
    const tasks = state.tasks.filter(t => t.status === status);
    countEl.textContent = tasks.length;

    tasks.forEach(task => {
      col.appendChild(buildKanbanCard(task));
    });

    // Drop zone events
    col.addEventListener('dragover', onKanbanDragOver);
    col.addEventListener('dragleave', onKanbanDragLeave);
    col.addEventListener('drop', onKanbanDrop);
  });
}

function buildKanbanCard(task) {
  const el = document.createElement('div');
  const isOverdue = isTaskOverdue(task);
  el.className = `kanban-card priority-${task.priority}${isOverdue ? ' overdue' : ''}`;
  el.draggable = true;
  el.dataset.id = task.id;

  el.innerHTML = `
    <div class="kanban-card-title">${escapeHtml(task.title)}</div>
    <div class="kanban-card-meta">
      <span class="tag tag-priority-${task.priority}">${task.priority.toUpperCase()}</span>
      <span class="tag tag-${task.category}">${capitalize(task.category)}</span>
      ${task.deadline ? `<span class="deadline-tag ${isOverdue ? 'overdue' : ''}">◷ ${formatDeadline(task.deadline)}</span>` : ''}
    </div>
  `;

  el.addEventListener('dragstart', e => {
    state.dragSrcId = task.id;
    el.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  el.addEventListener('dragend', () => {
    el.classList.remove('dragging');
    document.querySelectorAll('.kanban-cards').forEach(c => c.classList.remove('drag-over'));
  });

  el.addEventListener('click', () => openModal(task.id));

  return el;
}

function onKanbanDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  e.currentTarget.classList.add('drag-over');
}

function onKanbanDragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}

function onKanbanDrop(e) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  const newStatus = e.currentTarget.dataset.status;
  if (state.dragSrcId && newStatus) {
    moveTaskStatus(state.dragSrcId, newStatus);
    state.dragSrcId = null;
    showNotification(`Task moved to ${statusLabel(newStatus)}.`, 'success');
  }
}

/* ---- Eisenhower Matrix ---- */
function renderMatrix() {
  const quadrants = [
    { id: 'matrix-q1', urgent: true, important: true },
    { id: 'matrix-q2', urgent: false, important: true },
    { id: 'matrix-q3', urgent: true, important: false },
    { id: 'matrix-q4', urgent: false, important: false }
  ];

  quadrants.forEach(({ id, urgent, important }) => {
    const el = document.getElementById(id);
    el.innerHTML = '';
    const tasks = state.tasks.filter(t =>
      t.urgent === urgent && t.important === important && t.status !== 'done'
    );

    if (tasks.length === 0) {
      el.innerHTML = '<p class="empty-label" style="font-size:11px;">No tasks here</p>';
      return;
    }

    tasks.forEach(task => {
      const item = document.createElement('div');
      item.className = `matrix-task priority-${task.priority}`;
      item.innerHTML = `
        <div style="font-size:12px;font-weight:600;margin-bottom:4px">${escapeHtml(task.title)}</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap">
          <span class="tag tag-priority-${task.priority}">${task.priority.toUpperCase()}</span>
          ${task.deadline ? `<span class="deadline-tag ${isTaskOverdue(task) ? 'overdue' : ''}">◷ ${formatDeadline(task.deadline)}</span>` : ''}
        </div>
      `;
      item.addEventListener('click', () => openModal(task.id));
      el.appendChild(item);
    });
  });
}

/* ---- Daily Focus ---- */
function renderFocus() {
  const now = new Date();
  document.getElementById('focus-day').textContent = now.toLocaleDateString('en-US', { weekday: 'long' });
  document.getElementById('focus-full-date').textContent = now.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });

  const categories = ['mustwin', 'inprogress', 'quickwin'];
  let total = 0, done = 0;

  categories.forEach(cat => {
    const colId = cat === 'inprogress' ? 'focus-inprogress' : `focus-${cat}`;
    const countId = `focus-count-${cat}`;
    const el = document.getElementById(colId);
    const countEl = document.getElementById(countId);
    el.innerHTML = '';

    // mustwin & quickwin use focusCategory; inprogress uses status
    const tasks = cat === 'inprogress'
      ? state.tasks.filter(t => t.status === 'inprogress')
      : state.tasks.filter(t => t.focusCategory === cat);

    countEl.textContent = tasks.length;
    total += tasks.length;
    done += tasks.filter(t => t.status === 'done').length;

    if (tasks.length === 0) {
      el.innerHTML = '<p class="empty-label" style="font-size:12px;padding:12px">No tasks</p>';
      return;
    }

    tasks.forEach(task => {
      const item = document.createElement('div');
      item.className = `focus-task-item ${task.status === 'done' ? 'done-task' : ''}`;
      item.innerHTML = `
        <div class="focus-task-check ${task.status === 'done' ? 'checked' : ''}"
             onclick="toggleTaskDone('${task.id}')">
          ${task.status === 'done' ? '✓' : ''}
        </div>
        <span class="focus-task-label" style="flex:1;font-size:13px">${escapeHtml(task.title)}</span>
        <span class="tag tag-priority-${task.priority}">${task.priority[0].toUpperCase()}</span>
      `;
      el.appendChild(item);
    });
  });

  // Update progress ring
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  document.getElementById('focus-pct').textContent = pct + '%';
  const ring = document.getElementById('focus-ring');
  const circumference = 213.6;
  ring.style.strokeDashoffset = circumference - (pct / 100) * circumference;
}

/* ---- Brain Dump ---- */
function renderBrainDump() {
  const container = document.getElementById('brain-items');
  container.innerHTML = '';

  if (state.brainDump.length === 0) {
    container.innerHTML = '<p class="empty-label" style="text-align:center;padding:20px">No thoughts yet — start typing above!</p>';
    return;
  }

  state.brainDump.forEach((item, idx) => {
    const el = document.createElement('div');
    el.className = 'brain-item';
    el.draggable = true;
    el.dataset.idx = idx;
    el.innerHTML = `
      <span class="brain-drag-handle">⠿</span>
      <div class="brain-text" contenteditable="true" data-idx="${idx}">${escapeHtml(item.text)}</div>
      <button class="brain-del" onclick="deleteBrainItem(${idx})" title="Delete">✕</button>
    `;

    // Save edits on blur
    const textEl = el.querySelector('.brain-text');
    textEl.addEventListener('blur', () => {
      state.brainDump[idx].text = textEl.textContent;
      saveState();
    });

    // Drag-and-drop reorder
    el.addEventListener('dragstart', e => {
      state.brainDragIdx = idx;
      el.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('dragging');
    });
    el.addEventListener('dragover', e => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    });
    el.addEventListener('drop', e => {
      e.preventDefault();
      const fromIdx = state.brainDragIdx;
      const toIdx = idx;
      if (fromIdx === toIdx || fromIdx === null) return;
      const [moved] = state.brainDump.splice(fromIdx, 1);
      state.brainDump.splice(toIdx, 0, moved);
      state.brainDragIdx = null;
      saveState();
      renderBrainDump();
    });

    container.appendChild(el);
  });
}

function addBrainItem() {
  const input = document.getElementById('brain-input');
  const text = input.value.trim();
  if (!text) return;
  state.brainDump.push({ id: uid(), text, createdAt: Date.now() });
  input.value = '';
  saveState();
  renderBrainDump();
}

function deleteBrainItem(idx) {
  state.brainDump.splice(idx, 1);
  saveState();
  renderBrainDump();
}

/* ---- Analytics ---- */
function renderAnalytics() {
  const tasks = state.tasks;
  const total = tasks.length;
  const done = tasks.filter(t => t.status === 'done').length;
  const inprogress = tasks.filter(t => t.status === 'inprogress').length;
  const todo = tasks.filter(t => t.status === 'todo').length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  document.getElementById('kpi-total').textContent = total;
  document.getElementById('kpi-done').textContent = done;
  document.getElementById('kpi-inprogress').textContent = inprogress;
  document.getElementById('kpi-todo').textContent = todo;
  document.getElementById('kpi-pct').textContent = pct + '%';
  document.getElementById('kpi-progress-fill').style.width = pct + '%';

  // Category split
  const strategic = tasks.filter(t => t.category === 'strategic').length;
  const operational = tasks.filter(t => t.category === 'operational').length;
  const strategicPct = total > 0 ? Math.round((strategic / total) * 100) : 0;
  const operationalPct = total > 0 ? 100 - strategicPct : 0;

  document.getElementById('split-strategic').style.width = strategicPct + '%';
  document.getElementById('split-operational').style.width = operationalPct + '%';
  document.getElementById('strategic-pct').textContent = strategicPct + '%';
  document.getElementById('operational-pct').textContent = operationalPct + '%';

  // Category feedback message
  const msgEl = document.getElementById('category-message');
  if (total === 0) {
    msgEl.textContent = 'Add some tasks to see insights.';
  } else if (strategicPct >= 30 && strategicPct <= 40) {
    msgEl.textContent = '✅ You are on track. Strategic balance is healthy.';
    msgEl.style.borderLeftColor = 'var(--accent-success)';
  } else if (strategicPct < 30) {
    msgEl.textContent = '⚠ You need to focus more on strategic work.';
    msgEl.style.borderLeftColor = 'var(--accent-warning)';
  } else {
    msgEl.textContent = '🔵 High strategic focus — balance with operational delivery.';
    msgEl.style.borderLeftColor = 'var(--accent-primary)';
  }

  // Priority distribution
  const high = tasks.filter(t => t.priority === 'high').length;
  const medium = tasks.filter(t => t.priority === 'medium').length;
  const low = tasks.filter(t => t.priority === 'low').length;
  const pMax = Math.max(high, medium, low, 1);
  document.getElementById('pbar-high').style.width = (high / pMax * 100) + '%';
  document.getElementById('pbar-medium').style.width = (medium / pMax * 100) + '%';
  document.getElementById('pbar-low').style.width = (low / pMax * 100) + '%';
  document.getElementById('pcount-high').textContent = high;
  document.getElementById('pcount-medium').textContent = medium;
  document.getElementById('pcount-low').textContent = low;

  // Focus analytics rings
  renderFocusRing('mustwin', 'a-ring-mustwin', 'a-pct-mustwin', 150.8);
  renderFocusRing('quickwin', 'a-ring-quickwin', 'a-pct-quickwin', 150.8);
  const ipTasks = tasks.filter(t => t.status === 'inprogress');
  const ipDone = 0; // inprogress tasks that moved to done
  renderMiniRing('a-ring-inprogress', 'a-pct-inprogress', inprogress, total, 150.8);

  // Time tracker
  renderTimeTracker();

  // Overdue
  renderOverdueList();
}

function renderFocusRing(cat, ringId, pctId, circumference) {
  const tasks = state.tasks.filter(t => t.focusCategory === cat);
  const done = tasks.filter(t => t.status === 'done').length;
  const total = tasks.length;
  renderMiniRing(ringId, pctId, done, total, circumference);
}

function renderMiniRing(ringId, pctId, done, total, circumference) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const ring = document.getElementById(ringId);
  const pctEl = document.getElementById(pctId);
  if (ring) ring.style.strokeDashoffset = circumference - (pct / 100) * circumference;
  if (pctEl) pctEl.textContent = pct + '%';
}

function renderTimeTracker() {
  const el = document.getElementById('time-tracker-list');
  const doneTasks = state.tasks.filter(t => t.status === 'done' && t.startedAt && t.completedAt);
  el.innerHTML = '';

  if (doneTasks.length === 0) {
    el.innerHTML = '<p class="empty-label">No completed tasks yet</p>';
    return;
  }

  doneTasks.slice(0, 6).forEach(task => {
    const duration = task.completedAt - task.startedAt;
    const item = document.createElement('div');
    item.className = 'time-item';
    item.innerHTML = `
      <span style="font-size:13px;color:var(--text-primary);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">${escapeHtml(task.title)}</span>
      <span class="time-value">${formatDuration(duration)}</span>
    `;
    el.appendChild(item);
  });
}

function renderOverdueList() {
  const el = document.getElementById('overdue-list');
  const overdue = state.tasks.filter(t => isTaskOverdue(t));
  el.innerHTML = '';

  if (overdue.length === 0) {
    el.innerHTML = '<p class="empty-label">No overdue tasks 🎉</p>';
    return;
  }

  overdue.forEach(task => {
    const item = document.createElement('div');
    item.className = 'overdue-item';
    item.innerHTML = `
      <span class="overdue-dot">●</span>
      <span style="flex:1;font-size:13px;font-weight:600">${escapeHtml(task.title)}</span>
      <span style="font-family:'Space Mono',monospace;font-size:11px;color:var(--accent-danger)">${formatDeadline(task.deadline)}</span>
    `;
    item.addEventListener('click', () => openModal(task.id));
    el.appendChild(item);
  });
}

// ============================================================
// 6. DELETE CONFIRMATION
// ============================================================

function promptDelete(id) {
  state.deleteId = id;
  document.getElementById('confirm-modal').classList.remove('hidden');
}

function closeConfirmModal() {
  state.deleteId = null;
  document.getElementById('confirm-modal').classList.add('hidden');
}

// ============================================================
// 7. TABS
// ============================================================

function switchTab(tabName) {
  state.activeTab = tabName;

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });

  // Page title
  const titles = {
    list: 'Task List',
    kanban: 'Kanban Board',
    matrix: 'Eisenhower Matrix',
    focus: 'Daily Focus',
    braindump: 'Brain Dump',
    analytics: 'Analytics Dashboard'
  };
  document.getElementById('page-title').textContent = titles[tabName] || 'Tasks';

  // Filter bar visibility (only for list view)
  document.getElementById('filter-bar').style.display = tabName === 'list' ? 'flex' : 'none';

  renderAll();
}

// ============================================================
// 8. SEARCH
// ============================================================

function openSearch() {
  document.getElementById('search-overlay').classList.remove('hidden');
  document.getElementById('global-search').focus();
}

function closeSearch() {
  document.getElementById('search-overlay').classList.add('hidden');
  document.getElementById('global-search').value = '';
  document.getElementById('search-results').innerHTML = '';
}

function performSearch(query) {
  const results = document.getElementById('search-results');
  results.innerHTML = '';

  if (!query.trim()) return;

  const q = query.toLowerCase();
  const matches = state.tasks.filter(t =>
    t.title.toLowerCase().includes(q) ||
    (t.description || '').toLowerCase().includes(q)
  );

  if (matches.length === 0) {
    results.innerHTML = '<div class="search-result-item"><span class="search-result-title">No results found</span></div>';
    return;
  }

  matches.forEach(task => {
    const item = document.createElement('div');
    item.className = 'search-result-item';
    item.innerHTML = `
      <div class="search-result-title">${escapeHtml(task.title)}</div>
      <div class="search-result-meta">
        ${capitalize(task.status)} · ${task.priority} priority · ${capitalize(task.category)}
        ${task.deadline ? ' · ' + formatDeadline(task.deadline) : ''}
      </div>
    `;
    item.addEventListener('click', () => {
      closeSearch();
      openModal(task.id);
    });
    results.appendChild(item);
  });
}

// ============================================================
// 9. THEME
// ============================================================

function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem(THEME_KEY, next);
  document.getElementById('dark-mode-toggle').textContent = next === 'dark' ? '☽' : '☀';
}

function loadTheme() {
  const saved = localStorage.getItem(THEME_KEY) || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
  document.getElementById('dark-mode-toggle').textContent = saved === 'dark' ? '☽' : '☀';
}

// ============================================================
// 10. EXPORT / IMPORT
// ============================================================

function exportTasks() {
  const data = JSON.stringify({ tasks: state.tasks, brainDump: state.brainDump }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `command_tasks_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showNotification('Tasks exported as JSON.', 'success');
}

function importTasks(file) {
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if (data.tasks && Array.isArray(data.tasks)) {
        state.tasks = data.tasks;
        if (data.brainDump) state.brainDump = data.brainDump;
        saveState();
        renderAll();
        showNotification(`Imported ${data.tasks.length} tasks.`, 'success');
      } else {
        showNotification('Invalid file format.', 'error');
      }
    } catch {
      showNotification('Failed to parse JSON.', 'error');
    }
  };
  reader.readAsText(file);
}

// ============================================================
// 11. NOTIFICATIONS & DEADLINE ALERTS
// ============================================================

function showNotification(message, type = 'info') {
  const container = document.getElementById('notification-container');
  const el = document.createElement('div');
  el.className = `notification notif-${type}`;

  const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
  el.innerHTML = `<span class="notification-icon">${icons[type] || 'ℹ'}</span><span>${message}</span>`;

  container.appendChild(el);

  setTimeout(() => {
    el.classList.add('fade-out');
    setTimeout(() => el.remove(), 300);
  }, 3000);
}

function checkDeadlineNotifications() {
  const now = Date.now();
  const soon = now + 60 * 60 * 1000; // 1 hour ahead

  state.tasks.forEach(task => {
    if (task.status === 'done' || !task.deadline) return;
    const dl = new Date(task.deadline).getTime();
    if (dl < now) {
      showNotification(`"${task.title}" is overdue!`, 'error');
    } else if (dl < soon) {
      showNotification(`"${task.title}" is due within 1 hour.`, 'warning');
    }
  });
}

// ============================================================
// 12. UTILITY FUNCTIONS
// ============================================================

function isTaskOverdue(task) {
  return task.deadline && task.status !== 'done' && new Date(task.deadline) < new Date();
}

function formatDeadline(deadline) {
  if (!deadline) return '';
  const d = new Date(deadline);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
    ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(ms) {
  if (!ms || ms < 0) return '—';
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (hours < 24) return `${hours}h ${rem}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

function statusLabel(status) {
  return { todo: 'Not Started', inprogress: 'In Progress', done: 'Completed' }[status] || status;
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str || ''));
  return div.innerHTML;
}

function updatePageDate() {
  const el = document.getElementById('page-date');
  if (el) {
    el.textContent = new Date().toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
  }
}

// ============================================================
// 13. EVENT LISTENERS
// ============================================================

function initEventListeners() {
  // Sidebar navigation
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Add task button
  document.getElementById('add-task-btn').addEventListener('click', () => openModal());

  // Modal controls
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('cancel-task').addEventListener('click', closeModal);
  document.getElementById('save-task').addEventListener('click', createTask);

  // Close modal on backdrop click
  document.querySelector('#task-modal .modal-backdrop').addEventListener('click', closeModal);

  // Confirm delete
  document.getElementById('cancel-delete').addEventListener('click', closeConfirmModal);
  document.getElementById('confirm-delete').addEventListener('click', () => {
    if (state.deleteId) {
      deleteTask(state.deleteId);
      closeConfirmModal();
    }
  });
  document.querySelector('#confirm-modal .modal-backdrop').addEventListener('click', closeConfirmModal);

  // Priority selector in modal
  document.querySelectorAll('.priority-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.priority-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Category selector in modal
  document.querySelectorAll('.category-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Toggle selectors
  document.querySelectorAll('.toggle-btn[data-urgent]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toggle-btn[data-urgent]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  document.querySelectorAll('.toggle-btn[data-important]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toggle-btn[data-important]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Filters
  document.getElementById('filter-status').addEventListener('change', e => {
    state.filters.status = e.target.value;
    renderTaskList();
  });

  document.getElementById('filter-priority').addEventListener('change', e => {
    state.filters.priority = e.target.value;
    renderTaskList();
  });

  document.getElementById('filter-category').addEventListener('change', e => {
    state.filters.category = e.target.value;
    renderTaskList();
  });

  document.getElementById('sort-by').addEventListener('change', e => {
    state.sortBy = e.target.value;
    renderTaskList();
  });

  // Theme toggle
  document.getElementById('dark-mode-toggle').addEventListener('click', toggleTheme);

  // Export
  document.getElementById('export-btn').addEventListener('click', exportTasks);

  // Import
  document.getElementById('import-input').addEventListener('change', e => {
    if (e.target.files[0]) importTasks(e.target.files[0]);
    e.target.value = '';
  });

  // Search
  document.getElementById('search-btn').addEventListener('click', openSearch);
  document.getElementById('global-search').addEventListener('input', e => performSearch(e.target.value));
  document.querySelector('.search-overlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeSearch();
  });

  // Brain dump
  document.getElementById('brain-add-btn').addEventListener('click', addBrainItem);
  document.getElementById('brain-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addBrainItem(); }
  });

  // Sidebar mobile toggle
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Close sidebar when clicking outside (mobile)
  document.addEventListener('click', e => {
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('sidebar-toggle');
    if (window.innerWidth <= 768 && sidebar.classList.contains('open') &&
        !sidebar.contains(e.target) && e.target !== toggle) {
      sidebar.classList.remove('open');
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    // Ctrl+K = Search
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      openSearch();
    }
    // ESC = Close modals/search
    if (e.key === 'Escape') {
      closeSearch();
      closeModal();
      closeConfirmModal();
    }
    // Ctrl+N = New task
    if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
      e.preventDefault();
      openModal();
    }
  });

  // Enter key in task title = save
  document.getElementById('task-title').addEventListener('keydown', e => {
    if (e.key === 'Enter') createTask();
  });
}

// ============================================================
// 14. INIT
// ============================================================

function init() {
  loadState();
  loadTheme();
  updatePageDate();
  initEventListeners();
  switchTab('list'); // Default tab
  checkDeadlineNotifications();

  // Periodic deadline check every 5 minutes
  setInterval(checkDeadlineNotifications, 5 * 60 * 1000);

  // Update date every minute
  setInterval(updatePageDate, 60 * 1000);

  console.log('%cCOMMAND Task Manager v1.0', 'color:#4a7afa;font-weight:bold;font-size:16px;');
  console.log('%cKeyboard shortcuts: Ctrl+K (search), Ctrl+N (new task), ESC (close)', 'color:#8892a4;font-size:12px;');
}

// Start the app
document.addEventListener('DOMContentLoaded', init);
