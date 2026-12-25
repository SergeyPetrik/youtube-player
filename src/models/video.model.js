const { now, MONTH } = require('./db');

const COLUMNS = `v.youtube_id AS videoId, v.title, v.channel_title AS channelTitle,
v.thumbnail_url AS thumbnailUrl, v.published_at AS publishedAt, v.is_available AS isAvailable`;

module.exports = (db) => {
// ON CONFLICT DO UPDATE оновлює запис і не порушує зв'язки з favorites
	const upsert = (v) => db.prepare(`
		INSERT INTO videos (youtube_id, title, channel_title, thumbnail_url, published_at, fetched_at, is_available)
		VALUES (?, ?, ?, ?, ?, ?, 1)
		ON CONFLICT(youtube_id) DO UPDATE SET title = excluded.title, channel_title = excluded.channel_title,
		thumbnail_url = excluded.thumbnail_url, published_at = excluded.published_at,
		fetched_at = excluded.fetched_at, is_available = 1
		`).run(v.videoId, v.title, v.channelTitle, v.thumbnailUrl, v.publishedAt, now());

	return {
		upsert,
		exists: (id) => Boolean(db.prepare('SELECT 1 FROM videos WHERE youtube_id = ?').get(id)),

		findSearch(query) {
			const search = db.prepare('SELECT id FROM searches WHERE query_norm = ? AND fetched_at > ?')
			.get(query, now() - MONTH);
			if (!search) return null;
			return db.prepare(`SELECT ${COLUMNS} FROM search_results r
				JOIN videos v ON v.youtube_id = r.video_id WHERE r.search_id = ? ORDER BY r.position`).all(search.id);
		},

		saveSearch(query, videos) {
			db.exec('BEGIN');
			try {
				db.prepare('DELETE FROM searches WHERE query_norm = ?').run(query);
				const { lastInsertRowid } = db.prepare('INSERT INTO searches (query_norm, fetched_at) VALUES (?, ?)')
				.run(query, now());
				const link = db.prepare('INSERT INTO search_results (search_id, position, video_id) VALUES (?, ?, ?)');
				videos.forEach((video, position) => {
					upsert(video);
					link.run(lastInsertRowid, position, video.videoId);
				});
				db.exec('COMMIT');
			} catch (error) {
				db.exec('ROLLBACK');
				throw error;
			}
		},

		favorites: (userId) => db.prepare(`SELECT ${COLUMNS} FROM favorites f
			JOIN videos v ON v.youtube_id = f.video_id WHERE f.user_id = ?
			ORDER BY f.created_at DESC, f.rowid DESC`).all(userId),

		favoriteIds: (userId) => new Set(
			db.prepare('SELECT video_id FROM favorites WHERE user_id = ?').all(userId).map((r) => r.video_id)),

		addFavorite: (userId, videoId) => db.prepare(
			'INSERT OR IGNORE INTO favorites (user_id, video_id) VALUES (?, ?)').run(userId, videoId),

		removeFavorite: (userId, videoId) => db.prepare(
			'DELETE FROM favorites WHERE user_id = ? AND video_id = ?').run(userId, videoId),

		staleFavoriteIds: (userId) => db.prepare(`SELECT v.youtube_id AS id FROM favorites f
			JOIN videos v ON v.youtube_id = f.video_id
			WHERE f.user_id = ? AND v.fetched_at <= ?`).all(userId, now() - MONTH).map((r) => r.id),

		markUnavailable: (id) => db.prepare(`UPDATE videos SET is_available = 0, title = '', channel_title = '',
			thumbnail_url = '', fetched_at = ? WHERE youtube_id = ?`).run(now(), id),
	};
};
