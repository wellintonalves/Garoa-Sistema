// Layout principal responsivo
import { useState, useEffect, useContext, useLayoutEffect, useRef } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { List } from '@phosphor-icons/react';
import api from '../api/client';
import './DashboardLayout.css';
import { TransicaoLegadoBanner } from '../components/TransicaoLegadoBanner';
import { AvisoPagamentoBanner } from '../components/AvisoPagamentoBanner';
import { PlanosAssinaturaModal } from '../components/PlanosAssinaturaModal';
import { AssistenteIa } from '../components/AssistenteIa';
export function DashboardLayout() {
  const { usuario } = useContext(AuthContext);
  const location = useLocation();
  const isAdmin = usuario?.papel === 'ADMIN';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarRecolhida, setSidebarRecolhida] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const dashboard = location.pathname.replace(/\/$/, '') === '/admin';

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia('(min-width: 768px)');
    const fechar = () => setMobileOpen(false);
    const escapar = (event: KeyboardEvent) => {
      if (event.key === 'Escape') fechar();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.querySelector<HTMLButtonElement>('#menu-admin button')?.focus({ preventScroll: true });
    desktop.addEventListener('change', fechar);
    document.addEventListener('keydown', escapar);
    return () => {
      document.body.style.overflow = overflow;
      desktop.removeEventListener('change', fechar);
      document.removeEventListener('keydown', escapar);
      menu.current?.focus({ preventScroll: true });
    };
  }, [mobileOpen]);

  return (
    <div className={`painel-admin min-h-screen ${dashboard ? 'painel-admin--inicio' : ''}`}>
      <div className="painel-admin__topo md:hidden">
        <button
          ref={menu}
          type="button"
          className="painel-admin__menu"
          aria-label="Abrir menu"
          aria-controls="menu-admin"
          aria-expanded={mobileOpen}
          onClick={() => { setSidebarRecolhida(false); setMobileOpen(true); }}
        >
          <List size={22} weight="bold" aria-hidden />
        </button>
      </div>

      {/* Sidebar (Controla seu próprio mobile/desktop view) */}
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        recolhido={sidebarRecolhida}
        onAlternarRecolhido={() => setSidebarRecolhida((valorAtual) => !valorAtual)}
      />
      
      {/* Conteúdo principal */}
      <main inert={mobileOpen}
        className={`min-h-screen min-w-0 transition-[margin] duration-300 ${
          sidebarRecolhida ? 'md:ml-[64px]' : 'md:ml-[240px]'
        }`}
      >
        <div 
          className="w-full min-w-0 p-4 md:p-6 ia-layout"
          style={{ paddingInline: 'var(--margem-do-painel, var(--espaco-5))' }}
        >
          {isAdmin && <TransicaoLegadoBanner />}
          {isAdmin && <AvisoPagamentoBanner />}
          {isAdmin && <AssistenteIa key={usuario?.id} identidade={`${usuario?.id}:${usuario?.barbeariaId}`} api={api} caminho="/ia/admin" posicao={location.pathname.endsWith('/chat') ? 'chat' : 'padrao'} />}
          <Outlet />
        </div>
      </main>
      {isAdmin && <PlanosAssinaturaModal />}
    </div>
  );
}
