import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { UserService } from '../user/user.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UserService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(email: string, username: string, password: string) {
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await this.usersService.create({ email, username, password: hashedPassword });
    await this.usersService.updateLastLogin(user.id);
    const payload = { email, sub: user.id };
    return this.generateTokenResponse(payload, user.role);
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) throw new UnauthorizedException('User not found');
    const isPasswordValid = await bcrypt.compare(password, user.password || '');
    if (!isPasswordValid) throw new UnauthorizedException('Invalid password');
    
    await this.usersService.updateLastLogin(user.id);
    const payload = { email: user.email, sub: user.id };
    return this.generateTokenResponse(payload, user.role);
  }

  async getCurrentUser(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException('User not found');
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName || user.username,
    };
  }

  private generateTokenResponse(payload: { email: string; sub: string }, userRole?: string) {
    return {
      access_token: this.jwtService.sign(payload),
      expires_in: this.configService.get('JWT_EXPIRES_IN', '7d'),
      user: {
        id: payload.sub,
        email: payload.email,
        ...(userRole && { role: userRole }),
      },
    };
  }
}
