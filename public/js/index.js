import { request, showError, videoCard, init } from './api.js';

const form = document.querySelector('#search-form');
const list = document.querySelector('#videos');
const status = document.querySelector('#status');
let lastQuery = '';

async function search(query) {
	const button = form.querySelector('button');
	button.disabled = true;
	status.textContent = 'Завантаження…';
	showError();
	try {
		const { items } = await request(`/api/search?q=${encodeURIComponent(query)}`);
		lastQuery = query;
		list.replaceChildren(...items.map((video) => videoCard(video)));
		status.textContent = items.length ? '' : 'Нічого не знайдено.';
	} catch (error) {
		list.replaceChildren();
		status.textContent = '';
		showError(error.message);
	} finally {
		button.disabled = false;
	}
}

form.addEventListener('submit', (event) => {
	event.preventDefault();
	const query = form.q.value.trim();
	//if (query) search(query);
	search(query);
});

// після входу чи виходу оновлюємо стан сердечок
init(() => lastQuery && search(lastQuery));
