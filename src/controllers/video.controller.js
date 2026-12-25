const { HttpError } = require('../middleware');

module.exports = (videos, youtube) => {
	const toJson = (video, isFavorite) => ({ ...video, isAvailable: video.isAvailable !== 0, isFavorite });

	const readVideoId = (req) => {
		const { videoId } = req.params;
		if (!/^[\w-]{11}$/.test(videoId)) throw new HttpError(400, 'VALIDATION_ERROR', 'Некоректний ідентифікатор відео.');
		return videoId;
	};

	return {
		async search(req, res) {
			const raw = typeof req.query.q === 'string' ? req.query.q : '';
			const query = raw.trim().replace(/\s+/g, ' ').toLowerCase();
			if (!query || query.length > 100) {
				throw new HttpError(400, 'VALIDATION_ERROR', 'Введіть запит від 1 до 100 символів.');
			}
			let items = videos.findSearch(query);
			let source = 'cache';
			if (!items) {
				items = await youtube.search(query);
				videos.saveSearch(query, items);
				source = 'youtube';
			}
			const favorites = req.session ? videos.favoriteIds(req.session.userId) : new Set();
			res.json({ query, source, items: items.map((v) => toJson(v, favorites.has(v.videoId))) });
		},

		async list(req, res) {
			const { userId } = req.session;
			const stale = videos.staleFavoriteIds(userId);
			if (stale.length) {
				try {
					const fresh = await youtube.getByIds(stale);
					fresh.forEach((video) => videos.upsert(video));
					const found = new Set(fresh.map((v) => v.videoId));
					stale.filter((id) => !found.has(id)).forEach((id) => videos.markUnavailable(id));
				} catch (error) {
				console.error('Не вдалося оновити вподобані:', error.message); // список лишається доступним
				}
			}
			res.json({ items: videos.favorites(userId).map((v) => toJson(v, true)) });
		},

		async add(req, res) {
			const videoId = readVideoId(req);
			if (!videos.exists(videoId)) {
				const [video] = await youtube.getByIds([videoId]);
				if (!video) throw new HttpError(404, 'NOT_FOUND', 'Відео не знайдено.');
				videos.upsert(video);
			}
			videos.addFavorite(req.session.userId, videoId);
			res.status(204).end();
		},

		remove(req, res) {
			videos.removeFavorite(req.session.userId, readVideoId(req));
			res.status(204).end();
		},
	};
};
