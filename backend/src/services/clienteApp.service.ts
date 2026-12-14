// Serviço do app do cliente — autenticação, barbearias, agendamentos, fidelidade
import bcrypt from 'bcryptjs';
import { registrarAceiteDocumentos } from '../domain/privacidade/aceiteDocumentos';
import { tipoMovimentoPontos } from '../utils/extratoPontos.util';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { Prisma } from '@prisma/client';
import { authConfig } from '../config/auth';
import { ClienteJWT } from '../types';
import { ErroDeNegocio } from '../lib/erros';
import {
  toBrasiliaDate,
  inicioDiaBrasilia,
  fimDiaBrasilia,
  getHoraMinutoBrasilia,
  criarDataHoraBrasilia,
  formatarHorario,
} from '../lib/timezone';
import { HorariosUtil, injetarDuracaoTotalServicos } from './horarios.util';
import { calcularIdade, normalizarDataNascimento } from '../utils/dataNascimento.util';
import { executarSerializavel, validarVagaCliente } from './limitesAssinatura.service';

interface DadosCadastroCliente {
  nome: string;
  email: string;
  senha: string;
  aceiteDocumentos?: unknown;
  telefone?: string;
  dataNascimento: string;
  barbeariaId?: string;
  codigoIndicacao?: string;
}

interface RespostaAuthCliente {
  token: string;
  cliente: ClienteJWT;
  isNovo?: boolean;
}

export class ClienteAppService {
  private static chaveOrigemPromocional(origem: 'VALEN' | 'BARBEARIA', barbeariaId?: string) {
    if (origem === 'VALEN') return 'VALEN';
    if (!barbeariaId) throw new ErroDeNegocio('Informe a barbearia da preferência', 400);
    return `BARBEARIA:${barbeariaId}`;
  }

  static async criarClienteConfirmado(dados: Omit<DadosCadastroCliente,'senha'> & {senhaHash:string}) {
    await this.registrar({...dados,senha:''},dados.senhaHash);
  }

