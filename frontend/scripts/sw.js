const prefixo = 'valen-estaticos-';
const cacheAtual = prefixo + '__VERSAO__';
const arquivos = new Set(/* ARQUIVOS */);

self.addEventListener('install', event => {
  // Não sinalizar uma versão pronta se houver falha em algum módulo.
  event.waitUntil((async () => {
    const cache = await caches.open(cacheAtual);
    await cache.addAll([...arquivos].map(url => new Request(url, { cache: 'reload' })));
    for (const url of arquivos) {
      const resposta = await cache.match(url);
      const tipo = resposta?.headers.get('content-type') || '';
      if (!(url.endsWith('.js') ? tipo.includes('javascript') : tipo.includes('text/css'))) {
        await caches.delete(cacheAtual);
        throw new Error('Build incompleto');
      }
    }
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'ATUALIZAR_VALEN') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const chaves = await caches.keys();
    await Promise.all(chaves.filter(k => k.startsWith(prefixo) && k !== cacheAtual)
      .map(k => caches.delete(k)));
  })());
});

self.addEventListener('fetch', event => {
  const pedido = event.request;
  const url = new URL(pedido.url);
  if (pedido.method !== 'GET' || url.origin !== self.location.origin || url.search) return;
  // HTML sempre atual pela rede. Não interceptar dados, credenciais ou rotas da API.
  if (arquivos.has(url.pathname)) {
    event.respondWith(caches.open(cacheAtual).then(async cache =>
      (await cache.match(pedido)) || fetch(pedido)));
  }
});
