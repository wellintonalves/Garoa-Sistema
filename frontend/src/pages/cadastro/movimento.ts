import { parar, somDaEtapa } from './sons';
export type Etapa =
  'nome' | 'email' | 'loja' | 'local' | 'endereco' | 'tel' | 'birth' | 'pass' | 'code' | 'done';
const reduz = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function animate(target: Element, frames: Keyframe[], duration: number, delay = 0) {
  if (!reduz())
    target.animate(frames, {
      duration,
      delay,
      easing: 'cubic-bezier(.21,.63,.28,1)',
      fill: 'backwards',
    });
}
const graus = Math.PI / 180;
const ease = (u: number) => ((u = Math.max(0, Math.min(1, u))), u * u * (3 - 2 * u));
function posar(rig: SVGSVGElement, etapa: Etapa, delay: number) {
  parar();

  rig
    .getAnimations({ subtree: true })
    .filter((a) => !(a instanceof CSSAnimation))
    .forEach((a) => a.cancel());
  const oi = etapa === 'nome',
    fim = etapa === 'done',
    salto = oi || fim,
    senha = etapa === 'pass';
  const quadros: Record<string, { transform: string; opacity: number }[]> = {},
    total = salto ? 2.25 : 1.42,
    N = Math.ceil(total * 55);
  for (let i = 0; i <= N; i++) {
    const t = (total * i) / N;
    const add = (name: string, transform: string, opacity = 1) => {
      (quadros[name] ??= []).push({ transform, opacity });
    };
    const xy = (x: number, y: number, a = 0) =>
      'translate(' + x + 'px,' + y + 'px) rotate(' + a + 'deg)';
    const rodar = (x: number, y: number, a: number, dx: number, dy: number) =>
      xy(x + dx, y + dy, a) + ' translate(' + -x + 'px,' + -y + 'px)';
    const phase = (t - 0.22) / 0.51,
      voo = salto && phase > 0 && phase < 1 ? 4 * phase * (1 - phase) : 0;
    const flex = salto
      ? ease(t / 0.14) -
        ease((t - 0.14) / 0.08) +
        0.72 * (ease((t - 0.73) / 0.075) - ease((t - 0.805) / 0.14))
      : 0;
    const gesto = Math.sin(Math.PI * ease(t / 1.02));
    const x = salto ? -6 * voo : 0,
      y = salto ? 20 * flex - 54 * voo : 0;
    const giro = salto
      ? -4 * voo + 2 * flex
      : (etapa === 'tel' ? 5 : etapa === 'email' ? -4 : etapa === 'code' ? 3 : senha ? 0 : -3) * gesto;
    const cabeca = salto
      ? -4 * Math.sin((2 * Math.PI * t) / 0.72) * Math.max(0, 1 - t / 1.05)
      : senha
        ? 0
        : Math.sin(t * 8) * gesto * 2;
    add('head', rodar(200, 205, giro + cabeca, x, y + (salto ? flex * 2 : senha ? 0 : 1.9 * gesto)));
    add('suit', xy(x, y));
    add(
      'floor',
      'translate(199px,425px) scale(' + (1 - 0.48 * voo + 0.06 * flex) + ',1) translate(-199px,-425px)',
      1 - 0.5 * voo,
    );
    add('liftlines', xy(0, -14 * voo), voo * voo);
    add('sparkles', rodar(200, 200, voo * 6, 0, -12 * voo), 0.7 + 0.3 * voo);
    for (const side of [-1, 1]) {
      const L = side < 0,
        id = L ? 'L' : 'R';
      const hipX = 200 + x + side * 16,
        hipY = 305 + y;
      const tuck = voo * (L ? 2 : 23);
      const footX = 200 + side * (21 + (L ? -7 : 18) * voo),
        footY = 406 - voo * 54 - tuck;
      const dx = footX - hipX,
        dy = footY - hipY,
        dist = Math.hypot(dx, dy);
      const h = Math.sqrt(Math.max(0, 51 * 51 - (dist * dist) / 4));
      const kx = hipX + dx / 2 + (side * h * dy) / dist,
        ky = hipY + dy / 2 - (side * h * dx) / dist;
      const point = (x1: number, y1: number, x2: number, y2: number) =>
        xy(x1, y1, -Math.atan2(x2 - x1, y2 - y1) / graus);
      add('thigh' + id, point(hipX, hipY, kx, ky));
      add('calf' + id, point(kx, ky, footX, footY));
      add('shoe' + id, xy(footX, footY, side * voo * 15));
      let a = side * -13,
        b = side * 4,
        c = side * 6;
      if (salto) {
        const aberta = ease((t - 0.125) / 0.26) - ease((t - 0.55) / 0.28);
        const settle = ease((t - 1.53) / 0.58);
        const wave = oi && L ? ease((t - 0.54) / 0.32) * (1 - settle) : 0;
        const aceno =
          t < 0.81 ? 0 : Math.sin((t - 0.81) * 18) * Math.sin(Math.PI * Math.min(1, (t - 0.81) / 0.81));
        const start = 12,
          end = 57;
        a = -side * (start + (116 - start) * aberta + (end - start) * wave - 8 * flex);
        b = -side * (-4 + 146 * aberta + 162 * wave + aceno * wave * 8);
        if (oi && L) a += 14 * Math.sin(settle * Math.PI);
        c = side * (5 + 18 * aberta - 17 * wave + aceno * wave * 23);
        if (fim) {
          const cheer = ease((t - 0.58) / 0.28) * (1 - settle);
          a += -side * (1 - aberta) * 90 * cheer;
          b += -side * 139 * cheer;
          c = side * (5 + 13 * cheer);
        }
      } else if (senha) {
        const up = ease((t - (L ? 0 : 0.07)) / 0.47);
        a = -side * (14 + 78 * up + 12 * Math.sin(up * Math.PI));
        b = -side * (4 + 180 * up);
        c = -side * 13;
      } else if (!L) {
        const lift = ease(t / 0.42) * (1 - ease((t - 0.73) / 0.63));
        a = -12 - lift * 38;
        b = 4 - lift * 99 - gesto * 14;
        c = 5 + 19 * lift;
      }
      const sx = 200 + x + side * 33,
        sy = 228 + y;
      const up = senha ? ease((t - (L ? 0 : 0.07)) / 0.47) : 0;
      const near = 45 - (L ? 15 : 24) * up;
      const ex = sx - near * Math.sin(a * graus) + (L ? 0 : -16) * up,
        ey = sy + near * Math.cos(a * graus) - 11 * up;
      if (senha) {
        const tx = L ? 160 : 204,
          ty = 165;
        const angl = -Math.atan2(tx - ex, ty - ey) / graus;
        b = (1 - up) * b + up * (L ? (angl < 0 ? angl + 360 : angl) : angl > 0 ? angl - 360 : angl);
        c = up * ((L ? 187 : -187) - b);
      }
      const reach = 49 + up * (Math.hypot((L ? 160 : 204) - ex, 165 - ey) - 49);
      const wx = ex - reach * Math.sin(b * graus),
        wy = ey + reach * Math.cos(b * graus);
      add('upper' + id, point(sx, sy, ex, ey) + ' scaleY(' + Math.hypot(ex - sx, ey - sy) / 45 + ')');
      add('fore' + id, xy(ex, ey, b) + ' scaleY(' + reach / 49 + ')');
      const aberta = senha || fim || (oi && L);
      if (aberta && !senha) {
        const repouso = ease((t - 1.71) / 0.12);
        add('open' + id, 'none', 1 - repouso);
        add('rest' + id, 'rotate(180deg)', repouso);
      } else {
        add('open' + id, 'none', senha ? 1 : 0);
        add('rest' + id, 'none', senha ? 0 : 1);
      }
      add('hand' + id, xy(wx, wy, aberta ? b - side * 180 + c : b + c));
    }
  }
  const inicio = performance.now();
  for (const [name, keys] of Object.entries(quadros)) {
    const target = rig.querySelector<SVGElement>(
        name.startsWith('open') || name.startsWith('rest')
          ? '.hand' + name.slice(-1) + ' .' + name.slice(0, -1)
          : '.' + name,
      ),
      end = keys.at(-1)!;
    if (!target) continue;
    target.style.transform = end.transform;
    target.style.opacity = String(end.opacity);
    if (!reduz())
      target.animate(keys, { duration: total * 1000, delay, fill: 'backwards', easing: 'linear' });
  }
  if (!reduz()) {
    if (salto) {
      somDaEtapa('salto', delay / 1000 + 0.22, inicio);
      somDaEtapa('pouso', delay / 1000 + 0.73, inicio);
    }
    if (senha) somDaEtapa('hum', delay / 1000 + 0.37, inicio);
  }
}

