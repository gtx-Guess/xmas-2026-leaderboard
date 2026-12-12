import fs from 'node:fs';
import { startServer } from './app.js';

// Local settings (PARTY_NAME, ADMIN_PIN…) can live in an untracked .env file. Real env vars win.
if (fs.existsSync('.env')) process.loadEnvFile('.env');

startServer();
