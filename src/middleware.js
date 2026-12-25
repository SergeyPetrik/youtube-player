const crypto = require('node:crypto');

const SESSION_TTL = 7 * 24 * 3600;

class HttpError extends Error {
	constructor(status, code, message) {
		super(message);
		Object.assign(this, { status, code });
	}
}

function securityHeaders(req, res, next) {
	res.set({
		'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https://i.ytimg.com; "
		+ "frame-src https://www.youtube.com; object-src 'none'; frame-ancestors 'none'",
'Referrer-Policy': 'strict-origin-when-cross-origin', // без Referer плеєр YouTube не працює
'X-Content-Type-Options': 'nosniff',
});
	next();
}

function sessions(store) {
	const cookie = () => ({
		httpOnly: true, sameSite: 'lax', path: '/', secure: process.env.NODE_ENV === 'production',
	});
	return (req, res, next) => {
		const sid = /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
		req.session = sid ? store.get(sid) : null;

		req.logIn = (userId) => {
			if (sid) store.destroy(sid);
const newSid = crypto.randomUUID(); // новий ідентифікатор під час кожного входу
store.create(newSid, { userId }, SESSION_TTL);
res.cookie('sid', newSid, { ...cookie(), maxAge: SESSION_TTL * 1000 });
};
req.logOut = () => {
	if (sid) store.destroy(sid);
	res.clearCookie('sid', cookie());
};
next();
};
}

function requireAuth(req, res, next) {
	if (!req.session) throw new HttpError(401, 'UNAUTHORIZED', 'Увійдіть, щоб виконати цю дію.');
	next();
}

function rateLimit({ max, windowMs = 60_000 }) {
	const hits = new Map();
	return (req, res, next) => {
		const time = Date.now();
		let entry = hits.get(req.ip);
		if (!entry || time >= entry.reset) {
			entry = { count: 0, reset: time + windowMs };
			hits.set(req.ip, entry);
		}
		if (++entry.count > max) throw new HttpError(429, 'RATE_LIMITED', 'Забагато запитів. Спробуйте за хвилину.');
		next();
	};
}

function errorHandler(error, req, res, next) {
	if (error instanceof HttpError) {
		console.error(error.status, req.method, req.originalUrl, error.code, error.message);
		return res.status(error.status).json({ error: { code: error.code, message: error.message } });
	}
	if (error.status >= 400 && error.status < 500) { // наприклад, некоректний JSON
		return res.status(error.status).json({ error: { code: 'VALIDATION_ERROR', message: 'Некоректний запит.' } });
	}
	console.error(error);
	res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Внутрішня помилка сервера.' } });
}

module.exports = { HttpError, securityHeaders, sessions, requireAuth, rateLimit, errorHandler };
