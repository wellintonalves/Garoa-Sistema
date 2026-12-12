import { describe, expect, it } from 'vitest';
import { instalar, instrucao } from './instalacao';
import manifesto from '../public/manifest.webmanifest?raw';

describe('instalação do Valen pelo site', () => {
  it('abre a entrada comum em janela própria sem gravar parâmetros de sessão', () => {
    const app = JSON.parse(manifesto);
    expect(app).toMatchObject({ id: '/', start_url: '/', scope: '/', display: 'standalone' });
    expect(app.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ sizes: '512x512', type: 'image/png' }),
      expect.objectContaining({ purpose: 'maskable' }),
    ]));
  });

  it.each([
    ['iPhone Mobile Safari', 5, 'Tela de Início'],
    ['Macintosh Version/17.2 Safari', 5, 'Tela de Início'],
    ['Macintosh Version/17.2 Safari', 0, 'Dock'],
    ['Linux Android Chrome', 5, 'tela inicial'],
    ['Windows NT Chrome Edg/131', 0, 'Edge'],
    ['Macintosh Chrome/131 Safari', 0, 'Chrome'],
  ] as const)('orienta a instalação em %s com %i pontos de toque', (agente, toques, texto) => {
    expect(instrucao(agente, toques)).toContain(texto);
  });

  it('usa instruções do navegador sem convite nativo', async () => {
    expect(await instalar()).toBe('manual');
  });
});
