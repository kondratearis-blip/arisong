// S12 О сервисе: откуда музыка, где данные, горячие клавиши
import { h } from '../dom.js';
import { ctx } from '../context.js';

const SHORTCUTS = [
  ['Пробел', 'Пауза и продолжить'],
  ['Shift + →', 'Следующий трек'],
  ['Shift + ←', 'Предыдущий трек'],
  ['M', 'Выключить или включить звук'],
  ['/', 'Перейти к поиску'],
];

export async function render(view) {
  view.append(
    h('header', { class: 'simple-header' }, h('h1', {}, 'О сервисе')),
    h(
      'div',
      { class: 'page-body prose' },
      h('section', { 'aria-labelledby': 'about-what' },
        h('h2', { id: 'about-what' }, 'Что такое Arisong'),
        h('p', {}, 'Arisong работает прямо в браузере и ничего не стоит: без регистрации, подписки и рекламы. Открыли сайт и слушаете.'),
      ),
      h('section', { 'aria-labelledby': 'about-music' },
        h('h2', { id: 'about-music' }, 'Откуда музыка'),
        h('p', {}, 'Только свободная музыка: каждую песню можно слушать целиком, бесплатно и законно, без рекламы.'),
        h('ul', { class: 'sources' },
          h('li', {}, h('a', { href: 'https://audius.co', target: '_blank', rel: 'noopener' }, 'Audius'), ': независимые артисты сами выкладывают туда треки и разрешают слушать их бесплатно.'),
          h('li', {}, h('a', { href: 'https://archive.org/details/netlabels', target: '_blank', rel: 'noopener' }, 'Internet Archive'), ': десятки тысяч альбомов нетлейблов и Free Music Archive под лицензиями Creative Commons и сотни тысяч записей живых концертов, которые группы разрешили распространять.'),
          h('li', {}, h('a', { href: 'https://www.jamendo.com', target: '_blank', rel: 'noopener' }, 'Jamendo'), ': около 600 тысяч песен под Creative Commons. Подключается бесплатно в ', h('a', { href: '#/settings' }, 'настройках'), '.'),
        ),
        h('p', {}, 'Скачать можно те песни, которые разрешили скачивать автор или лицензия: в меню такой песни есть «Скачать», у альбома Internet Archive и Jamendo есть «Скачать альбом». Условия лицензии указаны рядом.'),
        h('p', {}, 'Песен звёзд с больших лейблов здесь почти нет: их нельзя раздавать бесплатно. По умолчанию скрыто всё длиннее 5 минут, это меняется в ', h('a', { href: '#/settings' }, 'настройках'), '.'),
      ),
      h('section', { 'aria-labelledby': 'about-data' },
        h('h2', { id: 'about-data' }, 'Где хранятся ваши данные'),
        h('p', {}, 'Лайки, плейлисты, история, громкость и client_id Jamendo лежат только в этом браузере на этом устройстве. Аккаунта нет, на наш сервер ничего не отправляется. Если очистить данные браузера, медиатека тоже сотрётся.'),
        ctx.store.persistent ? null : h('p', { class: 'hint' }, 'Сейчас браузер запретил сохранять данные (например, в приватном режиме), поэтому медиатека сбросится после закрытия вкладки.'),
      ),
      h('section', { 'aria-labelledby': 'about-keys' },
        h('h2', { id: 'about-keys' }, 'Горячие клавиши'),
        h('dl', { class: 'shortcuts' }, SHORTCUTS.map(([key, action]) => h('div', { class: 'shortcut' }, h('dt', {}, h('kbd', {}, key)), h('dd', {}, action)))),
      ),
      h('section', { 'aria-labelledby': 'about-credits' },
        h('h2', { id: 'about-credits' }, 'Благодарности'),
        h('p', {}, 'Шрифты Unbounded и Onest (лицензия SIL Open Font License), иконки Phosphor (лицензия MIT).'),
      ),
    ),
  );
  return { title: 'О сервисе' };
}
