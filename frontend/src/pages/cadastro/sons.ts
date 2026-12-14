import arquivo from './gestos.wav?url';

// Uma faixa local, com 50 ms de silêncio entre os efeitos.
const trechos = {
  salto: [0.0, 0.135],
  pouso: [0.185, 0.242],
  hum: [0.477, 0.392],
  clique: [0.919, 0.086],
  sucesso: [1.055, 1.0],
} as const;
let ctx: AudioContext | undefined;
let faixa: Promise<AudioBuffer> | undefined;
const ativos = new Set<AudioBufferSourceNode>();
let cena = 0;
export function prepararSom() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch {
    /* O formulário funciona sem áudio. */
  }
}
export function parar(todos = false) {
  ++cena;
  for (const node of ativos) {
    node.stop();
    node.disconnect();
  }
  ativos.clear();
  if (todos) void ctx?.suspend().catch(() => {});
}
export function somDaEtapa(nome: keyof typeof trechos, espera = 0, inicio = performance.now()) {
  if (document.hidden) return;
  const id = cena;
  prepararSom();
  const audio = ctx;
  if (!audio) return;
  faixa ??= fetch(arquivo)
    .then((r) => r.arrayBuffer())
    .then((raw) => audio.decodeAudioData(raw));
  void faixa
    .then((buffer) => {
      const restante = espera - (performance.now() - inicio) / 1000;
      if (
        audio.state !== 'running' ||
        document.hidden ||
        restante < -0.08 ||
        (nome !== 'clique' && id !== cena)
      )
        return;
      const node = audio.createBufferSource();
      node.buffer = buffer;
      node.connect(audio.destination);
      if (nome !== 'clique') ativos.add(node);
      node.onended = () => {
        node.disconnect();
        ativos.delete(node);
      };
      const latencia = espera ? Math.min(0.07, (audio.outputLatency || 0) + (audio.baseLatency || 0)) : 0;
      node.start(audio.currentTime + Math.max(0, restante - latencia), ...trechos[nome]);
    })
    .catch(() => {
      faixa = undefined;
    });
}
