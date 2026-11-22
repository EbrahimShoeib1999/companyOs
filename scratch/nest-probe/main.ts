import 'reflect-metadata';
import { Injectable, Module, Controller, Get } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

@Injectable()
class CatService {
  meow() { return 'meow-di-works'; }
}

@Controller()
class CatController {
  constructor(private readonly svc: CatService) {}
  @Get('/ping') ping() { return this.svc.meow(); }
}

@Module({ controllers: [CatController], providers: [CatService] })
class AppModule {}

async function main() {
  const app = await NestFactory.create(AppModule);
  await app.listen(4599, '127.0.0.1');
  console.log('PROBE_UP');
}
main();
