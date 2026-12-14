// 同时启动模拟 Claude API 和 `vite --mode mock`，Ctrl+C 一起退出
import { spawn } from 'node:child_process';

const mock = spawn(process.execPath, [new URL('./mock-claude.mjs', import.meta.url).pathname], { stdio: 'inherit' });
const vite = spawn('vite', ['--mode', 'mock', ...process.argv.slice(2)], { stdio: 'inherit', shell: process.platform === 'win32' });
const stop = () => { mock.kill(); vite.kill(); };
vite.on('exit', code => { mock.kill(); process.exit(code ?? 0); });
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
