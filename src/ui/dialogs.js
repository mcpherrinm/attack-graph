/**
 * @typedef {Object} FieldDef
 * @property {string} name - Field key
 * @property {string} label - Display label
 * @property {'text' | 'textarea' | 'number' | 'select' | 'tags'} type
 * @property {string} [placeholder]
 * @property {boolean} [required]
 * @property {string | number} [defaultValue]
 * @property {{ value: string, label: string }[]} [options] - For select type
 * @property {number} [min]
 * @property {number} [max]
 * @property {number} [step]
 */

/**
 * Open a modal dialog with a form.
 * @param {Object} params
 * @param {string} params.title
 * @param {FieldDef[]} params.fields
 * @param {(values: Record<string, unknown>) => void} params.onSubmit
 * @param {string} [params.submitLabel]
 * @param {string} [params.submitClass]
 */
export function openDialog({ title, fields, onSubmit, submitLabel = 'Save', submitClass = 'btn--primary' }) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'modal';

  // Header
  const header = document.createElement('div');
  header.className = 'modal__header';
  header.innerHTML = `
    <span class="modal__title">${escapeHtml(title)}</span>
    <button class="btn btn--ghost btn--icon modal__close">&times;</button>
  `;
  modal.appendChild(header);

  // Body
  const body = document.createElement('div');
  body.className = 'modal__body';

  /** @type {Map<string, HTMLElement>} */
  const fieldElements = new Map();

  for (const field of fields) {
    const fieldDiv = document.createElement('div');
    fieldDiv.className = 'field';

    const label = document.createElement('label');
    label.className = 'field__label';
    label.textContent = field.label;
    fieldDiv.appendChild(label);

    if (field.type === 'text' || field.type === 'number') {
      const input = document.createElement('input');
      input.className = 'input';
      input.type = field.type;
      input.name = field.name;
      if (field.placeholder) input.placeholder = field.placeholder;
      if (field.defaultValue !== undefined) input.value = String(field.defaultValue);
      if (field.min !== undefined) input.min = String(field.min);
      if (field.max !== undefined) input.max = String(field.max);
      if (field.step !== undefined) input.step = String(field.step);
      if (field.required) input.required = true;
      fieldDiv.appendChild(input);
      fieldElements.set(field.name, input);
    } else if (field.type === 'textarea') {
      const textarea = document.createElement('textarea');
      textarea.className = 'input';
      textarea.name = field.name;
      if (field.placeholder) textarea.placeholder = field.placeholder;
      if (field.defaultValue !== undefined) textarea.value = String(field.defaultValue);
      fieldDiv.appendChild(textarea);
      fieldElements.set(field.name, textarea);
    } else if (field.type === 'select') {
      const select = document.createElement('select');
      select.className = 'input';
      select.name = field.name;
      for (const opt of field.options || []) {
        const option = document.createElement('option');
        option.value = opt.value;
        option.textContent = opt.label;
        if (field.defaultValue !== undefined && String(field.defaultValue) === opt.value) {
          option.selected = true;
        }
        select.appendChild(option);
      }
      fieldDiv.appendChild(select);
      fieldElements.set(field.name, select);
    } else if (field.type === 'tags') {
      const tagContainer = createTagInput(field);
      fieldDiv.appendChild(tagContainer);
      fieldElements.set(field.name, tagContainer);
    }

    body.appendChild(fieldDiv);
  }

  modal.appendChild(body);

  // Footer
  const footer = document.createElement('div');
  footer.className = 'modal__footer';
  footer.innerHTML = `
    <button class="btn btn--ghost modal__cancel">Cancel</button>
    <button class="btn ${submitClass} modal__submit">${escapeHtml(submitLabel)}</button>
  `;
  modal.appendChild(footer);

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // Focus first input
  const firstInput = body.querySelector('input, textarea, select');
  if (firstInput instanceof HTMLElement) {
    firstInput.focus();
  }

  /** Collect form values and submit. */
  function submit() {
    /** @type {Record<string, unknown>} */
    const values = {};
    for (const field of fields) {
      const el = fieldElements.get(field.name);
      if (!el) continue;

      if (field.type === 'tags') {
        values[field.name] = getTagValues(el);
      } else if (field.type === 'number') {
        values[field.name] = parseFloat(/** @type {HTMLInputElement} */ (el).value) || 0;
      } else if (field.type === 'select') {
        values[field.name] = /** @type {HTMLSelectElement} */ (el).value || null;
      } else {
        values[field.name] = /** @type {HTMLInputElement} */ (el).value;
      }
    }

    // Basic validation
    for (const field of fields) {
      if (field.required && !values[field.name]) {
        const el = fieldElements.get(field.name);
        if (el instanceof HTMLElement) el.focus();
        return;
      }
    }

    onSubmit(values);
    close();
  }

  /** Close the dialog. */
  function close() {
    overlay.remove();
  }

  // Event listeners
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  header.querySelector('.modal__close')?.addEventListener('click', close);
  footer.querySelector('.modal__cancel')?.addEventListener('click', close);
  footer.querySelector('.modal__submit')?.addEventListener('click', submit);

  // Enter key submits
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      submit();
    }
    if (e.key === 'Escape') {
      close();
    }
  });
}

