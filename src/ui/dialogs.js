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
  const overlay = el('div', { className: 'modal-overlay' });
  const modal = el('div', { className: 'modal' });

  // Header
  const header = el('div', { className: 'modal__header' });
  const titleSpan = el('span', { className: 'modal__title' }, title);
  const closeBtn = el('button', { className: 'btn btn--ghost btn--icon modal__close' }, '\u00d7');
  header.append(titleSpan, closeBtn);
  modal.appendChild(header);

  // Body
  const body = el('div', { className: 'modal__body' });

  /** @type {Map<string, HTMLElement>} */
  const fieldElements = new Map();

  for (const fieldDef of fields) {
    const fieldDiv = el('div', { className: 'field' });
    fieldDiv.appendChild(el('label', { className: 'field__label' }, fieldDef.label));

    if (fieldDef.type === 'text' || fieldDef.type === 'number') {
      const input = /** @type {HTMLInputElement} */ (document.createElement('input'));
      input.className = 'input';
      input.type = fieldDef.type;
      input.name = fieldDef.name;
      if (fieldDef.placeholder) input.placeholder = fieldDef.placeholder;
      if (fieldDef.defaultValue !== undefined) input.value = String(fieldDef.defaultValue);
      if (fieldDef.min !== undefined) input.min = String(fieldDef.min);
      if (fieldDef.max !== undefined) input.max = String(fieldDef.max);
      if (fieldDef.step !== undefined) input.step = String(fieldDef.step);
      if (fieldDef.required) input.required = true;
      fieldDiv.appendChild(input);
      fieldElements.set(fieldDef.name, input);
    } else if (fieldDef.type === 'textarea') {
      const textarea = /** @type {HTMLTextAreaElement} */ (document.createElement('textarea'));
      textarea.className = 'input';
      textarea.name = fieldDef.name;
      if (fieldDef.placeholder) textarea.placeholder = fieldDef.placeholder;
      if (fieldDef.defaultValue !== undefined) textarea.value = String(fieldDef.defaultValue);
      fieldDiv.appendChild(textarea);
      fieldElements.set(fieldDef.name, textarea);
    } else if (fieldDef.type === 'select') {
      const select = /** @type {HTMLSelectElement} */ (document.createElement('select'));
      select.className = 'input';
      select.name = fieldDef.name;
      for (const opt of fieldDef.options || []) {
        const option = /** @type {HTMLOptionElement} */ (document.createElement('option'));
        option.value = opt.value;
        option.textContent = opt.label;
        if (fieldDef.defaultValue !== undefined && String(fieldDef.defaultValue) === opt.value) {
          option.selected = true;
        }
        select.appendChild(option);
      }
      fieldDiv.appendChild(select);
      fieldElements.set(fieldDef.name, select);
    } else if (fieldDef.type === 'tags') {
      const tagContainer = createTagInput(fieldDef);
      fieldDiv.appendChild(tagContainer);
      fieldElements.set(fieldDef.name, tagContainer);
    }

    body.appendChild(fieldDiv);
  }

  modal.appendChild(body);

  // Footer
  const footer = el('div', { className: 'modal__footer' });
  const cancelBtn = el('button', { className: 'btn btn--ghost modal__cancel' }, 'Cancel');
  const submitBtn = el('button', { className: `btn ${submitClass} modal__submit` }, submitLabel);
  footer.append(cancelBtn, submitBtn);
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
    for (const fieldDef of fields) {
      const fieldEl = fieldElements.get(fieldDef.name);
      if (!fieldEl) continue;

      if (fieldDef.type === 'tags') {
        values[fieldDef.name] = getTagValues(fieldEl);
      } else if (fieldDef.type === 'number') {
        values[fieldDef.name] = parseFloat(/** @type {HTMLInputElement} */ (fieldEl).value) || 0;
      } else if (fieldDef.type === 'select') {
        values[fieldDef.name] = /** @type {HTMLSelectElement} */ (fieldEl).value || null;
      } else {
        values[fieldDef.name] = /** @type {HTMLInputElement} */ (fieldEl).value;
      }
    }

    // Basic validation
    for (const fieldDef of fields) {
      if (fieldDef.required && !values[fieldDef.name]) {
        const fieldEl = fieldElements.get(fieldDef.name);
        if (fieldEl instanceof HTMLElement) fieldEl.focus();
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
  closeBtn.addEventListener('click', close);
  cancelBtn.addEventListener('click', close);
  submitBtn.addEventListener('click', submit);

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
    const overlay = el('div', { className: 'modal-overlay' });
    const modal = el('div', { className: 'modal' });
    modal.style.width = '380px';

    const header = el('div', { className: 'modal__header' });
    header.appendChild(el('span', { className: 'modal__title' }, 'Confirm'));
    modal.appendChild(header);

    const body = el('div', { className: 'modal__body' });
    const p = el('p', { style: 'color: var(--text-secondary); font-size: var(--text-sm);' }, message);
    body.appendChild(p);
    modal.appendChild(body);

    const footer = el('div', { className: 'modal__footer' });
    const cancelBtn = el('button', { className: 'btn btn--ghost modal__cancel' }, 'Cancel');
    const confirmBtn = el('button', { className: 'btn btn--danger modal__confirm' }, 'Confirm');
    footer.append(cancelBtn, confirmBtn);
    modal.appendChild(footer);

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const close = (/** @type {boolean} */ result) => {
      overlay.remove();
      resolve(result);
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close(false);
    });
    cancelBtn.addEventListener('click', () => close(false));
    confirmBtn.addEventListener('click', () => close(true));
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close(false);
    });

    /** @type {HTMLButtonElement} */ (confirmBtn).focus();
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

  const toast = el('div', { className: `toast toast--${type}` }, message);
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// --- Helpers ---

/**
 * Create an element with optional attributes and text content.
 * @param {string} tag
 * @param {Record<string, string>} [attrs]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, attrs, text) {
  const e = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'className') e.className = v;
      else if (k === 'style') e.setAttribute('style', v);
      else e.setAttribute(k, v);
    }
  }
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * Create a tag input widget.
 * @param {FieldDef} fieldDef
 * @returns {HTMLElement}
 */
function createTagInput(fieldDef) {
  const container = el('div', { className: 'tag-input' });
  container.dataset.fieldName = fieldDef.name;

  const input = /** @type {HTMLInputElement} */ (document.createElement('input'));
  input.className = 'tag-input__field';
  input.placeholder = fieldDef.placeholder || 'Type and press Enter';

  // Pre-populate with default tags
  if (fieldDef.defaultValue && typeof fieldDef.defaultValue === 'string') {
    const tags = fieldDef.defaultValue.split(',').filter((t) => t.trim());
    for (const tag of tags) {
      addTag(container, tag.trim());
    }
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = input.value.trim();
      if (val) {
        addTag(container, val);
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
 */
function addTag(container, value) {
  const input = container.querySelector('.tag-input__field');
  const tag = el('span', { className: 'tag tag--attack' });
  tag.dataset.value = value;
  tag.appendChild(document.createTextNode(value + ' '));
  const removeBtn = el('span', { className: 'tag__remove' }, '\u00d7');
  removeBtn.addEventListener('click', () => tag.remove());
  tag.appendChild(removeBtn);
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
