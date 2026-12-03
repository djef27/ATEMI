import net from 'node:net';

/**
 * Refuse to start a second dev server on the same port.
 *
 * Two `next dev` instances writing to `.next` at once corrupt the webpack
 * manifest (missing vendor chunks) and make compilation extremely slow.
 */
const port = Number(process.env.PORT ?? 3000);

const server = net.createServer();

server.once('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} is already in use. Stop the running dev server before starting another one, or use a different PORT.`
    );
    process.exit(1);
  }
  console.error(error);
  process.exit(1);
});

server.once('listening', () => {
  server.close(() => process.exit(0));
});

server.listen(port);