  /** Cadastro global de cliente (sem barbearia fixa) */
  static async registrar(dados: DadosCadastroCliente,hashConfirmado?:string): Promise<RespostaAuthCliente> {
    const aceite = registrarAceiteDocumentos(dados.aceiteDocumentos, 'CADASTRO_CLIENTE');
    const email = dados.email.trim().toLowerCase();
    if (!email || !dados.nome.trim()) throw new ErroDeNegocio('Confira o nome e o e-mail.');
    const dataNascimento = normalizarDataNascimento(dados.dataNascimento);
    const senha = hashConfirmado ?? await bcrypt.hash(dados.senha, authConfig.saltRounds);
    // A chave composta permite vários NULLs. A leitura e ambas as gravações
    // precisam compartilhar a transação, inclusive em instâncias diferentes.
    const { usuario, cliente, isNovo } = await executarSerializavel(async tx => {
      const contas = await tx.$queryRaw<{ id: string; emailVerificado: boolean; clienteId: string | null; senha: string; emCurso: boolean }[]>(Prisma.sql`
        SELECT u.id, u."emailVerificado", c.id AS "clienteId", u.senha,
          (u."codigoExpiracao" > (NOW() AT TIME ZONE 'UTC')
            OR u."createdAt" > (NOW() AT TIME ZONE 'UTC') - INTERVAL '10 minutes') AS "emCurso"
        FROM usuarios u LEFT JOIN clientes c ON c."usuarioId" = u.id
        WHERE u.papel = 'CLIENTE' AND u."barbeariaId" IS NULL
          AND lower(btrim(u.email)) = ${email}
        LIMIT 2
      `);
      const anterior = contas[0];
      if (contas.length > 1 || anterior?.emailVerificado) {
        throw new ErroDeNegocio('Este email já está cadastrado. Entre ou recupere sua senha.', 409);
      }
      // Uma segunda tentativa durante a confirmação não pode substituir a
      // senha escolhida na primeira nem modificar os dados em trânsito.
      if (!hashConfirmado && anterior?.emCurso && anterior.clienteId) {
        if (!await bcrypt.compare(dados.senha, anterior.senha)) {
          throw new ErroDeNegocio('Cadastro em andamento. Use a senha escolhida no primeiro envio.', 409);
        }
        const usuario = await tx.usuario.findUniqueOrThrow({ where: { id: anterior.id } });
        return { usuario, cliente: { id: anterior.clienteId }, isNovo: false };
      }
      const dadosUsuario = { nome: dados.nome.trim(), email, senha, ...aceite,
        ...(hashConfirmado ? {emailVerificado:true, codigoExpiracao:null, codigoVerificacao:null} : {}) };
      const usuario = anterior
        ? await tx.usuario.update({ where: { id: anterior.id }, data: dadosUsuario })
        : await tx.usuario.create({ data: { ...dadosUsuario, papel: 'CLIENTE', barbeariaId: null } });
      const cliente = anterior?.clienteId
        ? await tx.cliente.update({
            where: { id: anterior.clienteId },
            data: { ...(dados.telefone ? { telefone: dados.telefone } : {}), dataNascimento },
          })
        : await tx.cliente.create({
            data: { usuarioId: usuario.id, barbeariaId: null, telefone: dados.telefone || null, dataNascimento },
          });
      return { usuario, cliente, isNovo: !anterior };
    }).catch((err: unknown) => {
      if (err instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2002'].includes(err.code)) {
        throw new ErroDeNegocio('Cadastro em andamento. Confira seu e-mail ou tente novamente.', 409);
      }
      throw err;
    });

    const payload: ClienteJWT = {
      clienteId: cliente.id,
      usuarioId: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
    };

    const token = jwt.sign(
      { ...payload },
      authConfig.secretCliente as jwt.Secret,
      { expiresIn: authConfig.expiresIn } as jwt.SignOptions
    );

    if (dados.barbeariaId) {
      try {
        await this.conectarBarbearia(cliente.id, dados.barbeariaId, dados.codigoIndicacao);
      } catch (e) {
        console.error('[Registro Cliente] Erro ao conectar barbearia via convite:', e);
      }
    }

    return { token, cliente: payload, isNovo };
  }

  /** Login do cliente */
  static async login(email: string, senha: string): Promise<RespostaAuthCliente> {
    const usuario = await prisma.usuario.findFirst({
      where: { email, papel: 'CLIENTE', barbeariaId: null },
      include: { cliente: true },
    });

    if (!usuario || !usuario.cliente) {
      throw new ErroDeNegocio('Email ou senha incorretos', 401);
    }

    if (!usuario.emailVerificado) {
      throw new Error('Email não verificado');
    }

    const senhaValida = await bcrypt.compare(senha, usuario.senha);
    if (!senhaValida) {
      throw new ErroDeNegocio('Email ou senha incorretos', 401);
    }

    const payload: ClienteJWT = {
      clienteId: usuario.cliente.id,
      usuarioId: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
    };

    const token = jwt.sign(
      { ...payload },
      authConfig.secretCliente as jwt.Secret,
      { expiresIn: authConfig.expiresIn } as jwt.SignOptions
    );

    return { token, cliente: payload };
  }

  /** Busca barbearias pelo nome */
  static async buscarBarbearias(nome: string) {
    return prisma.barbearia.findMany({
      where: {
        nome: { contains: nome, mode: 'insensitive' },
        ativo: true,
      },
      select: {
        id: true,
        nome: true,
        slug: true,
        logo: true,
        endereco: true,
        telefone: true,
      },
      take: 20,
    });
  }

  /** Busca barbearia por slug */
  static async buscarBarbeariaPorSlug(slug: string) {
    const barbearia = await prisma.barbearia.findUnique({
      where: { slug },
      select: {
        id: true,
        nome: true,
        slug: true,
        logo: true,
        endereco: true,
        telefone: true,
      },
    });
    if (!barbearia) throw new Error('Barbearia não encontrada');
    return barbearia;
  }

