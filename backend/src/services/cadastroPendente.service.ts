import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { authConfig } from '../config/auth';
import { prisma } from '../lib/prisma';
import { ErroDeNegocio } from '../lib/erros';
import { normalizarDataNascimento } from '../utils/dataNascimento.util';
import { registrarAceiteDocumentos } from '../domain/privacidade/aceiteDocumentos';
import { AuthService } from './auth.service';
import { ClienteAppService } from './clienteApp.service';
import { EmailService } from './email.service';

type Perfil = 'ADMIN' | 'CLIENTE';
type Pedido = {
  id: string;
  chave: string;
  perfil: Perfil;
  dados: {
    nome: string;
    email: string;
    senhaHash: string;
    telefone?: string;
    dataNascimento: string;
    barbeariaId?: string;
    barbearia?: { nome: string; endereco: string };
    codigoIndicacao?: string;
    aceiteDocumentos: unknown;
  };
  vence: number;
  enviadoEm: number;
  envios: number;
  erros: number;
  resumo: Buffer;
  ocupado: boolean;
};

// Escopo de uma instância do backend. Ao reiniciar, o pedido expira e o
// navegador oferece o recomeço. Não gravar conta, senha em claro ou OTP em disco.
const pedidos = new Map<string, Pedido>();
const porEmail = new Map<string, Pedido>();
const validade = 600_000;
const intervalo = 60_000;
const limite = 2000;
const segredo = randomBytes(32);
const resumo = (id: string, codigo: string) =>
  createHmac('sha256', segredo)
    .update(id + ':' + codigo)
    .digest();
const expirada = () => new ErroDeNegocio('O pedido expirou. Solicite outro código.', 410);

function retirar(p: Pedido) {
  pedidos.delete(p.id);
  if (porEmail.get(p.chave) === p) porEmail.delete(p.chave);
}
setInterval(() => {
  for (const p of pedidos.values()) if (p.vence <= Date.now() && !p.ocupado) retirar(p);
}, 30_000).unref();

function conferir(p?: Pedido): asserts p is Pedido {
  if (!p || p.vence <= Date.now()) throw expirada();
  if (p.ocupado) throw new ErroDeNegocio('Já estamos processando o pedido.', 409);
  if (p.erros >= 5) throw new ErroDeNegocio('Muitas tentativas. Aguarde o fim dos dez minutos.', 429);
}
async function enviar(p: Pedido) {
  conferir(p);
  if (p.envios >= 3 || (p.envios && Date.now() - p.enviadoEm < intervalo))
    throw new ErroDeNegocio('Aguarde antes de pedir outro código.', 429);
  p.ocupado = true;
  try {
    const codigo = randomInt(1_000_000).toString().padStart(6, '0');
    await EmailService.enviarCodigoVerificacao(p.dados.email, p.dados.nome, codigo);
    p.resumo = resumo(p.id, codigo);
    p.envios++;
    p.enviadoEm = Date.now();
  } catch {
    if (!p.envios) retirar(p);
    throw new ErroDeNegocio('Não foi possível enviar o código. Tente novamente.', 503);
  } finally {
    p.ocupado = false;
  }
}

function texto(valor: unknown, max: number) {
  if (valor === undefined || valor === null) return '';
  if (typeof valor !== 'string' || valor.length > max)
    throw new ErroDeNegocio('Confira os dados do cadastro.');
  return valor.trim();
}

const estados = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));

function dadosBarbearia(valor: unknown) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor))
    throw new ErroDeNegocio('Atualize o Valen para informar os dados da barbearia.');
  const loja = valor as Record<string, unknown>;
  const campo = (chave: string, max: number) => texto(loja[chave], max).replace(/\s+/gu, ' ');
  const nome = campo('nome', 90);
  const cidade = campo('cidade', 80);
  const uf = campo('uf', 2).toUpperCase();
  const rua = campo('rua', 110);
  const numero = campo('numero', 12);
  const bairro = campo('bairro', 80);
  if (!/[\p{L}\p{N}]/u.test(nome)) throw new ErroDeNegocio('Digite o nome da barbearia.');
  if (!/\p{L}/u.test(cidade) || !estados.has(uf))
    throw new ErroDeNegocio('Confira a cidade e o estado.');
  if (!/\p{L}/u.test(rua) || !/\p{L}/u.test(bairro) || !/\d|^s\/?n$/i.test(numero))
    throw new ErroDeNegocio('Confira a rua, o número e o bairro.');
  // Mesmo campo de endereço usado nas configurações, no mapa e no calendário.
  return { nome, endereco: `${rua}, ${numero} - ${bairro}, ${cidade} - ${uf}` };
}

