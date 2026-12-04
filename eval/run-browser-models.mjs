import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

// Usage: node eval/run-browser-models.mjs <path to Chromium browser> [profileDir] [port]
// The fresh temporary profile keeps this measurement independent of user sessions.
const executable = process.argv[2];
if (!executable) throw Error('Supply a Chromium browser executable');
const existingProfile = process.argv[3] || '';
const port = Number(process.argv[4] || 0);
const resultPath = new URL('browser-model-results.json', import.meta.url);
const callback = '/' + randomUUID();
const monitor = `<script>
let last = 0;
new MutationObserver(() => {
  const state = JSON.parse(document.querySelector('#report').textContent);
  if (state.status === 'finished' || Date.now() - last > 15000) {
    last = Date.now();
    fetch('${callback}', { method: 'POST', body: JSON.stringify(state) });
  }
}).observe(document.querySelector('#report'), {childList:true});
</script>`;

let browser;
let finished = false;
const server = createServer(async (request, response) => {
  if (request.method === 'POST' && request.url === callback) {
    let body = '';
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 100000) return response.writeHead(413).end();
    }
    const state = JSON.parse(body);
    console.log(state.status);
    response.end();
    writeFileSync(resultPath, JSON.stringify(state, null, 2) + '\n');
    if (state.status === 'finished') {
      finished = true;
      browser.kill();
      server.close();
    }
  } else if (request.url === '/?run') {
    const html = readFileSync(new URL('browser-models.html', import.meta.url), 'utf8');
    response.setHeader('Content-Type', 'text/html');
    response.end(html.replace('<script type="module"', monitor + '<script type="module"'));
  } else if (request.url === '/browser-models.mjs') {
    response.setHeader('Content-Type', 'text/javascript');
    response.end(readFileSync(new URL('browser-models.mjs', import.meta.url)));
  } else {
    response.writeHead(404).end();
  }
});
server.listen(port, '127.0.0.1', () => {
  const profile = existingProfile || mkdtempSync(join(tmpdir(), 'prismbot-models-'));
  console.log('Benchmark server', 'http://127.0.0.1:' + server.address().port);
  console.log('Benchmark profile', profile);
  browser = spawn(executable, ['--headless=new', '--no-first-run', '--user-data-dir=' + profile,
    'http://127.0.0.1:' + server.address().port + '/?run'], { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] });
  browser.on('exit', code => {
    if (!finished) {
      console.error('Browser exited before reporting results', code);
      process.exitCode = 1;
    }
    server.close();
  });
});
