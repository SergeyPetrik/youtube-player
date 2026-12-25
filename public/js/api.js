const $ = (selector) => document.querySelector(selector);
const dateFormat = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });

export let user = null;

export async function request(url, options = {}) {
	let response;
	try {
		response = await fetch(url, {
			...options,
			headers: options.body ? { 'Content-Type': 'application/json' } : {},
		});
	} catch {
		throw new Error('Немає зв’язку із сервером. Перевірте з’єднання та спробуйте ще раз.');
	}
	if (response.status === 204) return null;
	const data = await response.json().catch(() => null);
	if (!response.ok || !data) {
		const error = new Error(data?.error?.message ?? 'Помилка сервера. Спробуйте пізніше.');
		error.status = response.status;
		throw error;
	}
	return data;
}

let errorTimer;
export function showError(message = '') {
	clearTimeout(errorTimer);
	$('#error').textContent = message;
	$('#error').hidden = !message;
	if (message) errorTimer = setTimeout(showError, 5000);
}

export function openLogin() {
	$('#auth-error').hidden = true;
	$('#auth-dialog').showModal();
}

function play(video) {
	const frame = document.createElement('iframe');
	frame.src = `https://www.youtube.com/embed/${encodeURIComponent(video.videoId)}?autoplay=1`;
	frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
	frame.allowFullscreen = true;
	$('#player').replaceChildren(frame);
	$('#player-dialog').showModal();
}

function element(tag, props = {}, ...children) {
	const node = Object.assign(document.createElement(tag), props);
	node.append(...children);
	return node;
}

function heartIcon() {
	const ns = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS(ns, 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	const path = document.createElementNS(ns, 'path');
	path.setAttribute('d', 'M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.500 2.800c0 6.200-8.500 11.3-8.500 11.3Z');
	svg.append(path);
	return svg;
}

export function videoCard(video, onToggle) {
	const title = video.isAvailable ? video.title : 'Відео недоступне';

	const thumb = element('button', { type: 'button', className: 'thumb', disabled: !video.isAvailable });
	if (video.thumbnailUrl) thumb.append(element('img', { src: video.thumbnailUrl, loading: 'lazy' }));
	thumb.addEventListener('click', () => play(video));

	const like = element('button', { type: 'button', className: 'like' }, heartIcon());
	const paint = () => {
		like.classList.toggle('active', video.isFavorite);
		like.title = video.isFavorite ? 'Прибрати з вподобаних' : 'Додати до вподобаних';
	};
	paint();

	const card = element('article', { className: 'card' }, thumb, element('h2', { textContent: title }));
	like.addEventListener('click', async () => {
		if (!user) return openLogin();
		like.disabled = true;
		showError();
		try {
			await request(`/api/favorites/${video.videoId}`, { method: video.isFavorite ? 'DELETE' : 'PUT' });
			video.isFavorite = !video.isFavorite;
			paint();
		like.classList.toggle('pop', video.isFavorite); // анімація лише після кліку
		onToggle?.(video, card);
		} catch (error) {
			if (error.status === 401) { showError(error.message); openLogin(); }
			else showError(error.message);
		} finally {
			like.disabled = false;
		}
	});

	const date = video.isAvailable ? dateFormat.format(new Date(video.publishedAt)) : '';
	const info = element('div', {},
		element('div', { textContent: video.channelTitle }), element('div', { textContent: date }));
	card.append(element('div', { className: 'card-footer' }, info, like));
	return card;
}

// Спільна ініціалізація: стан входу, форма входу та закриття вікон
export async function init(onAuthChange) {
	const button = $('#auth-button');
	const setUser = (value) => {
		user = value;
		button.textContent = user ? `Вийти (${user.username})` : 'Вхід / Реєстрація';
	};

	document.querySelectorAll('[data-close]').forEach((close) =>
		close.addEventListener('click', () => close.closest('dialog').close()));
	$('#player-dialog').addEventListener('close', () => $('#player').replaceChildren());

	button.addEventListener('click', async () => {
		if (!user) return openLogin();
		try {
			await request('/api/auth/logout', { method: 'POST' });
			setUser(null);
			onAuthChange?.();
		} catch (error) {
			showError(error.message);
		}
	});

	$('#auth-form').addEventListener('submit', async (event) => {
		event.preventDefault();
		const form = event.target;
		const action = event.submitter?.value ?? 'login';
		try {
			const body = JSON.stringify({ username: form.username.value.trim(), password: form.password.value });
			setUser((await request(`/api/auth/${action}`, { method: 'POST', body })).user);
			form.reset();
			$('#auth-dialog').close();
			showError();
			onAuthChange?.();
		} catch (error) {
			$('#auth-error').textContent = error.message;
			$('#auth-error').hidden = false;
		}
	});

	try {
		setUser((await request('/api/auth/me')).user);
	} catch (error) {
		showError(error.message);
	}
}

// Показує помилку сервера в <p id="error"> після будь-якого fetch
const originalFetch = window.fetch;
window.fetch = async (...args) => {
  const response = await originalFetch(...args);
  if (!response.ok) {
    const data = await response.clone().json().catch(() => null);
    if (data?.error?.message) showError(data.error.message);
  }
  return response;
};