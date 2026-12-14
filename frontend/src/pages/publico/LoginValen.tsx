import { Seletor } from '../../components/ui/Seletor';
import { prepararSom } from '../cadastro/sons';
import { memo, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { ArrowRight, Eye, EyeSlash, Moon, Sun } from '@phosphor-icons/react';
import api from '../../api/client';
import { useAuth } from '../../hooks/useAuth';
import { useBarbeiroAuth } from '../../hooks/useBarbeiroAuth';
import { useClienteAuth } from '../../hooks/useClienteAuth';
import { useTema } from '../../hooks/useTema';
import { InstalarValen } from '../../components/InstalarValen';
import { SeletorDeslizante } from '../../components/ui/SeletorDeslizante';
import fachada from '../../assets/fachada-valen.svg?raw';
import './LoginValen.css';

const acessos = [
  { id: 'cliente', nome: 'Cliente', rota: '/' },
  { id: 'barbeiro', nome: 'Barbeiro', rota: '/barbeiro/login' },
  { id: 'admin', nome: 'Gestor', rota: '/admin/login' },
] as const;
type Perfil = (typeof acessos)[number]['id'];
type Unidade = { id: string; nome: string; slug: string };

const Fachada = memo(function Fachada() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const cena = ref.current;
    const svg = cena?.querySelector('svg');
    if (!cena || !svg) return;
    const ajustar = () => {
      if (!cena.clientHeight || !cena.clientWidth) return;
      const proporcao = cena.clientWidth / cena.clientHeight;
      const compacto = window.innerWidth <= 900;
      const largura = compacto ? 840 : Math.max(760, proporcao * 863);
      const altura = largura / proporcao;
      // No celular, manter o letreiro no centro do recorte.
      const y = compacto ? 382 - altura / 2 : Math.min(506 - altura / 2, 1120 - altura);
      svg.setAttribute('viewBox', [400 - largura / 2, y, largura, altura].join(' '));
    };
    ajustar();
    const observer = new ResizeObserver(ajustar);
    observer.observe(cena);
    return () => observer.disconnect();
  }, []);
  // SVG estático do pacote, sem dados externos.
  return <div ref={ref} className="scene" aria-hidden="true" dangerouslySetInnerHTML={{ __html: fachada }} />;
});