  /** Conecta cliente a uma barbearia (opcionalmente com código de indicação) */
  static async conectarBarbearia(clienteId: string, barbeariaId: string, codigoIndicacao?: string) {
    // Verifica se barbearia existe
    const barbearia = await prisma.barbearia.findUnique({ where: { id: barbeariaId } });
    if (!barbearia || !barbearia.ativo) {
      throw new Error('Barbearia não encontrada');
    }

    // Cria ou reativa sob transação serializável para respeitar o limite do plano.
    const resultadoConexao = await executarSerializavel(async (tx) => {
      const existente = await tx.clienteBarbearia.findUnique({
        where: { clienteId_barbeariaId: { clienteId, barbeariaId } },
      });
      if (existente?.ativo) return { conexao: existente, nova: false };

      await validarVagaCliente(tx, barbeariaId);
      if (existente) {
        const reativada = await tx.clienteBarbearia.update({
          where: { id: existente.id },
          data: { ativo: true, arquivadoEm: null, conectadoEm: new Date() },
        });
        return { conexao: reativada, nova: false };
      }

      const criada = await tx.clienteBarbearia.create({ data: { clienteId, barbeariaId } });
      return { conexao: criada, nova: true };
    });
    const conexao = resultadoConexao.conexao;
    if (!resultadoConexao.nova) return conexao;

    // Processamento pós-conexão: boas-vindas e indicação
    try {
      const config = await prisma.configuracaoFidelidade.findUnique({ where: { barbeariaId } });

      if (config && config.ativo) {
        // Pontos de boas-vindas para o novo cliente
        const pontosBoasVindas = (config as any).pontosBoasVindas as number ?? 0;
        if (pontosBoasVindas > 0) {
          try {
            await prisma.$transaction([
              (prisma as any).boasVindasConcedida.create({
                data: { clienteId, barbeariaId }
              }),
              prisma.pontoFidelidade.create({
                data: {
                  clienteId,
                  barbeariaId,
                  pontos: pontosBoasVindas,
                  descricao: 'Bem-vindo! Pontos de boas-vindas',
                },
              })
            ]);
          } catch (e: any) {
            if (e.code !== 'P2002') {
              console.error('[conectarBarbearia] Erro ao creditar boas-vindas:', e);
            }
          }
        }

        // Processa código de indicação
        if (codigoIndicacao) {
          const indicador = await prisma.cliente.findUnique({
            where: { codigoIndicacao },
          });

          // Não pode se auto-indicar
          if (indicador && indicador.id !== clienteId) {
            // Verifica agendamentos concluídos anteriores
            const concluidosAnteriores = await prisma.agendamento.count({
              where: {
                clienteId,
                barbeariaId,
                status: 'CONCLUIDO'
              }
            });

            if (concluidosAnteriores === 0) {
              const clienteAtual = await prisma.cliente.findUnique({
                where: { id: clienteId },
                include: { usuario: true }
              });

              let suspeitaFraude = false;
              if (clienteAtual?.telefone) {
                const mesmoTelefone = await (prisma as any).indicacao.findFirst({
                  where: { barbeariaId, indicado: { telefone: clienteAtual.telefone } }
                });
                if (mesmoTelefone) suspeitaFraude = true;
              }

              if (clienteAtual?.usuario?.email) {
                const mesmoEmail = await (prisma as any).indicacao.findFirst({
                  where: { barbeariaId, indicado: { usuario: { email: clienteAtual.usuario.email } } }
                });
                if (mesmoEmail) suspeitaFraude = true;
              }

              if (!suspeitaFraude) {
                // Verifica se o indicado já tem indicação nesta barbearia
                const indicacaoExistente = await (prisma as any).indicacao.findFirst({
                  where: { indicadoId: clienteId, barbeariaId },
                });

                if (!indicacaoExistente) {
                  await (prisma as any).indicacao.create({
                    data: {
                      barbeariaId,
                      indicadorId: indicador.id,
                      indicadoId: clienteId,
                      pontosAwardados: false,
                    },
                  });
                }
              }
            }
          }
        }
      }
    } catch (e) {
      console.error('[conectarBarbearia] Erro pós-conexão:', e);
      // Não bloqueia a conexão em caso de erro nos pontos
    }

    return conexao;
  }

