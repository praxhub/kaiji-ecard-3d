import { spawn } from 'node:child_process';

const children = [];

function launch(command, args, label) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    env: { ...process.env, PORT: process.env.PORT ?? '3001', CLIENT_PORT: process.env.CLIENT_PORT ?? '5173' },
  });
  child.on('exit', (code, signal) => {
    if (signal) return;
    if (code !== 0) {
      console.error(`[${label}] exited with code ${code}`);
      shutdown(code ?? 1);
    }
  });
  children.push(child);
}

function shutdown(exitCode = 0) {
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

launch('npx', ['tsx', 'watch', 'src/server/main.ts'], 'lan-server');
launch('npx', ['vite', '--host', '--port', '5173'], 'vite');
