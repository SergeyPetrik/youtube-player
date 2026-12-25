import { request, showError, videoCard, openLogin, init, user } from './api.js';

const list = document.querySelector('#videos');
const status = document.querySelector('#status');
const empty = 'Список вподобаних порожній.';

async function load() {
	list.replaceChildren();
	showError();
	if (!user) {
		status.textContent = 'Увійдіть, щоб побачити вподобані відео.';
		return;
	}
	status.textContent = 'Завантаження…';
	try {
		const { items } = await request('/api/favorites');
		list.replaceChildren(...items.map((video) => videoCard(video, (_, card) => {
			card.remove();
			if (!list.children.length) status.textContent = empty;
		})));
		status.textContent = items.length ? '' : empty;
	} catch (error) {
		status.textContent = '';
		showError(error.message);
	}
}

await init(load);
await load();
if (!user) openLogin();