export default function LoginValen({ perfil }: { perfil: Perfil }) {
  const navigate = useNavigate();
  const { modo, alterar } = useTema();
  const escuro = modo === 'escuro';
  const [ocupado, setOcupado] = useState(false);
  const location = useLocation();
  return (
    <main className="login-valen">
      <header>
        <div className="brand">
          <strong aria-hidden="true">V</strong>
          <span>
            Valen <b>Barber</b>
          </span>
        </div>
        <InstalarValen />
      </header>
      <Fachada />
      <section className="entry" aria-labelledby="hello">
        <h1 id="hello">
          Boas-vindas<span>.</span>
        </h1>
        <SeletorDeslizante as="nav" aria-label="Escolher acesso">
          {acessos.map(({ id, nome, rota }) => (
            <button
              type="button"
              key={id}
              disabled={ocupado}
              aria-pressed={perfil === id}
              onClick={() => {
                if (perfil !== id) navigate(rota, { state: { destino: location.state?.destino } });
              }}
            >
              {nome}
            </button>
          ))}
        </SeletorDeslizante>
        <Formulario key={perfil} perfil={perfil} ocupado={ocupado} setOcupado={setOcupado} />
        <div className="sub">
          {perfil === 'cliente' && (
            <>
              <span>Primeira vez aqui?</span>
              <Link className="text" id="signup" onClick={prepararSom} to="/cadastro">
                Criar conta grátis
              </Link>
            </>
          )}
          {perfil === 'admin' && (
            <Link className="text" id="signup" onClick={prepararSom} to="/admin/primeiro-acesso">
              Primeiro acesso
            </Link>
          )}
        </div>
      </section>
      <footer>
        <div>
          <a href="/termos-de-uso" target="_blank" rel="noopener noreferrer">
            Termos de uso
          </a>
          <i aria-hidden="true">·</i>
          <a href="/politica-de-privacidade" target="_blank" rel="noopener noreferrer">
            Privacidade
          </a>
        </div>
        <button
          id="theme"
          type="button"
          aria-label={escuro ? 'Usar tema claro' : 'Usar tema escuro'}
          onClick={() => alterar(escuro ? 'claro' : 'escuro')}
        >
          {escuro ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </footer>
    </main>
  );
}

function Formulario({
  perfil,
  ocupado,
  setOcupado,
}: {
  perfil: Perfil;
  ocupado: boolean;
  setOcupado: (ocupado: boolean) => void;
}) {
  const cliente = useClienteAuth();
  const barbeiro = useBarbeiroAuth();
  const { loginDireto } = useAuth();
  const location = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [visivel, setVisivel] = useState(false);
  const [erro, setErro] = useState(
    params.get('exp') === '1' ? 'Sua sessão expirou. Entre novamente para continuar.' : '',
  );
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [unidade, setUnidade] = useState('');
  const slug = unidades.find((u) => u.id === unidade)?.slug;
  const busca = new URLSearchParams({ perfil });
  if (slug) busca.set('barbeariaSlug', slug);
  const ativo = useRef(false);
  useLayoutEffect(() => {
    ativo.current = true;
    return () => {
      ativo.current = false;
    };
  }, []);
  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setErro('');
    try {
      if (perfil === 'admin') {
        const { data } = await api.post('/auth/login', { email: email.trim(), senha, papel: 'ADMIN' });
        if (!ativo.current) return;
        if (data.usuario?.papel !== 'ADMIN') {
          setErro('Acesso não autorizado.');
          return;
        }
        loginDireto(data.token, data.usuario);
        navigate('/admin');
      } else if (perfil === 'barbeiro') {
        await barbeiro.login(email.trim().toLowerCase(), senha, unidade || undefined);
        if (ativo.current) navigate('/barbeiro/hoje');
      } else {
        await cliente.login(email.trim(), senha);
        if (ativo.current) navigate(location.state?.destino || '/cliente/home');
      }
    } catch (err) {
      const resposta = isAxiosError(err) ? err.response : undefined;
      const dados = resposta?.data;
      if (
        perfil === 'barbeiro' &&
        resposta?.status === 409 &&
        dados?.codigo === 'ESCOLHER_BARBEARIA' &&
        dados.barbearias?.length
      ) {
        setUnidades(dados.barbearias);
        setUnidade(dados.barbearias[0].id);
      } else {
        const motivo = dados?.erro || dados?.error || 'Não foi possível entrar. Tente novamente em instantes.';
        setErro(dados?.referencia ? motivo + ' Referência ' + dados.referencia : motivo);
      }
    } finally {
      setOcupado(false);
    }
  }
  return (
    <form onSubmit={entrar} aria-busy={ocupado}>
      {erro ? (
        <p className="aviso" role="alert">
          {erro}
        </p>
      ) : (
        perfil === 'cliente' &&
        location.state?.mensagemSucesso && (
          <p className="aviso" role="status">
            {location.state.mensagemSucesso}
          </p>
        )
      )}
      <div className="field">
        <label htmlFor="email">E-mail</label>
        <div className="box">
          <input
            type="email"
            id="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            readOnly={ocupado}
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setUnidades([]);
              setUnidade('');
            }}
          />
        </div>
      </div>
      <div className="field">
        <div className="pair">
          <label htmlFor="pass">Senha</label>
          <Link className="text" id="forgot" to={'/recuperar-senha?' + busca.toString()}>
            Esqueci minha senha
          </Link>
        </div>
        <div className="box">
          <input
            id="pass"
            name="senha"
            type={visivel ? 'text' : 'password'}
            autoComplete="current-password"
            required
            readOnly={ocupado}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="••••••••"
          />
          <button
            id="eye"
            type="button"
            aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
            onClick={() => setVisivel((v) => !v)}
          >
            {visivel ? <EyeSlash size={22} /> : <Eye size={22} />}
          </button>
        </div>
      </div>
      {unidades.length > 0 && (
        <div className="field">
          <label htmlFor="shop">Barbearia</label>
          <div className="box">
            <Seletor titulo="Barbearia"
              id="shop"
              autoFocus
              required
              disabled={ocupado}
              value={unidade}
              onChange={(e) => setUnidade(e.target.value)}
            >
              {unidades.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome} ({u.slug})
                </option>
              ))}
            </Seletor>
          </div>
        </div>
      )}
      <button id="enter" type="submit" disabled={ocupado}>
        {ocupado ? (
          'Entrando…'
        ) : (
          <>
            Entrar <ArrowRight aria-hidden="true" size={20} />
          </>
        )}
      </button>
    </form>
  );
}