  /** Retorna ou gera o código de indicação do cliente */
  static async meuCodigoIndicacao(clienteId: string): Promise<string> {
    const cliente = await prisma.cliente.findUnique({
      where: { id: clienteId },
      select: { codigoIndicacao: true },
    });

    if (cliente?.codigoIndicacao) {
      return cliente.codigoIndicacao;
    }

    // Gera código único de 8 caracteres alfanuméricos
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let codigo = '';
    let tentativas = 0;
    while (tentativas < 20) {
      codigo = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
      const existente = await prisma.cliente.findUnique({ where: { codigoIndicacao: codigo } });
      if (!existente) break;
      tentativas++;
    }

    await prisma.cliente.update({
      where: { id: clienteId },
      data: { codigoIndicacao: codigo },
    });

    return codigo;
  }

  /** Arquiva a conexão sem apagar conta ou histórico. */
  static async desconectarBarbearia(clienteId: string, barbeariaId: string) {
    return prisma.clienteBarbearia.updateMany({
      where: { clienteId, barbeariaId },
      data: { ativo: false, arquivadoEm: new Date() },
    });
  }

  /** Lista barbearias conectadas ao cliente */
  static async minhasBarbearias(clienteId: string) {
    const conexoes = await prisma.clienteBarbearia.findMany({
      where: { clienteId, ativo: true },
      include: {
        barbearia: {
          select: {
            id: true,
            nome: true,
            slug: true,
            logo: true,
            endereco: true,
            telefone: true,
            createdAt: true,
          },
        },
      },
      orderBy: { conectadoEm: 'desc' },
    });

    return conexoes.map((c) => ({
      ...c.barbearia,
      conectadoEm: c.conectadoEm,
    }));
  }

  /** Dados do perfil do cliente com estatísticas reais */
  static async perfil(clienteId: string) {
    const cliente = await prisma.cliente.findUnique({
      where: { id: clienteId },
      include: {
        usuario: {
          select: { id: true, nome: true, email: true, createdAt: true },
        },
      },
    });
    if (!cliente) throw new Error('Cliente não encontrado');

    // Calcula estatísticas reais a partir dos agendamentos
    const agendamentos = await prisma.agendamento.findMany({
      where: { clienteId },
      select: { status: true, valorCobrado: true },
    });

    const atendimentos = agendamentos.filter(a => a.status === 'CONCLUIDO').length;
    const faltas = agendamentos.filter(a => a.status === 'CANCELADO').length;
    const gastoTotal = agendamentos
      .filter(a => a.status === 'CONCLUIDO')
      .reduce((sum, a) => sum + Number(a.valorCobrado || 0), 0);

    return {
      ...cliente,
      stats: {
        atendimentos,
        faltas,
        gastoTotal,
        dataRegistro: cliente.usuario.createdAt.toISOString(),
      },
    };
  }

  /** Atualiza perfil do cliente */
  static async atualizarPerfil(clienteId: string, dados: { nome?: string; telefone?: string; dataNascimento?: string }) {
    const cliente = await prisma.cliente.findUnique({
      where: { id: clienteId },
    });
    if (!cliente) throw new Error('Cliente não encontrado');

    if (dados.nome) {
      await prisma.usuario.update({
        where: { id: cliente.usuarioId },
        data: { nome: dados.nome },
      });
    }

    if (dados.telefone !== undefined || dados.dataNascimento !== undefined) {
      await prisma.cliente.update({
        where: { id: clienteId },
        data: {
          ...(dados.telefone !== undefined ? { telefone: dados.telefone } : {}),
          ...(dados.dataNascimento !== undefined
            ? { dataNascimento: normalizarDataNascimento(dados.dataNascimento) }
            : {}),
        },
      });
    }

    return this.perfil(clienteId);
  }