export class CadastroPendente {
  static async iniciar(perfil: Perfil, entrada: Record<string, unknown>) {
    const gestor = perfil === 'ADMIN';
    if (
      (entrada.papel !== undefined && entrada.papel !== perfil) ||
      (gestor && entrada.barbeariaId !== undefined)
    )
      throw new ErroDeNegocio('Dados de cadastro inválidos.');
    const nome = texto(entrada.nome, 160),
      email = texto(entrada.email, 254).toLowerCase();
    const senha = entrada.senha;
    if (!nome || !/^\S+@[^\s@]+\.[^\s@]+$/.test(email) || email.split('@').length !== 2)
      throw new ErroDeNegocio('Confira o nome e o e-mail.');
    if (typeof senha !== 'string' || senha.length < 6 || senha.length > 256)
      throw new ErroDeNegocio('Use uma senha de 6 a 256 caracteres.');
    const barbearia = gestor ? dadosBarbearia(entrada.barbearia) : undefined;
    const dataNascimento = gestor ? '' : texto(entrada.dataNascimento, 10);
    if (!gestor) normalizarDataNascimento(dataNascimento);
    registrarAceiteDocumentos(entrada.aceiteDocumentos, gestor ? 'CADASTRO_ADMIN' : 'CADASTRO_CLIENTE');
    const { termosVersao, privacidadeVersao } = entrada.aceiteDocumentos as Record<string, unknown>;
    const aceiteDocumentos = { aceito: true, termosVersao, privacidadeVersao };
    const telefone = texto(entrada.telefone, 32),
      barbeariaId = texto(entrada.barbeariaId, 100) || undefined;
    const codigoIndicacao = texto(entrada.codigoIndicacao, 80) || undefined;
    const chave = perfil + ':' + email;
    const existentes = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM usuarios WHERE lower(btrim(email))=${email}
      AND ((papel='ADMIN' AND ${perfil}='ADMIN') OR
        (papel='CLIENTE' AND ${perfil}='CLIENTE' AND "barbeariaId" IS NULL AND "emailVerificado"))
      LIMIT 1`;
    if (existentes.length)
      throw new ErroDeNegocio('Este e-mail já está cadastrado. Entre ou recupere sua senha.', 409);
    const senhaHash = await bcrypt.hash(senha, authConfig.saltRounds);
    const dados = {
      nome,
      email,
      senhaHash,
      aceiteDocumentos,
      dataNascimento,
      telefone,
      barbeariaId,
      codigoIndicacao,
      barbearia,
    };
    const anterior = porEmail.get(chave);
    if (anterior && anterior.vence > Date.now()) {
      conferir(anterior);
      if (Date.now() - anterior.enviadoEm < intervalo) {
        const mesmo = await bcrypt.compare(senha, anterior.dados.senhaHash);
        if (!mesmo || porEmail.get(chave) !== anterior)
          throw new ErroDeNegocio('Já enviamos um código. Aguarde um minuto para recomeçar.', 429);
        conferir(anterior);
        anterior.dados = dados;
        return anterior.id;
      }
      if (anterior.envios >= 3)
        throw new ErroDeNegocio('Limite de envios atingido. Aguarde o fim dos dez minutos.', 429);
    }
    if (pedidos.size >= limite) throw new ErroDeNegocio('Tente novamente em alguns minutos.', 429);
    const vigente = anterior && anterior.vence > Date.now() ? anterior : undefined;
    const p: Pedido = {
      id: 'cad_' + randomBytes(24).toString('hex'),
      chave,
      perfil,
      dados,
      vence: vigente?.vence ?? Date.now() + validade,
      erros: vigente?.erros ?? 0,
      envios: vigente?.envios ?? 0,
      enviadoEm: 0,
      resumo: Buffer.alloc(0),
      ocupado: false,
    };
    if (anterior) retirar(anterior);
    pedidos.set(p.id, p);
    porEmail.set(chave, p);
    try {
      await enviar(p);
    } catch (e) {
      retirar(p);
      if (vigente) {
        pedidos.set(vigente.id, vigente);
        porEmail.set(chave, vigente);
      }
      throw e;
    }
    return p.id;
  }

  static async reenviar(id: string) {
    const p = pedidos.get(id);
    conferir(p);
    await enviar(p);
  }

  static async confirmar(id: string, codigo: string) {
    const p = pedidos.get(id);
    conferir(p);
    if (!timingSafeEqual(resumo(id, codigo), p.resumo)) {
      p.erros++;
      throw new ErroDeNegocio('Código inválido ou expirado.');
    }
    // Reserva síncrona antes do primeiro await. A transação também protege
    // contra uma confirmação vinda de outra instância para o mesmo e-mail.
    p.ocupado = true;
    try {
      if (p.perfil === 'ADMIN') await AuthService.criarGestorConfirmado(p.dados);
      else await ClienteAppService.criarClienteConfirmado(p.dados);
      retirar(p);
    } finally {
      p.ocupado = false;
    }
  }
}
