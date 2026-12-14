// Controller de autenticação
import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import { CadastroPendente } from '../services/cadastroPendente.service';

export class AuthController {
  /** POST /auth/login */
  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = req.body.email?.trim().toLowerCase();
      const senha = req.body.senha;

      if (!email || !senha) {
        res.status(400).json({ erro: 'Email e senha são obrigatórios' });
        return;
      }

      // Portal admin: papel é fixado no servidor, nunca vem do cliente
      const resultado = await AuthService.login({ email, senha, papel: 'ADMIN' });
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  }

  /** POST /auth/register */
  static async registrar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await CadastroPendente.iniciar('ADMIN', req.body);
      // Compatibilidade com versões instaladas que esperam o identificador antigo.
      res.status(202).json({ cadastroId: id, usuario: {id} });
    } catch (error) {
      next(error);
    }
  }
}