  /** Campanhas são opcionais; avisos necessários de conta/agendamento não usam estas opções. */
  static async preferenciasPromocionais(clienteId: string) {
    const [preferencias, conexoes] = await Promise.all([
      prisma.preferenciaPromocional.findMany({
        where: { clienteId },
        orderBy: { chaveOrigem: 'asc' },
      }),
      prisma.clienteBarbearia.findMany({
        where: { clienteId, ativo: true },
        select: { barbeariaId: true, barbearia: { select: { nome: true } } },
      }),
    ]);

    const porChave = new Map(preferencias.map((preferencia) => [preferencia.chaveOrigem, preferencia]));
    const padrao = (chaveOrigem: string, origem: 'VALEN' | 'BARBEARIA', barbeariaId: string | null, nome: string) => {
      const preferencia = porChave.get(chaveOrigem);
      return {
        origem,
        barbeariaId,
        nome,
        emailHabilitado: preferencia?.emailHabilitado ?? false,
        emailAlteradoEm: preferencia?.emailAlteradoEm ?? null,
        inAppHabilitado: preferencia?.inAppHabilitado ?? false,
        inAppAlteradoEm: preferencia?.inAppAlteradoEm ?? null,
      };
    };

    return [
      padrao('VALEN', 'VALEN', null, 'Valen Barber'),
      ...conexoes
        .filter((conexao): conexao is typeof conexao & { barbeariaId: string } => Boolean(conexao.barbeariaId))
        .map((conexao) => padrao(
          this.chaveOrigemPromocional('BARBEARIA', conexao.barbeariaId),
          'BARBEARIA',
          conexao.barbeariaId,
          conexao.barbearia?.nome || 'Barbearia',
        )),
    ];
  }

  static async atualizarPreferenciaPromocional(clienteId: string, dados: {
    origem: 'VALEN' | 'BARBEARIA';
    barbeariaId?: string;
    canal: 'EMAIL' | 'IN_APP';
    habilitado: boolean;
  }) {
    if (!['VALEN', 'BARBEARIA'].includes(dados.origem)) {
      throw new ErroDeNegocio('Origem promocional inválida', 400);
    }
    if (!['EMAIL', 'IN_APP'].includes(dados.canal) || typeof dados.habilitado !== 'boolean') {
      throw new ErroDeNegocio('Preferência promocional inválida', 400);
    }

    if (dados.habilitado) {
      const cliente = await prisma.cliente.findUnique({
        where: { id: clienteId },
        select: { dataNascimento: true },
      });
      const idade = calcularIdade(cliente?.dataNascimento);
      if (idade === null || idade < 18) {
        throw new ErroDeNegocio('Campanhas promocionais exigem data de nascimento informada e idade mínima de 18 anos', 403);
      }
    }

    const barbeariaId = dados.origem === 'BARBEARIA' ? dados.barbeariaId : undefined;
    const chaveOrigem = this.chaveOrigemPromocional(dados.origem, barbeariaId);
    if (barbeariaId) {
      const conexao = await prisma.clienteBarbearia.findFirst({
        where: { clienteId, barbeariaId, ativo: true },
        select: { id: true },
      });
      if (!conexao) throw new ErroDeNegocio('Cliente não está conectado a esta barbearia', 403);
    }

    const agora = new Date();
    const alteracao = dados.canal === 'EMAIL'
      ? { emailHabilitado: dados.habilitado, emailAlteradoEm: agora }
      : { inAppHabilitado: dados.habilitado, inAppAlteradoEm: agora };

    return prisma.preferenciaPromocional.upsert({
      where: { clienteId_chaveOrigem: { clienteId, chaveOrigem } },
      create: {
        clienteId,
        origem: dados.origem,
        chaveOrigem,
        barbeariaId: barbeariaId || null,
        ...alteracao,
      },
      update: alteracao,
    });
  }

  /** Agendamentos do cliente em uma barbearia */
  static async agendamentos(clienteId: string, barbeariaId: string) {
    return prisma.agendamento.findMany({
      where: { clienteId, barbeariaId },
      include: {
        barbeiro: { include: { usuario: { select: { nome: true } } } },
        servico: { select: { nome: true, preco: true, duracaoMinutos: true } },
      },
      orderBy: { dataHora: 'desc' },
    });
  }

