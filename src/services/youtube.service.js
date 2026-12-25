const { HttpError } = require('../middleware');

const API = 'https://www.googleapis.com/youtube/v3';

// search.list повертає назви з HTML-сутностями (&amp;, &#39;)
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text = '') => text.replace(/&(#\d+|amp|lt|gt|quot|apos);/g,
	(_, e) => (e[0] === '#' ? String.fromCodePoint(Number(e.slice(1))) : ENTITIES[e]));

const toVideo = (videoId, snippet) => ({
	videoId,
	title: decode(snippet.title),
	channelTitle: decode(snippet.channelTitle),
	thumbnailUrl: snippet.thumbnails?.medium?.url ?? '',
	publishedAt: snippet.publishedAt,
});

module.exports = (apiKey, fetchFn = fetch) => {
	async function call(method, params) {
		let response;
		let body;
		try {
			response = await fetchFn(`${API}/${method}?${new URLSearchParams(params)}`, {
headers: { 'X-Goog-Api-Key': apiKey }, // ключ не потрапляє в адресу запиту
signal: AbortSignal.timeout(8000),
});
			body = await response.json();
		} catch {
			throw new HttpError(502, 'YOUTUBE_UNAVAILABLE', 'YouTube не відповідає. Спробуйте пізніше.');
		}
		if (!response.ok) {
			const reason = body.error?.errors?.[0]?.reason;
			if (response.status === 429 || ['quotaExceeded', 'dailyLimitExceeded', 'rateLimitExceeded'].includes(reason)) {
				throw new HttpError(503, 'QUOTA_EXCEEDED', 'Ліміт запитів до YouTube вичерпано. Спробуйте пізніше.');
			}
			console.error('YouTube API:', response.status, reason);
			throw new HttpError(502, 'YOUTUBE_UNAVAILABLE', 'YouTube повернув помилку. Спробуйте пізніше.');
		}
		return body.items ?? [];
	}

	return {
		async search(q) {
			const items = await call('search', {
				part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '24', q,
			});
			return items.map((item) => toVideo(item.id.videoId, item.snippet));
		},
		async getByIds(ids) {
			const videos = [];
			for (let i = 0; i < ids.length; i += 50) {
				const items = await call('videos', { part: 'snippet', id: ids.slice(i, i + 50).join(',') });
				videos.push(...items.map((item) => toVideo(item.id, item.snippet)));
			}
			return videos;
		},
	};
};
