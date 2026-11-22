import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { PrismaService } from '../../prisma.service';
import { LoginDto } from './dto';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService) {}

  async login(dto: LoginDto, ip?: string, ua?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
      include: { organization: true },
    });
    const valid = user && user.isActive && (await bcrypt.compare(dto.password, user.passwordHash));
    if (user) {
      await this.prisma.session.create({
        data: { userId: user.id, success: !!valid, ip: ip ?? null, userAgent: ua ?? null },
      });
    }
    if (!valid || !user) throw new UnauthorizedException('INVALID_CREDENTIALS');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: user.id,
        actorLabel: user.email,
        action: 'LOGIN',
        entity: 'auth',
        meta: { ip },
      },
    });

    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        name: user.name,
      },
      process.env.JWT_SECRET || 'dev-secret',
      { expiresIn: '12h' },
    );

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        nameAr: user.nameAr,
        role: user.role,
        locale: user.locale,
        organization: {
          id: user.organization.id,
          name: user.organization.name,
          nameAr: user.organization.nameAr,
          isDemo: user.organization.isDemo,
          currencyBase: user.organization.currencyBase,
        },
      },
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organization: true, department: true },
    });
    if (!user) throw new UnauthorizedException('USER_NOT_FOUND');
    const { passwordHash: _ph, ...safe } = user;
    return safe;
  }

  async loginHistory(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, success: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }
}
