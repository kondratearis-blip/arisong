// Настройки: лимит длины треков и подключение Jamendo (#/settings)
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { toast } from '../ui.js';
import { ctx } from '../context.js';
import { setShortOnly } from '../filters.js';
import { clearClientId, getClientId, hasJamendo, jamendo, setClientId } from '../jamendo.js';

const DEVPORTAL_URL = 'https://devportal.jamendo.com/';

function lengthSection() {
  const store = ctx.store;
  const checkbox = h('input', {
    type: 'checkbox',
    id: 'short-only',
    class: 'switch-input',
    checked: store.settings().shortOnly,
    onchange: (event) => {
      const value = event.currentTarget.checked;
      store.updateSettings({ shortOnly: value });
      setShortOnly(value);
      toast(value ? 'Теперь только треки до 5 минут' : 'Показываю треки любой длины');
    },
  });
  return h(
    'section',
    { 'aria-labelledby': 'length-title' },
    h('h2', { id: 'length-title' }, 'Длина треков'),
    h('label', { class: 'switch', for: 'short-only' }, checkbox, h('span', { class: 'switch-track', 'aria-hidden': 'true' }), h('span', {}, 'Только треки до 5 минут')),
    h('p', { class: 'muted' }, 'Скрывает длинные миксы, лайвы и часовые сеты.'),
  );
}

function jamendoSection() {
  const status = h('p', { class: 'key-status', role: 'status' });
  const input = h('input', {
    class: 'field-input',
    id: 'jamendo-id',
    name: 'jamendo-id',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'например, 1a2b3c4d',
    'aria-describedby': 'jamendo-help jamendo-error',
  });
  const error = h('p', { class: 'field-error', id: 'jamendo-error', 'aria-live': 'polite' });
  const save = h('button', { class: 'button button-primary', type: 'submit' }, 'Проверить и сохранить');
  const remove = h('button', { class: 'button button-ghost', type: 'button', onclick: onRemove }, 'Отключить');

  function drawStatus() {
    const has = hasJamendo();
    status.replaceChildren(h('span', { html: icon(has ? 'check' : 'info', { size: 20 }) }), has ? 'Jamendo подключён: его песни есть на главной и в поиске.' : 'Jamendo не подключён. Audius и Internet Archive работают и без него.');
    status.classList.toggle('is-ok', has);
    remove.hidden = !has;
    input.placeholder = has ? 'Подключено. Вставьте новый, чтобы заменить' : 'например, 1a2b3c4d';
  }

  async function onSubmit(event) {
    event.preventDefault();
    const id = input.value.trim();
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    if (!/^[A-Za-z0-9]{6,40}$/.test(id)) {
      error.textContent = 'Это не похоже на client_id. Скопируйте его со страницы приложения на devportal.jamendo.com.';
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    save.disabled = true;
    save.textContent = 'Проверяю…';
    try {
      await jamendo.verify(id);
      setClientId(id);
      input.value = '';
      toast('Jamendo подключён. Песни появятся на главной и в поиске');
      drawStatus();
    } catch (problem) {
      error.textContent = problem.message;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    } finally {
      save.disabled = false;
      save.textContent = 'Проверить и сохранить';
    }
  }

  function onRemove() {
    clearClientId();
    toast('Jamendo отключён в этом браузере');
    drawStatus();
  }

  const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  drawStatus();
  if (getClientId()) input.placeholder = 'Подключено. Вставьте новый, чтобы заменить';

  return [
    h(
      'section',
      { 'aria-labelledby': 'jamendo-title' },
      h('h2', { id: 'jamendo-title' }, 'Jamendo: ещё 600 тысяч песен'),
      h('p', {}, 'В Jamendo собрана музыка под свободными лицензиями: песни целиком, бесплатно, многие можно скачать. Для подключения нужен бесплатный client_id. Он хранится только в этом браузере.'),
      status,
      h(
        'form',
        { class: 'key-form', onsubmit: onSubmit },
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'jamendo-id' }, 'Client ID приложения Jamendo'), input, error),
        h('div', { class: 'key-actions' }, save, remove),
      ),
    ),
    h(
      'section',
      { 'aria-labelledby': 'jamendo-steps', id: 'jamendo-help' },
      h('h2', { id: 'jamendo-steps' }, 'Как получить client_id (3 минуты, бесплатно)'),
      h(
        'ol',
        { class: 'steps' },
        h('li', {}, 'Откройте ', link(DEVPORTAL_URL, 'devportal.jamendo.com'), ' и зарегистрируйтесь (Sign up) или войдите.'),
        h('li', {}, 'Нажмите «Create a new app» (Создать приложение). Название: Arisong, сайт: любой, описание: «Музыкальный плеер».'),
        h('li', {}, 'На странице приложения скопируйте «Client ID» и вставьте его в поле выше.'),
      ),
      h('p', { class: 'muted' }, 'Client ID не пароль, а открытый идентификатор приложения. Условия Jamendo разрешают некоммерческое использование.'),
    ),
  ];
}

export async function render(view) {
  view.append(
    h('header', { class: 'simple-header' }, h('h1', {}, 'Настройки')),
    h('div', { class: 'page-body prose' }, lengthSection(), ...jamendoSection()),
  );
  return { title: 'Настройки' };
}
