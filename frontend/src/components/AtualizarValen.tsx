import { useEffect, useState } from 'react';
import { X } from '@phosphor-icons/react';
import './pwa.css';

export function AtualizarValen() {
  const [versao, setVersao] = useState<ServiceWorker | null>(null);
  const [adiada, setAdiada] = useState<ServiceWorker | null>(null);
  const [estado, setEstado] = useState<'pronto' | 'ativando' | 'erro'>('pronto');

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const controle = new AbortController();
    const { signal } = controle;
    let timer: number | undefined;
    const inicial = navigator.serviceWorker.controller;

    // Nova chave para ignorar a cópia antiga armazenada na CDN antes do no-store.
    navigator.serviceWorker.register('/sw.js?valen=2', { updateViaCache: 'none' }).then(registro => {
      if (signal.aborted) return;
      function observar() {
        if (registro.waiting && navigator.serviceWorker.controller) setVersao(registro.waiting);
        const nova = registro.installing;
        if (!nova) return;
        nova.addEventListener('statechange', () => {
          if (nova.state === 'installed' && navigator.serviceWorker.controller) setVersao(nova);
        }, { signal });
      }
      registro.addEventListener('updatefound', observar, { signal });
      observar();
      // Uma segunda aba pode ativar a versão. Não recarregar esta aba sem autorização.
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (inicial && navigator.serviceWorker.controller) setVersao(navigator.serviceWorker.controller);
      }, { signal });
      const consultar = () => {
        if (!document.hidden && navigator.onLine && !registro.installing) {
          void registro.update().catch(() => {}); // tentar novamente ao recuperar a conexão
        }
      };
      timer = window.setInterval(consultar, 5 * 60_000);
      document.addEventListener('visibilitychange', consultar, { signal });
      window.addEventListener('online', consultar, { signal });
    }).catch(() => {}); // Sem suporte ou armazenamento disponível, manter o site funcional.
    return () => {
      controle.abort();
      window.clearInterval(timer);
    };
  }, []);

  if (!versao || versao === adiada) return null;

  async function atualizar(nova: ServiceWorker) {
    setEstado('ativando');
    try {
      // Evitar abandonar a tela atual sem uma resposta do servidor.
      const resposta = await fetch('/index.html', { cache: 'no-store' });
      if (!resposta.ok || !(await resposta.text()).includes('id="root"')) throw new Error();
      if (nova.state !== 'activated') {
        await new Promise<void>((resolve, reject) => {
          const limite = window.setTimeout(() => concluir(false), 15000);
          function verificar() {
            if (nova.state === 'activated') concluir(true);
            if (nova.state === 'redundant') concluir(false);
          }
          function concluir(ok: boolean) {
            window.clearTimeout(limite);
            nova.removeEventListener('statechange', verificar);
            if (ok) resolve();
            else reject(new Error());
          }
          nova.addEventListener('statechange', verificar);
          nova.postMessage('ATUALIZAR_VALEN');
          verificar();
        });
      }
      window.location.reload();
    } catch {
      setEstado('erro');
    }
  }

  return (
    <aside className="valen-atualizar" aria-label="Atualização do Valen">
      <span role="status">{estado === 'erro' ? 'Falha ao atualizar. Verifique a conexão.' : 'Nova versão disponível'}</span>
      <button type="button" disabled={estado === 'ativando'} onClick={() => atualizar(versao)}>
        {estado === 'ativando' ? 'Atualizando…' : 'Atualizar e reiniciar'}
      </button>
      <button type="button" disabled={estado === 'ativando'} aria-label="Adiar atualização" onClick={() => setAdiada(versao)}>
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