export function apresentar(tela: HTMLElement, key: Etapa, first: boolean) {
  const $ = (seletor: string) => tela.querySelector<HTMLElement>(seletor)!;
  const el = (nome: string) => $('.' + nome);
  const rig = tela.querySelector<SVGSVGElement>('.rig')!;
  const hero = key === 'nome' || key === 'done';
  const voz = el(hero && innerWidth <= 900 ? 'talk' : 'copy');
  voz.getAnimations().forEach((a) => a.cancel());
  animate(
    voz,
    [
      { opacity: 0.08, transform: 'translateY(5px) scale(.92)' },
      { offset: 0.76, opacity: 1, transform: 'translateY(-1px) scale(1.016)' },
      { opacity: 1, transform: 'none' },
    ],
    310,
    first ? 110 : 175,
  );

  const badge = el('badge');
  posar(rig, key, first ? 0 : 190);
  if (key === 'done') somDaEtapa('sucesso', 0.33);
  badge.getAnimations().forEach((a) => a.cancel());
  animate(
    badge,
    [
      {
        opacity: 0,
        transform:
          key === 'code'
            ? 'translate(-120%,80%) rotate(-30deg)'
            : 'translate(-8%,34%) rotate(-19deg) scale(.45)',
      },
      { offset: 0.64, opacity: 1, transform: 'rotate(14deg) scale(1.07)' },
      { transform: 'rotate(8deg)' },
    ],
    475,
    185,
  );
  if (key === 'tel')
    animate(
      $('.badge svg'),
      [-6, 16, -15, 15, -9, 6, 0].map((deg) => ({ transform: 'rotate(' + deg + 'deg)' })),
      550,
      440,
    );
  if (key === 'birth')
    animate(
      $('.badge svg'),
      [{ transform: 'translateY(0)' }, { transform: 'translateY(-9%)' }, { transform: 'none' }],
      490,
      450,
    );

  $('.spray').replaceChildren();
  if (key === 'done' && !reduz())
    for (let j = 0; j < 26; j++) {
      const a = j * 2.4,
        bit = document.createElement('i');
      $('.spray').append(bit);
      bit.style.background = [
        'var(--accent)',
        'var(--clay)',
        'var(--texto-secundario)',
        'var(--cor-primaria-ativa)',
      ][j % 4];
      const w = $('.stage').clientWidth;
      const x = w * Math.sin(a) * 0.47,
        y = w * (Math.cos(a) * 0.33 - 0.16);
      animate(
        bit,
        [
          { opacity: 0 },
          { opacity: 1, offset: 0.16 },
          { opacity: 1, offset: 0.57, transform: 'translate(' + x + 'px,' + y + 'px) rotate(170deg)' },
          {
            opacity: 0,
            transform: 'translate(' + x * 1.2 + 'px,' + (y + w * 0.27) + 'px) rotate(350deg)',
          },
        ],
        950 + 18 * j,
        300,
      );
    }
}