/**
 * Show a confirmation dialog.
 * @param {string} message
 * @returns {Promise<boolean>}
 */
export function confirm(message) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.width = '380px';

    modal.innerHTML = `
      <div class="modal__header">
        <span class="modal__title">Confirm</span>
      </div>
      <div class="modal__body">
        <p style="color: var(--text-secondary); font-size: var(--text-sm);">${escapeHtml(message)}</p>
      </div>
      <div class="modal__footer">
        <button class="btn btn--ghost modal__cancel">Cancel</button>
        <button class="btn btn--danger modal__confirm">Confirm</button>
      </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const close = (/** @type {boolean} */ result) => {
      overlay.remove();
      resolve(result);
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close(false);
    });
    modal.querySelector('.modal__cancel')?.addEventListener('click', () => close(false));
    modal.querySelector('.modal__confirm')?.addEventListener('click', () => close(true));
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close(false);
    });

    /** @type {HTMLButtonElement | null} */
    const confirmBtn = modal.querySelector('.modal__confirm');
    confirmBtn?.focus();
  });
}

/**
 * Show a toast notification.
 * @param {string} message
 * @param {'success' | 'error' | 'info'} [type]
 * @param {number} [duration]
 */
export function showToast(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

/**
 * Create a tag input widget.
 * @param {FieldDef} field
 * @returns {HTMLElement}
 */
function createTagInput(field) {
  const container = document.createElement('div');
  container.className = 'tag-input';
  container.dataset.fieldName = field.name;

  const input = document.createElement('input');
  input.className = 'tag-input__field';
  input.placeholder = field.placeholder || 'Type and press Enter';

  // Pre-populate with default tags
  if (field.defaultValue && typeof field.defaultValue === 'string') {
    const tags = field.defaultValue.split(',').filter((t) => t.trim());
    for (const tag of tags) {
      addTag(container, tag.trim(), 'attack');
    }
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = input.value.trim();
      if (val) {
        addTag(container, val, 'attack');
        input.value = '';
      }
    }
    if (e.key === 'Backspace' && !input.value) {
      const tags = container.querySelectorAll('.tag');
      if (tags.length > 0) {
        tags[tags.length - 1].remove();
      }
    }
  });

  container.appendChild(input);
  container.addEventListener('click', () => input.focus());

  return container;
}

/**
 * Add a tag element to a tag input container.
 * @param {HTMLElement} container
 * @param {string} value
 * @param {string} variant
 */
function addTag(container, value, variant) {
  const input = container.querySelector('.tag-input__field');
  const tag = document.createElement('span');
  tag.className = `tag tag--${variant}`;
  tag.innerHTML = `${escapeHtml(value)} <span class="tag__remove">&times;</span>`;
  tag.dataset.value = value;
  tag.querySelector('.tag__remove')?.addEventListener('click', () => tag.remove());
  container.insertBefore(tag, input);
}

/**
 * Get tag values from a tag input container.
 * @param {HTMLElement} container
 * @returns {string[]}
 */
function getTagValues(container) {
  return Array.from(container.querySelectorAll('.tag')).map(
    (tag) => /** @type {HTMLElement} */ (tag).dataset.value || '',
  );
}

/**
 * Escape HTML for safe insertion.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
