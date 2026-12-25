import { defineConfig } from "vite";

const SERVER_PORT = Number(process.env.GAME_SERVER_PORT || 2567);
const target = `http://127.0.0.1:${SERVER_PORT}`;

export default defineConfig({
  server: {
    host: "0.0.0.0",
    port: Number(process.env.WEB_PORT || 5173),
    proxy: {
      // Colyseus matchmaking, room listing and the room WebSocket all go to the game server.
      "/matchmake": { target, changeOrigin: true, ws: true },
      "/rooms": { target, changeOrigin: true },
      "/health": { target, changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
    target: "es2022",
    sourcemap: false,
  },
});
