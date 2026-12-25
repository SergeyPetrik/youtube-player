module.exports = (db) => ({
	findByName: (username) => db.prepare('SELECT * FROM users WHERE username = ?').get(username),
	findById: (id) => db.prepare('SELECT id, username FROM users WHERE id = ?').get(id),
	create(username, passwordHash) {
		const result = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(username, passwordHash);
		return { id: Number(result.lastInsertRowid), username };
	},
});
