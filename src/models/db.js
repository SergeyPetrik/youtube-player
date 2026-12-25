const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY,
	username TEXT NOT NULL UNIQUE COLLATE NOCASE,
	password_hash TEXT NOT NULL,
	created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS sessions (
	sid TEXT PRIMARY KEY,
	data TEXT NOT NULL,
	expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS videos (
	youtube_id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	channel_title TEXT NOT NULL,
	thumbnail_url TEXT NOT NULL,
	published_at TEXT NOT NULL,
	fetched_at INTEGER NOT NULL,
	is_available INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS searches (
	id INTEGER PRIMARY KEY,
	query_norm TEXT NOT NULL UNIQUE,
	fetched_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS search_results (
	search_id INTEGER NOT NULL REFERENCES searches(id) ON DELETE CASCADE,
	position INTEGER NOT NULL,
	video_id TEXT NOT NULL REFERENCES videos(youtube_id),
	PRIMARY KEY (search_id, position)
);
CREATE TABLE IF NOT EXISTS favorites (
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	video_id TEXT NOT NULL REFERENCES videos(youtube_id),
	created_at INTEGER NOT NULL DEFAULT (unixepoch()),
	PRIMARY KEY (user_id, video_id)
);`;

const MONTH = 30 * 24 * 3600;
const now = () => Math.floor(Date.now() / 1000);

function openDatabase(file = path.join(__dirname, '../../data/app.db')) {
	if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
	const db = new DatabaseSync(file);
	db.exec(SCHEMA);
	return db;
}

// Видаляє прострочені сесії, пошуки та відео, на які ніхто не посилається
function cleanup(db) {
	db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
	db.prepare('DELETE FROM searches WHERE fetched_at <= ?').run(now() - MONTH);
	db.exec(`DELETE FROM videos WHERE youtube_id NOT IN (SELECT video_id FROM search_results)
		AND youtube_id NOT IN (SELECT video_id FROM favorites)`);
}

function sessionStore(db) {
	return {
		get(sid) {
			const row = db.prepare('SELECT data FROM sessions WHERE sid = ? AND expires_at > ?').get(sid, now());
			return row ? JSON.parse(row.data) : null;
		},
		create(sid, data, ttl) {
			db.prepare('INSERT INTO sessions (sid, data, expires_at) VALUES (?, ?, ?)')
			.run(sid, JSON.stringify(data), now() + ttl);
		},
		destroy(sid) {
			db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
		},
	};
}

module.exports = { openDatabase, cleanup, sessionStore, now, MONTH };
