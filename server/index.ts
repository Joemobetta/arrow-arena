import { createGameServer } from "./app";

const port = Number(process.env.PORT || process.env.GAME_SERVER_PORT || 2567);
const host = process.env.HOST || "0.0.0.0";

const server = createGameServer();

server
  .listen(port, host)
  .then(() => {
    console.log(`Arrow Arena server listening on http://${host}:${port}`);
  })
  .catch((err) => {
    console.error("Arrow Arena server failed to start", err);
    process.exit(1);
  });
