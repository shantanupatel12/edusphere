import { createApp } from './app.js';
import { pool } from './lib/core.js';

const server = createApp().listen(Number(process.env.PORT ?? 4000), () => console.log(`EduSphere on port ${process.env.PORT ?? 4000}`));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => server.close(() => pool.end().then(() => process.exit(0))));
