import { Logger } from '@nestjs/common';
import { createApp } from './app';
const { app, cfg } = await createApp();
await app.listen(cfg.port, cfg.host);
new Logger('Boot').log(`Tank Legends listening on http://${cfg.host}:${cfg.port}`);