  /** Serviços de uma barbearia */
  static async servicos(barbeariaId: string) {
    return prisma.servico.findMany({
      where: { barbeariaId, ativo: true },
      orderBy: { nome: 'asc' },
    });
  }

  /** Barbeiros de uma barbearia */
  static async barbeiros(barbeariaId: string) {
    return prisma.barbeiro.findMany({
      where: { barbeariaId, ativo: true },
      include: { usuario: { select: { nome: true } } },
    });
  }

  /** Horários disponíveis */
  static async horariosDisponiveis(barbeariaId: string, barbeiroId: string, data: string, servicosParam: string, clienteId?: string) {
    const ids = servicosParam.split(',').map(id => id.trim()).filter(Boolean);
    if (ids.length === 0) throw new Error('Serviço não informado');

    const servicos = await prisma.servico.findMany({
      where: { id: { in: ids } }
    });
    if (servicos.length !== ids.length) throw new Error('Um ou mais serviços não foram encontrados');

    const duracaoTotal = servicos.reduce((acc, s) => acc + s.duracaoMinutos, 0);

    const barbearia = await prisma.barbearia.findUnique({ where: { id: barbeariaId } });
    if (!barbearia) throw new Error('Barbearia não encontrada');

    const inicio = inicioDiaBrasilia(data);
    const fim = fimDiaBrasilia(data);

    const agendamentos = await prisma.agendamento.findMany({
      where: {
        barbeiroId,
        barbeariaId,
        dataHora: { gte: inicio, lte: fim },
        status: { not: 'CANCELADO' },
      },
      include: { servico: { select: { duracaoMinutos: true } } },
      orderBy: { dataHora: 'asc' },
    });

    const bloqueios = await prisma.bloqueioAgenda.findMany({
      where: {
        barbeiroId,
        dataInicio: { lte: fim },
        dataFim: { gte: inicio },
      }
    });
    
    let agendamentosCliente: any[] = [];
    if (clienteId) {
      agendamentosCliente = await prisma.agendamento.findMany({
        where: {
          clienteId,
          status: { in: ['AGUARDANDO', 'CONFIRMADO', 'CONCLUIDO'] },
          dataHora: { gte: inicio, lte: fim },
        },
        include: { servico: true }
      });
      agendamentosCliente = await injetarDuracaoTotalServicos(agendamentosCliente);
    }

    const configDia = await HorariosUtil.getConfigDia(barbeariaId, data, barbeiroId);
    
    const slotsInfo = HorariosUtil.gerarSlotsDisponiveis({
      dataStr: data,
      configDia,
      duracaoMinutos: duracaoTotal,
      agendamentos,
      bloqueios,
      agendamentosCliente
    });

    return slotsInfo.map(s => ({
      horario: s.horario,
      disponivel: s.disponivel,
      ocupado: s.ocupado,
    }));
  }

  /** Cria agendamento pelo cliente */
  static async agendar(clienteId: string, barbeariaId: string, dados: {
    barbeiroId: string;
    servicosIds: string[];
    data: string;
    hora: string;
    observacoes?: string;
  }) {
    if (!dados.servicosIds || dados.servicosIds.length === 0) {
      throw new Error('Serviço não informado');
    }

    const { AgendamentoService } = require('./agendamento.service');

    return AgendamentoService.criar({
      barbeariaId,
      clienteId,
      barbeiroId: dados.barbeiroId,
      servicoId: dados.servicosIds[0],
      servicosIds: dados.servicosIds,
      dataHora: `${dados.data}T${dados.hora}:00`,
      valorCobrado: 0, 
      observacoes: dados.observacoes,
      origem: 'APP_CLIENTE',
    });
  }

