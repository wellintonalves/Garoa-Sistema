import { memo, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeSlash,
  EnvelopeSimple,
  Phone,
  Cake,
  LockSimple,
  PaperPlaneTilt,
  Check,
  HandWaving,
  Storefront,
  MapPin,
  MapTrifold,
} from '@phosphor-icons/react';
import { isAxiosError } from 'axios';
import api from '../../api/client';
import { useClienteAuth } from '../../hooks/useClienteAuth';
import { AceiteDocumentos, dadosAceiteDocumentos } from '../../components/AceiteDocumentos';
import desenho from './valeria.svg?raw';
import foto from './valeria.png';
import { apresentar, type Etapa } from './movimento';
import { parar, prepararSom, somDaEtapa } from './sons';
import { barbeariaVazia, CamposBarbearia, RevisaoBarbearia, validarLoja } from './DadosBarbearia';
import './cadastro.css';

const corpo = { __html: desenho.replace('_PHOTO_', foto) };
const icones = {
  nome: HandWaving,
  email: EnvelopeSimple,
  loja: Storefront,
  local: MapPin,
  endereco: MapTrifold,
  tel: Phone,
  birth: Cake,
  pass: LockSimple,
  code: PaperPlaneTilt,
  done: Check,
};
const Valeria = memo(function Valeria({ etapa }: { etapa: Etapa }) {
  const Icone = icones[etapa];
  return (
    <div className="scene" aria-hidden="true">
      <div className="stage">
        <div className="figura" dangerouslySetInnerHTML={corpo} />
        <div className="orbita">
          <div className="badge">
            <Icone size={44} />
          </div>
        </div>
        <div className="spray" />
      </div>
    </div>
  );
});

const etapasCliente: Etapa[] = ['nome', 'email', 'tel', 'birth', 'pass', 'code'];
const etapasGestor: Etapa[] = ['nome', 'email', 'loja', 'local', 'endereco', 'pass', 'code'];
const textos = {
  nome: ['Oi! Eu sou a Valéria.', 'Como posso te chamar?', 'Seu nome'],
  email: ['Prazer, @!', 'Qual é seu e-mail?', 'seu@email.com'],
  loja: ['', 'Como se chama sua barbearia?', ''],
  local: ['', 'Em que cidade ela fica?', ''],
  endereco: ['', 'Qual endereço os clientes vão ver?', ''],
  tel: ['Opcional', 'Qual é seu telefone?', '(00) 00000-0000'],
  birth: ['', 'Quando você nasceu?', 'DD/MM/AAAA'],
  pass: ['', 'Crie uma senha.', 'Pelo menos 6 caracteres'],
  code: ['', 'Qual código chegou no seu e-mail?', '000000'],
  done: ['Tudo certo, @!', 'Que bom ter você aqui!', ''],
};
type Pendente = { usuarioId: string; email: string; nome: string; gestor: boolean; liberarEm: number };
function formatar(campo: Etapa, valor: string) {
  const n = valor.replace(/\D/g, '');
  if (campo === 'code') return n.slice(0, 6);
  if (campo === 'birth')
    return n
      .slice(0, 8)
      .replace(/^(\d{2})(\d)/, '$1/$2')
      .replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');
  if (campo !== 'tel') return valor;
  const f = n.slice(0, 11);
  return f.length < 3
    ? f
    : '(' + f.slice(0, 2) + ') ' + f.slice(2).replace(/^(\d{4,5})(\d{4})$/, '$1-$2');
}
function nascimento(valor: string) {
  const iso = valor.split('/').reverse().join('-');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const data = new Date(iso + 'T12:00:00Z');
  const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(Date.now());
  return Number.isFinite(+data) &&
    data.toISOString().slice(0, 10) === iso &&
    iso <= hoje &&
    +iso.slice(0, 4) >= 100
    ? iso
    : '';
}

