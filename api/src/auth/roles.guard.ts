import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';

import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()]
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      return false;
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      return true;
    }

    // ADMIN has access to every module except SUPER_ADMIN-only endpoints
    // (the System Config controller), which are restricted to SUPER_ADMIN alone.
    if (user.role === UserRole.ADMIN) {
      const superAdminOnly =
        requiredRoles.length === 1 && requiredRoles[0] === UserRole.SUPER_ADMIN;
      return !superAdminOnly;
    }

    return requiredRoles.includes(user.role);
  }
}
