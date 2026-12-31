// Puts the built game where the iPhone app takes it from (ios/www).
import { cpSync, rmSync, existsSync } from 'node:fs';
if (!existsSync('dist/index.html')) throw new Error('build first');
rmSync('ios/www', { recursive: true, force: true }); cpSync('dist', 'ios/www', { recursive: true });
console.log('ios/www is ready');
