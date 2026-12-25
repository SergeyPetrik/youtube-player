const express = require('express');
const { requireAuth, rateLimit, HttpError } = require('./middleware');

module.exports = (auth, video) => {
	const router = express.Router();
	const authLimit = rateLimit({ max: 10 });

	router.post('/auth/register', authLimit, auth.register);
	router.post('/auth/login', authLimit, auth.login);
	router.post('/auth/logout', requireAuth, auth.logout);
	router.get('/auth/me', auth.me);

	router.get('/search', rateLimit({ max: 30 }), video.search);

	router.get('/favorites', requireAuth, video.list);
	router.put('/favorites/:videoId', requireAuth, video.add);
	router.delete('/favorites/:videoId', requireAuth, video.remove);

	router.use(() => { throw new HttpError(404, 'NOT_FOUND', 'Маршрут не знайдено.'); });
	return router;
};
