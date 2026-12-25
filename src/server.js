const path = require('node:path');
const express = require('express');
const { openDatabase, cleanup, sessionStore } = require('./models/db');
const { securityHeaders, sessions, errorHandler } = require('./middleware');
const userModel = require('./models/user.model');
const videoModel = require('./models/video.model');
const youtubeService = require('./services/youtube.service');
const authController = require('./controllers/auth.controller');
const videoController = require('./controllers/video.controller');
const routes = require('./routes');

function createApp({ db, youtube }) {
	const app = express();
	app.disable('x-powered-by');
	app.use(securityHeaders);
	app.use(express.static(path.join(__dirname, '../public')));
	app.use('/api', express.json({ limit: '10kb' }), sessions(sessionStore(db)),
		routes(authController(userModel(db)), videoController(videoModel(db), youtube)));
	app.use(errorHandler);
	return app;
}

if (require.main === module) {
	const apiKey = process.env.YOUTUBE_API_KEY;
	if (!apiKey) {
		console.error('Не задано YOUTUBE_API_KEY у файлі .env');
		process.exit(1);
	}
	const db = openDatabase();
	cleanup(db);
	setInterval(() => cleanup(db), 24 * 3600 * 1000).unref();
	const port = process.env.PORT || 3000;
	createApp({ db, youtube: youtubeService(apiKey) })
	.listen(port, () => console.log(`http://localhost:${port}`));
}

module.exports = { createApp };