  /** Fidelidade do cliente em uma barbearia */
  static async fidelidade(clienteId: string, barbeariaId: string) {
    const pontosAgregados = await prisma.pontoFidelidade.groupBy({
      by: ['pontos'], _sum: { pontos: true },
      where: { clienteId, barbeariaId },
    });

    const resgatesAgregados = await prisma.resgateRecompensa.aggregate({
      _sum: { pontosUsados: true },
      where: { clienteId, barbeariaId, status: { in: ['PENDENTE', 'CONFIRMADO'] } },
    });

    const totalGanhos = pontosAgregados.reduce((s, p) => s + Math.max(0, p._sum.pontos ?? 0), 0);
    const totalUsados = (resgatesAgregados._sum.pontosUsados || 0)
      + pontosAgregados.reduce((s, p) => s + Math.max(0, -(p._sum.pontos ?? 0)), 0);
    const saldo = totalGanhos - totalUsados;

    const config = await prisma.configuracaoFidelidade.findUnique({
      where: { barbeariaId }
    });

    const recompensas = await prisma.recompensa.findMany({
      where: { barbeariaId, ativo: true },
      include: { servico: { select: { nome: true } } },
      orderBy: { pontosNecessarios: 'asc' }
    });

    const pontos = await prisma.pontoFidelidade.findMany({
      where: { clienteId, barbeariaId },
      orderBy: { data: 'desc' },
      take: 20
    });

    const resgates = await prisma.resgateRecompensa.findMany({
      where: { clienteId, barbeariaId },
      include: { recompensa: true },
      orderBy: { createdAt: 'desc' },
      take: 20
    });

    // Merge history
    const historico = [
      ...pontos.map(p => ({
        id: p.id,
        tipo: tipoMovimentoPontos(p.pontos),
        pontos: p.pontos,
        descricao: p.descricao,
        data: p.data,
      })),
      ...resgates.map(r => ({
        id: r.id,
        tipo: 'RESGATE',
        status: (r as any).status,
        pontos: -r.pontosUsados,
        descricao: `Resgate: ${r.recompensa.nome}`,
        data: r.createdAt,
      }))
    ].sort((a, b) => b.data.getTime() - a.data.getTime()).slice(0, 30);

    return {
      saldo,
      totalGanhos,
      totalUsados,
      config: config ? { ...config, pontosParaIndicado: (config as any).pontosParaIndicado ?? 0 } : { ativo: false },
      recompensas,
      historico,
    };
  }

  static async resgatarRecompensa(clienteId: string, barbeariaId: string, recompensaId: string) {
    const config = await prisma.configuracaoFidelidade.findUnique({ where: { barbeariaId } });
    if (!config?.ativo) {
      throw new Error('Programa de fidelidade inativo nesta barbearia.');
    }

    const recompensa = await prisma.recompensa.findUnique({ where: { id: recompensaId } });
    if (!recompensa || recompensa.barbeariaId !== barbeariaId || !recompensa.ativo) {
      throw new Error('Recompensa não encontrada ou inativa.');
    }

    let tentativas = 0;
    while (tentativas <= 2) {
      try {
        const resgate = await prisma.$transaction(async (tx) => {
          const pontosAgregados = await tx.pontoFidelidade.aggregate({
            _sum: { pontos: true },
            where: { clienteId, barbeariaId },
          });

          const resgatesAgregados = await tx.resgateRecompensa.aggregate({
            _sum: { pontosUsados: true },
            where: { clienteId, barbeariaId, status: { in: ['PENDENTE', 'CONFIRMADO'] } },
          });

          const saldo = (pontosAgregados._sum.pontos || 0) - (resgatesAgregados._sum.pontosUsados || 0);

          if (saldo < recompensa.pontosNecessarios) {
            throw new Error('Saldo de pontos insuficiente para esta recompensa.');
          }

          // Cria o resgate
          return await tx.resgateRecompensa.create({
            data: {
              clienteId,
              recompensaId,
              barbeariaId,
              pontosUsados: recompensa.pontosNecessarios,
              status: 'PENDENTE',
            },
          });
        }, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });

        return resgate;
      } catch (e: any) {
        if (e.code === 'P2034' && tentativas < 2) {
          tentativas++;
          continue;
        }
        throw e;
      }
    }
  }
}