export default function CadastroValen({ gestor = false }: { gestor?: boolean }) {
  const { registrar } = useClienteAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const login = gestor ? '/admin/login' : '/';
  const fluxo = gestor ? etapasGestor : etapasCliente;
  const salvo = location.state?.cadastro as Pendente | undefined;
  const pendente = salvo?.gestor === gestor && salvo.usuarioId ? salvo : undefined;
  const [i, setI] = useState(pendente ? fluxo.length - 1 : 0);
  const etapa = fluxo[i] ?? 'done';
  const [dados, setDados] = useState({
    nome: pendente?.nome ?? '',
    email: pendente?.email ?? '',
    tel: '',
    birth: '',
    pass: '',
    code: '',
    done: '',
  });
  const [loja, setLoja] = useState(barbeariaVazia);
  const [invalidoLoja, setInvalidoLoja] = useState<keyof typeof loja>();
  const etapaLoja = etapa === 'loja' || etapa === 'local' || etapa === 'endereco';
  const [aceite, setAceite] = useState(false);
  const [visivel, setVisivel] = useState(false);
  const [convite, setConvite] = useState(() =>
    gestor ? '' : localStorage.getItem('valen_invite_code') || '',
  );
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [espera, setEspera] = useState(0);
  const [aviso, setAviso] = useState('');
  const [compact, setCompact] = useState(false);
  const [teclado, setTeclado] = useState(false);
  const bloqueio = useRef(false);
  const ativo = useRef(false);
  const enviado = useRef(pendente);
  const anterior = useRef<number | null>(null);
  const painel = useRef<HTMLDivElement>(null);
  const saida = useRef<HTMLElement | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [fala, pergunta, placeholder] = textos[etapa];
  const primeiro = dados.nome.trim().split(/\s+/)[0];
  const email = dados.email.trim().toLowerCase();
  const senha = etapa === 'pass';
  const codigo = etapa === 'code';
  const fim = etapa === 'done';

  useLayoutEffect(() => {
    ativo.current = true;
    const alvo = painel.current!;
    const medir = () =>
      setCompact(alvo.clientWidth / parseFloat(getComputedStyle(alvo).fontSize) < 15.7);
    const observer = new ResizeObserver(medir);
    observer.observe(alvo);
    const vv = window.visualViewport;
    const ajustar = () => {
      const aberto =
        !!vv && vv.scale < 1.1 && innerHeight - vv.height > 120 && alvo.contains(document.activeElement);
      setTeclado(aberto);
    };
    vv?.addEventListener('resize', ajustar);
    const esconder = () => {
      if (document.hidden) parar(true);
    };
    document.addEventListener('visibilitychange', esconder);
    return () => {
      ativo.current = false;
      observer.disconnect();
      vv?.removeEventListener('resize', ajustar);
      document.removeEventListener('visibilitychange', esconder);
      parar(true);
      saida.current?.remove();
    };
  }, []);
  useLayoutEffect(() => {
    const tela = painel.current!;
    const inicial = anterior.current === null || anterior.current === i;
    const direcao = (anterior.current ?? 0) > i ? -1 : 1;
    anterior.current = i;
    setTeclado(false);
    if (!inicial) {
      tela.querySelector('h1')?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    if (!tela.animate || !tela.getAnimations) return;
    apresentar(tela, etapa, inicial);
    const outra = saida.current;
    if (!outra) return;
    const largura = direcao * Math.min(innerWidth, tela.offsetWidth * 1.15);
    const op = { duration: 400, easing: 'cubic-bezier(.28,.72,.24,1)' };
    tela.after(outra);
    const mover = outra.animate(
      [{ transform: 'none' }, { transform: 'translateX(' + -largura + 'px)', opacity: 0 }],
      op,
    );
    const entrada = tela.animate(
      [
        { transform: 'translateX(' + largura + 'px)', opacity: 0.12 },
        { transform: 'none', opacity: 1 },
      ],
      op,
    );
    mover.onfinish = () => outra.remove();
    return () => {
      mover.cancel();
      entrada.cancel();
      outra.remove();
    };
  }, [i, etapa]);
  useEffect(() => {
    if (!codigo || !pendente) return;
    const atualizar = () => setEspera(Math.max(0, Math.ceil((pendente.liberarEm - Date.now()) / 1000)));
    atualizar();
    const id = window.setInterval(atualizar, 500);
    return () => clearInterval(id);
  }, [codigo, pendente]);

  function ir(proxima: number) {
    const atual = painel.current!;
    saida.current?.remove();
    saida.current = null;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && typeof atual.animate === 'function') {
      const copia = atual.cloneNode(true) as HTMLElement;
      copia.inert = true;
      copia.setAttribute('aria-hidden', 'true');
      copia.classList.add('outgoing');
      copia.style.top = atual.offsetTop + 'px';
      copia.querySelectorAll('input').forEach((el) => {
        el.removeAttribute('id');
        if (senha) el.value = '';
      });
      const estado = copia.querySelector('select');
      if (estado) estado.value = loja.uf;
      // Os símbolos do SVG pertencem somente à ilustração ativa durante o deslize.
      copia.querySelectorAll('defs').forEach((def) => def.remove());
      copia.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
      saida.current = copia;
    }
    setErro('');
    setAviso('');
    setInvalidoLoja(undefined);
    setVisivel(false);
    setI(proxima);
  }
  function salvarPendente(conta: Pendente) {
    enviado.current = conta;
    setEspera(60);
    navigate(location.pathname, { replace: true, state: { cadastro: conta } });
  }
  function revisarCadastro(corrigirEmail = false) {
    enviado.current = undefined;
    navigate(location.pathname, { replace: true, state: null });
    setDados((d) => ({ ...d, pass: '', code: '' }));
    setAceite(false);
    // Depois de recarregar a aba, só o identificador do pedido, nome e e-mail
    // permanecem no histórico. Solicitar os dados ausentes se o pedido expirar.
    if (corrigirEmail) ir(fluxo.indexOf('email'));
    else if (gestor && !loja.nome) ir(fluxo.indexOf('loja'));
    else if (!gestor && !dados.birth) ir(fluxo.indexOf('tel'));
    else ir(fluxo.indexOf('pass'));
  }
  async function executar(operacao: () => Promise<void>) {
    if (bloqueio.current) return;
    bloqueio.current = true;
    setOcupado(true);
    setErro('');
    setAviso('');
    try {
      await operacao();
    } catch (e) {
      if (ativo.current && codigo && isAxiosError(e) && e.response?.status === 410) {
        revisarCadastro();
        setAviso('O pedido expirou. Confira seus dados e solicite outro código.');
        return;
      }
      if (ativo.current)
        setErro(isAxiosError(e) ? e.message : 'Não foi possível concluir. Tente novamente.');
    } finally {
      bloqueio.current = false;
      if (ativo.current) setOcupado(false);
    }
  }
  function reenviar() {
    if (!pendente || Date.now() < pendente.liberarEm) return;
    void executar(async () => {
      await api.post('/verificacao/reenviar', { usuarioId: pendente.usuarioId });
      if (!ativo.current) return;
      salvarPendente({ ...pendente, liberarEm: Date.now() + 60000 });
      setDados((d) => ({ ...d, code: '' }));
      setAviso('Confira seu e-mail.');
    });
  }
  async function cadastrar() {
    if (enviado.current) return;
    const nome = dados.nome.trim(),
      aceiteDocumentos = dadosAceiteDocumentos(aceite);
    let usuarioId: string;
    if (gestor) {
      const { data } = await api.post('/auth/register', {
        nome,
        email,
        senha: dados.pass,
        papel: 'ADMIN',
        barbearia: loja,
        aceiteDocumentos,
      });
      usuarioId = data.cadastroId ?? data.usuario?.id;
    } else {
      const loja = localStorage.getItem('valen_invite_barbearia') || undefined;
      const cliente = await registrar(
        nome,
        email,
        dados.pass,
        dados.tel,
        nascimento(dados.birth),
        aceiteDocumentos,
        loja,
        convite.trim(),
      );
      usuarioId = cliente.usuarioId;
    }
    if (!ativo.current) return;
    if (!usuarioId) throw new Error('Cadastro sem identificador');
    salvarPendente({ nome, email, gestor, usuarioId, liberarEm: Date.now() + 60000 });
    setDados((d) => ({ ...d, pass: '' }));
    ir(fluxo.length - 1);
  }
  function avancar(e: FormEvent) {
    e.preventDefault();
    if (bloqueio.current) return;
    if (fim) {
      navigate(login, { replace: true });
      return;
    }
    const invalido = (msg: string) => {
      setErro(msg);
      campo.current?.focus();
    };
    if (etapa === 'nome' && !/\p{L}/u.test(dados.nome)) return invalido('Digite seu nome.');
    if (
      etapa === 'email' &&
      (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !campo.current?.validity.valid)
    )
      return invalido('Confira o endereço de e-mail.');
    if (etapaLoja) {
      const falha = validarLoja(etapa, loja);
      if (falha) {
        const [chave, mensagem] = falha;
        setInvalidoLoja(chave);
        setErro(mensagem);
        painel.current?.querySelector<HTMLElement>(`[name="${chave}"]`)?.focus();
        return;
      }
    }
    if (etapa === 'tel' && dados.tel && !/^\d{10,11}$/.test(dados.tel.replace(/\D/g, '')))
      return invalido('Inclua o DDD ou toque em Pular.');
    if (etapa === 'birth' && !nascimento(dados.birth))
      return invalido('Confira sua data de nascimento.');
    if (senha && dados.pass.length < 6) return invalido('Use pelo menos 6 caracteres.');
    if (senha && !aceite) {
      setErro('Confira os termos antes de continuar.');
      return;
    }
    if (codigo && dados.code.length !== 6) return invalido('Digite os seis dígitos.');
    somDaEtapa('clique');
    if (senha) {
      void executar(cadastrar);
      return;
    }
    if (codigo) {
      if (!pendente) {
        setErro('Abra o cadastro novamente.');
        return;
      }
      void executar(async () => {
        await api.post('/verificacao/confirmar', { usuarioId: pendente.usuarioId, codigo: dados.code });
        if (!ativo.current) return;
        navigate(location.pathname, { replace: true, state: null });
        setDados((d) => ({ ...d, code: '' }));
        ir(fluxo.length);
      });
      return;
    }
    ir(i + 1);
  }
  const tipo =
    senha && !visivel ? 'password' : etapa === 'email' ? 'email' : etapa === 'tel' ? 'tel' : 'text';
  return (
    <div
      className={'cadastro-valen' + (teclado ? ' typing' : '')}
      onPointerUp={prepararSom}
      onKeyDown={prepararSom}
    >
      <div className="pagina">
        <header>
          <Link className="marca" to={login}>
            <b>V</b>Valen<span>Barber</span>
          </Link>
          <Link to={login}>Entrar</Link>
        </header>
        <main>
          <div className="track">
            {i > 0 && !codigo && !fim && (
              <button aria-label="Voltar" disabled={ocupado} onClick={() => ir(i - 1)}>
                <ArrowLeft size={24} />
              </button>
            )}
            <div
              className="rail"
              role="progressbar"
              aria-label="Cadastro"
              aria-valuemin={1}
              aria-valuemax={fluxo.length}
              aria-valuenow={Math.min(i + 1, fluxo.length)}
            >
              <div style={{ width: Math.min(100, (100 * (i + 1)) / fluxo.length) + '%' }} />
            </div>
            <span>
              {Math.min(i + 1, fluxo.length)} de {fluxo.length}
            </span>
          </div>
          <div
            className={'sheet' + (fim || i === 0 ? ' hero' : '') + (compact ? ' compact' : '')}
            data-etapa={etapa}
            ref={painel}
          >
            <Valeria etapa={etapa} />
            <section>
              <div className="copy">
                <div className="talk">{fala.replace('@', () => primeiro)}</div>
                <h1 id="pergunta-cadastro" tabIndex={-1}>
                  {fim && gestor ? 'Sua barbearia está pronta!' : pergunta}
                </h1>
              </div>
              <form
                noValidate
                onSubmit={avancar}
                aria-labelledby="pergunta-cadastro"
                aria-busy={ocupado}
              >
                {senha && gestor && (
                  <RevisaoBarbearia
                    loja={loja}
                    email={email}
                    ocupado={ocupado}
                    editar={(passo) => ir(fluxo.indexOf(passo))}
                  />
                )}
                {(codigo || (senha && !gestor)) && (
                  <div className="contato">
                    {email}
                    {(senha || pendente?.usuarioId.startsWith('cad_')) && (
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => (codigo ? revisarCadastro(true) : ir(1))}
                      >
                        Corrigir e-mail
                      </button>
                    )}
                  </div>
                )}
                {etapaLoja && (
                  <CamposBarbearia
                    key={etapa}
                    etapa={etapa}
                    loja={loja}
                    invalido={invalidoLoja}
                    alterar={(chave, valor) => {
                      setLoja((atual) => ({ ...atual, [chave]: valor }));
                      setErro('');
                      setInvalidoLoja(undefined);
                    }}
                  />
                )}
                {!fim && !etapaLoja && (
                  <div className={'campo' + (senha ? ' senha' : '') + (codigo ? ' codigo' : '')}>
                    <input
                      key={etapa}
                      ref={campo}
                      type={tipo}
                      name={etapa}
                      aria-label={codigo ? 'Código de seis dígitos' : senha ? 'Senha' : pergunta}
                      aria-invalid={!!erro}
                      aria-describedby="erro-cadastro"
                      placeholder={placeholder}
                      disabled={ocupado}
                      autoComplete={
                        {
                          nome: 'name',
                          email: 'email',
                          tel: 'tel-national',
                          birth: 'bday',
                          pass: 'new-password',
                          code: 'one-time-code',
                          done: 'off',
                        }[etapa]
                      }
                      inputMode={
                        codigo || etapa === 'birth'
                          ? 'numeric'
                          : etapa === 'email'
                            ? 'email'
                            : etapa === 'tel'
                              ? 'tel'
                              : 'text'
                      }
                      autoCapitalize={i === 0 ? 'words' : 'none'}
                      autoCorrect="off"
                      spellCheck={false}
                      value={dados[etapa]}
                      onChange={(e) => {
                        setDados({ ...dados, [etapa]: formatar(etapa, e.target.value) });
                        setErro('');
                      }}
                    />
                    {senha && (
                      <button
                        type="button"
                        aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
                        onClick={() => setVisivel(!visivel)}
                      >
                        {visivel ? <EyeSlash size={23} /> : <Eye size={23} />}
                      </button>
                    )}
                  </div>
                )}
                {senha && (
                  <div className="aceite">
                    <AceiteDocumentos
                      aceito={aceite}
                      onChange={(v) => {
                        if (!ocupado) setAceite(v);
                        setErro('');
                      }}
                    />
                  </div>
                )}
                <div role="alert" id="erro-cadastro" className="aviso">
                  {erro}
                </div>
                {aviso && <p role="status">{aviso}</p>}
                <button className="go" type="submit" disabled={ocupado}>
                  {ocupado
                    ? 'Aguarde…'
                    : fim
                      ? 'Entrar'
                      : senha
                        ? 'Enviar código'
                        : codigo
                          ? 'Confirmar e criar conta'
                          : 'Continuar'}
                  <ArrowRight size={22} />
                </button>
                <div className="extra">
                  {etapa === 'tel' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDados({ ...dados, tel: '' });
                        ir(i + 1);
                      }}
                    >
                      Pular
                    </button>
                  )}
                  {senha && !gestor && (
                    <details open={!!convite || undefined}>
                      <summary>Código de indicação (opcional)</summary>
                      <input
                        disabled={ocupado}
                        autoComplete="off"
                        value={convite}
                        placeholder="Código de indicação"
                        aria-label="Código de indicação"
                        onChange={(e) => setConvite(e.target.value)}
                      />
                    </details>
                  )}
                  {codigo && (
                    <button type="button" disabled={ocupado || espera > 0} onClick={reenviar}>
                      {espera ? 'Reenviar em ' + espera + 's' : 'Reenviar'}
                    </button>
                  )}
                </div>
              </form>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
