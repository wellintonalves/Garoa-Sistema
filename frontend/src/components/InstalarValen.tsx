import { useEffect, useId, useState } from 'react';
import { DownloadSimple } from '@phosphor-icons/react';
import { instalar, instrucao, jaInstalado } from '../instalacao';
import './pwa.css';

interface Props {
  menu?: { recolhido: boolean; expandir: () => void };
}

export function InstalarValen({ menu }: Props) {
  const id = useId();
  const [oculto, setOculto] = useState(jaInstalado);
  const [ajuda, setAjuda] = useState(false);

  useEffect(() => {
    const modo = window.matchMedia('(display-mode: standalone)');
    const verificar = () => setOculto(jaInstalado());
    modo.addEventListener?.('change', verificar);
    window.addEventListener('appinstalled', verificar);
    return () => {
      modo.removeEventListener?.('change', verificar);
      window.removeEventListener('appinstalled', verificar);
    };
  }, []);

  useEffect(() => {
    if (menu?.recolhido) setAjuda(false);
  }, [menu?.recolhido]);

  if (oculto) return null;

  async function aoClicar() {
    if (ajuda) return setAjuda(false);
    const resultado = await instalar();
    if (resultado === 'accepted') setOculto(true);
    else if (resultado === 'manual') {
      if (menu?.recolhido) menu.expandir();
      setAjuda(true);
    }
  }

  return (
    <div className={menu ? 'valen-instalar-menu' : 'valen-instalar'}>
      <button
        type="button"
        className={menu ? 'nav-item' : undefined}
        onClick={aoClicar}
        aria-expanded={ajuda}
        aria-controls={ajuda ? id : undefined}
        aria-label="Instalar Valen"
        title={menu?.recolhido ? 'Instalar Valen' : undefined}
      >
        <DownloadSimple size={menu ? 20 : 18} className="shrink-0" aria-hidden="true" />
        {!menu?.recolhido && 'Instalar Valen'}
      </button>
      {ajuda && <p id={id} role="status">{instrucao(navigator.userAgent, navigator.maxTouchPoints)}</p>}
    </div>
  );
}
