import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'companyos:roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
