// Тосты, диалоги, контекстное меню
import { h, clear } from './dom.js';
import { icon } from './icons.js';

// Тосты

export function toast(message, { actionLabel, onAction, duration = 3800 } = {}) {
  const region = document.getElementById('toasts');
  if (!region) return;
  const item = h(
    'div',
    { class: 'toast', role: 'status' },
    h('span', {}, message),
    actionLabel &&
      h(
        'button',
        {
          class: 'toast-action',
          type: 'button',
          onclick: () => {
            onAction?.();
            item.remove();
          },
        },
        actionLabel,
      ),
  );
  region.append(item);
  while (region.children.length > 3) region.firstElementChild.remove();
  setTimeout(() => item.classList.add('is-leaving'), duration);
  setTimeout(() => item.remove(), duration + 300);
}

// Диалоги на <dialog>: фокус внутри, Esc закрывает, фон недоступен

// setup(finish) позволяет содержимому закрыть диалог со своим значением
export function openDialog({ title, content, actions = [], onSubmit, setup }) {
  return new Promise((resolve) => {
    const titleId = `dialog-title-${Math.random().toString(36).slice(2, 8)}`;
    const form = h('form', { class: 'dialog-body', method: 'dialog' });
    const dialog = h(
      'dialog',
      { class: 'dialog', 'aria-labelledby': titleId },
      h(
        'div',
        { class: 'dialog-head' },
        h('h2', { id: titleId, class: 'dialog-title' }, title),
        h('button', { class: 'icon-button', type: 'button', 'aria-label': 'Закрыть', html: icon('x'), onclick: () => finish(null) }),
      ),
      form,
    );
    if (content) form.append(content);
    const footer = h('div', { class: 'dialog-actions' });
    for (const action of actions) {
      footer.append(
        h(
          'button',
          {
            class: `button ${action.variant === 'primary' ? 'button-primary' : action.variant === 'danger' ? 'button-danger' : 'button-ghost'}`,
            type: action.submit ? 'submit' : 'button',
            onclick: action.submit ? null : () => finish(action.value ?? null),
          },
          action.label,
        ),
      );
    }
    if (actions.length) form.append(footer);

    let done = false;
    function finish(value) {
      if (done) return;
      done = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = onSubmit ? onSubmit(form) : true;
      if (value !== undefined && value !== false) finish(value);
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(null);
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) finish(null);
    });

    setup?.(finish);
    document.body.append(dialog);
    dialog.showModal();
    const autofocus = dialog.querySelector('[autofocus]');
    if (autofocus) autofocus.focus();
  });
}

export function promptText({ title, label, value = '', submitLabel = 'Сохранить', maxLength = 60 }) {
  const inputId = `field-${Math.random().toString(36).slice(2, 8)}`;
  const errorId = `${inputId}-error`;
  const input = h('input', {
    class: 'field-input',
    id: inputId,
    name: 'value',
    type: 'text',
    value,
    maxlength: maxLength,
    autocomplete: 'off',
    autofocus: true,
    'aria-describedby': errorId,
  });
  const error = h('p', { class: 'field-error', id: errorId, 'aria-live': 'polite' });
  const content = h('div', { class: 'field' }, h('label', { class: 'field-label', for: inputId }, label), input, error);
  setTimeout(() => input.select(), 0);
  return openDialog({
    title,
    content,
    actions: [
      { label: 'Отмена', value: null },
      { label: submitLabel, variant: 'primary', submit: true },
    ],
    onSubmit: () => {
      const text = input.value.trim();
      if (!text) {
        error.textContent = 'Введите название.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return false;
      }
      return text;
    },
  });
}

export async function confirmAction({ title, text, confirmLabel = 'Удалить', danger = true }) {
  const result = await openDialog({
    title,
    content: h('p', { class: 'dialog-text' }, text),
    actions: [
      { label: 'Отмена', value: false },
      { label: confirmLabel, variant: danger ? 'danger' : 'primary', value: true },
    ],
  });
  return result === true;
}

// Контекстное меню. anchor: элемент или {x, y}. items: {label, icon, onSelect, href, external, danger} | 'separator'

let openMenuState = null;

export function closeMenu({ restoreFocus = true } = {}) {
  if (!openMenuState) return;
  const { element, returnFocus, cleanup } = openMenuState;
  openMenuState = null;
  cleanup();
  element.remove();
  if (restoreFocus && returnFocus?.isConnected) returnFocus.focus();
}

export function openMenu(anchor, items, { title } = {}) {
  closeMenu({ restoreFocus: false });
  const returnFocus = anchor instanceof HTMLElement ? anchor : document.activeElement;
  const list = h('ul', { class: 'menu-list', role: 'menu', 'aria-label': title || 'Действия' });
  for (const item of items) {
    if (item === 'separator') {
      list.append(h('li', { class: 'menu-separator', role: 'separator' }));
      continue;
    }
    const content = [item.icon ? h('span', { class: 'menu-icon', html: icon(item.icon, { size: 18 }) }) : null, h('span', { class: 'ellipsis' }, item.label)];
    const control = item.href
      ? h('a', { class: 'menu-item', role: 'menuitem', href: item.href, tabindex: '-1', target: item.external ? '_blank' : null, rel: item.external ? 'noopener' : null, download: item.download || null, onclick: () => closeMenu({ restoreFocus: false }) }, content)
      : h('button', {
          class: `menu-item${item.danger ? ' is-danger' : ''}`,
          role: 'menuitem',
          type: 'button',
          tabindex: '-1',
          onclick: () => {
            closeMenu();
            item.onSelect?.();
          },
        }, content);
    list.append(h('li', { role: 'none' }, control));
  }

  const element = h('div', { class: 'menu' }, title ? h('p', { class: 'menu-title ellipsis' }, title) : null, list);
  const backdrop = h('div', { class: 'menu-backdrop', onclick: () => closeMenu() });
  const wrapper = h('div', { class: 'menu-layer' }, backdrop, element);
  document.body.append(wrapper);

  // Позиция: рядом с кнопкой или курсором, в пределах окна. На телефоне меню снизу (CSS)
  const isSheet = window.matchMedia('(max-width: 767px)').matches;
  if (!isSheet) {
    const rect = anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
    const menuRect = element.getBoundingClientRect();
    let left = rect.right - menuRect.width;
    if (anchor instanceof HTMLElement === false) left = rect.left;
    left = Math.min(Math.max(8, left), window.innerWidth - menuRect.width - 8);
    let top = rect.bottom + 6;
    if (top + menuRect.height > window.innerHeight - 8) top = Math.max(8, rect.top - menuRect.height - 6);
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
  }

  const focusables = () => [...list.querySelectorAll('.menu-item')];
  const onKey = (event) => {
    const all = focusables();
    const position = all.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      all[(position + 1) % all.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      all[(position - 1 + all.length) % all.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      all[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      all[all.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      closeMenu({ restoreFocus: false });
    }
  };
  const onResize = () => closeMenu({ restoreFocus: false });
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', onResize);
  window.addEventListener('hashchange', onResize);

  openMenuState = {
    element: wrapper,
    returnFocus,
    cleanup: () => {
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('hashchange', onResize);
    },
  };
  focusables()[0]?.focus();
}

export function setBusy(element, busy) {
  element.toggleAttribute('aria-busy', busy);
}

export { clear };
