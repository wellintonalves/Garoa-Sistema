import { useEffect, useId, useState } from 'react';
import { DownloadSimple } from '@phosphor-icons/react';
import { instalar, instrucao, jaInstalado } from '../instalacao';
import './pwa.css';

export function InstalarValen() {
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

  if (oculto) return null;

  async function aoClicar() {
    if (ajuda) return setAjuda(false);
    const resultado = await instalar();
    if (resultado === 'accepted') setOculto(true);
    else if (resultado === 'manual') setAjuda(true);
  }

  return (
    <div className="valen-instalar">
      <button type="button" onClick={aoClicar} aria-expanded={ajuda} aria-controls={ajuda ? id : undefined}>
        <DownloadSimple size={18} aria-hidden="true" />
        Instalar Valen
      </button>
      {ajuda && <p id={id} role="status">{instrucao(navigator.userAgent, navigator.maxTouchPoints)}</p>}
    </div>
  );
}
