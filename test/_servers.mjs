// What the tests with real connections need, all on this machine: an MQTT broker (9001), a PeerServer (9002) and the game itself (9003).
// node test/_servers.mjs   starts them by hand and keeps them running
import fs from 'fs';
import http from 'http';
import { pathToFileURL } from 'url';
import { Aedes } from 'aedes';
import { PeerServer } from 'peer';
import { WebSocketServer, createWebSocketStream } from 'ws';
import { ROOT } from './_page.mjs';
export async function servers() {
  const broker = await Aedes.createBroker(),
    mqtt = http.createServer(),
    page = http.createServer((q, a) => {
      a.setHeader('content-type', 'text/html; charset=utf-8');
      if (/^\/(\?|$)/.test(q.url)) fs.createReadStream(ROOT + '/dist/dev.html').pipe(a);
      else ((a.statusCode = q.url === '/favicon.ico' ? 204 : 404), a.end()); // every browser asks for that picture by itself
    });
  new WebSocketServer({ server: mqtt, handleProtocols: () => 'mqtt' }).on('connection', s => {
    const stream = createWebSocketStream(s);
    stream.on('error', () => {});
    broker.handle(stream);
  });
  let peers;
  await Promise.all([
    new Promise((go, no) => mqtt.on('error', no).listen(9001, '127.0.0.1', go)),
    new Promise((go, no) => page.on('error', no).listen(9003, '127.0.0.1', go)),
    new Promise(go => PeerServer({ port: 9002, host: '127.0.0.1', path: '/' }, s => go((peers = s))))
  ]);
  return () => {
    for (const s of [mqtt, page, peers]) (s.closeAllConnections?.(), s.close());
    broker.close();
  };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await servers();
