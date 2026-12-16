import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLanServer, getLanAddresses } from './roomServer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const candidateDist = path.resolve(__dirname, '../../dist');
const hasStaticDist = fs.existsSync(path.join(candidateDist, 'index.html'));

const port = Number(process.env.PORT ?? (hasStaticDist ? 3000 : 3001));
const clientPort = Number(process.env.CLIENT_PORT ?? port);

const instance = await createLanServer({
  port,
  clientPort,
  staticDir: hasStaticDist ? candidateDist : undefined,
});

const lanIps = getLanAddresses();
console.log(`[E-Card Server] Listening on port ${instance.port}`);
for (const ip of lanIps) {
  console.log(`[E-Card LAN URL] http://${ip}:${clientPort}`);
}
