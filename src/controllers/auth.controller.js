const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { HttpError } = require('../middleware');

const scrypt = promisify(crypto.scrypt);

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
	return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}

async function verifyPassword(password, stored) {
	const actual = await hashPassword(password, stored.split(':')[0]);
	return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(stored));
}

function readCredentials(body = {}) {
	const { username, password } = body;
	if (typeof username !== 'string' || !/^[\p{L}\p{N}_.-]{3,30}$/u.test(username)) {
		throw new HttpError(400, 'VALIDATION_ERROR', 'Логін: 3–30 символів (літери, цифри, _ . -).');
	}
	if (typeof password !== 'string' || password.length < 3 || password.length > 32) {
		throw new HttpError(400, 'VALIDATION_ERROR', 'Пароль: від 3 до 32 символів.');
	}
	return { username, password };
}

module.exports = (users) => ({
	async register(req, res) {
		const { username, password } = readCredentials(req.body);
		const hash = await hashPassword(password);
		if (users.findByName(username)) throw new HttpError(409, 'USERNAME_TAKEN', 'Цей логін уже зайнятий.');
		const user = users.create(username, hash);
		req.logIn(user.id);
		res.status(201).json({ user });
	},

	async login(req, res) {
		const { username, password } = readCredentials(req.body);
		const user = users.findByName(username);
		if (!user || !(await verifyPassword(password, user.password_hash))) {
			throw new HttpError(401, 'UNAUTHORIZED', 'Неправильний логін або пароль.');
		}
		req.logIn(user.id);
		res.json({ user: { id: user.id, username: user.username } });
	},

	logout(req, res) {
		req.logOut();
		res.status(204).end();
	},

	me(req, res) {
		res.json({ user: (req.session && users.findById(req.session.userId)) || null });
	},
});
