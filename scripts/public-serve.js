// Serves client/ on :3000 (injecting the public load balancer URL) and exposes a
// filtered game-server proxy on :9099 that blocks admin endpoints such as /reboot.
const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');

const CLIENT_DIR = path.resolve(__dirname, '..', 'client');
const LB_URL = (process.env.PUBLIC_LB_URL || '').replace(/\/+$/, '');
const OVERDRIVE_PORT = Number(process.env.OVERDRIVE_PORT || 9090);
const FFA_PORT = Number(process.env.FFA_PORT || 9091);
const targetPort = (url) => (/^\/ffa/i.test(url) ? FFA_PORT : OVERDRIVE_PORT);

const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
    '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
    '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml'
};

http.createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split('?')[0]);
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    const file = path.normalize(path.join(CLIENT_DIR, urlPath));
    if (!file.startsWith(CLIENT_DIR) || file.includes('node_modules')) {
        res.writeHead(403).end('Forbidden');
        return;
    }
    fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404).end('Not found'); return; }
        const ext = path.extname(file).toLowerCase();
        if (path.basename(file) === 'index.html' && LB_URL) {
            const inject = `<script>window.__WARHEX_LOAD_BALANCER_URL__=${JSON.stringify(LB_URL)};</script>`;
            data = Buffer.from(data.toString('utf8').replace(/<head[^>]*>/i, (m) => m + inject));
        }
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
    });
}).listen(3000, () => console.log('[public] client on http://localhost:3000'));

const blocked = (url) => /^\/(reboot)(\/|\?|$)/i.test(url);

const proxy = http.createServer((req, res) => {
    if (blocked(req.url)) { res.writeHead(403).end('Forbidden'); return; }
    const up = http.request({ host: '127.0.0.1', port: targetPort(req.url), path: req.url, method: req.method, headers: req.headers }, (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
    });
    up.on('error', () => res.writeHead(502).end('Bad gateway'));
    req.pipe(up);
});

proxy.on('upgrade', (req, socket, head) => {
    if (blocked(req.url)) { socket.destroy(); return; }
    const up = net.connect(targetPort(req.url), '127.0.0.1', () => {
        let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
        for (let i = 0; i < req.rawHeaders.length; i += 2) raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
        up.write(raw + '\r\n');
        if (head && head.length) up.write(head);
        socket.pipe(up).pipe(socket);
    });
    up.on('error', () => socket.destroy());
    socket.on('error', () => up.destroy());
});

proxy.listen(9099, () => console.log(`[public] game proxy on :9099 -> overdrive :${OVERDRIVE_PORT} / ffa :${FFA_PORT} (admin routes blocked)`));
