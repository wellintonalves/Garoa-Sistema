// O evento pode chegar antes de o React carregar uma tela de entrada.
interface Convite extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let convite: Convite | undefined;
let instalado = false;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', evento => {
    evento.preventDefault();
    convite = evento as Convite;
  });
  window.addEventListener('appinstalled', () => {
    instalado = true;
    convite = undefined;
  });
}

export function jaInstalado() {
  return typeof window === 'undefined' || instalado || window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export async function instalar() {
  const atual = convite;
  if (!atual) return 'manual';
  convite = undefined; // O navegador permite apenas uma tentativa por evento.
  try {
    return (await atual.prompt()).outcome;
  } catch {
    return 'manual';
  }
}

export function instrucao(agente: string, toques: number) {
  if (/iPhone|iPad|iPod/i.test(agente) || (/Macintosh/.test(agente) && toques > 1)) {
    return 'No Safari, toque em Compartilhar → Adicionar à Tela de Início → Adicionar. Mantenha “Abrir como App da Web” ativo, se aparecer.';
  }
  if (/Android/i.test(agente)) {
    return 'No Chrome, abra o menu ⋮ e escolha “Adicionar à tela inicial” ou “Instalar aplicativo”.';
  }
  if (/Macintosh/.test(agente) && !/Chrome|Edg\//.test(agente)) {
    return 'No Safari do macOS Sonoma ou mais recente, escolha Arquivo → Adicionar ao Dock. Você também pode usar o Chrome.';
  }
  if (/Edg\//.test(agente)) {
    return 'No Edge, use o ícone de instalação na barra de endereços ou abra o menu → Aplicativos → Instalar este site como aplicativo.';
  }
  return 'No Chrome ou Edge, use o ícone de instalação na barra de endereços. Se o Valen já estiver instalado, abra pelo ícone do app.';
}
