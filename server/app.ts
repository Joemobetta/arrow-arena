// Builds the Colyseus game server (room + HTTP routes + static client).
import path from "node:path";
import fs from "node:fs";
import express from "express";
import { createEndpoint, createRouter, defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ArenaRoom } from "./rooms/ArenaRoom";

const CLIENT_PREFIXES = ["/matchmake", "/rooms", "/health", "/assets", "/fonts"];

export function createGameServer(options: { distDir?: string } = {}) {
  const distDir = options.distDir ?? path.resolve(process.cwd(), "dist");
  const indexFile = path.join(distDir, "index.html");

  const server = defineServer({
    transport: new WebSocketTransport({}),
    rooms: {
      // Online public arena (joinOrCreate) plus fresh per-match rooms for story, PvE and custom.
      arena: defineRoom(ArenaRoom),
      story: defineRoom(ArenaRoom),
      pve: defineRoom(ArenaRoom),
      custom: defineRoom(ArenaRoom),
    },
    express: (app) => {
      // Serve the built Vite client when it exists (production / preview).
      app.use(express.static(distDir, { index: "index.html", maxAge: 0 }));

      // Single page fallback. Never swallow Colyseus or asset routes.
      app.use((req, res, next) => {
        if (req.method !== "GET") return next();
        for (const prefix of CLIENT_PREFIXES) {
          if (req.path.startsWith(prefix)) return next();
        }
        if (fs.existsSync(indexFile)) {
          res.setHeader("Cache-Control", "no-cache");
          res.sendFile(indexFile);
        } else {
          res
            .status(200)
            .type("text/plain")
            .send("Arrow Arena game server is running. Start the web client with `npm run dev`, or run `npm run build` first.");
        }
      });
    },
    routes: createRouter({
      health: createEndpoint("/health", { method: "GET" }, async (ctx) => {
        return ctx.json({ ok: true, service: "arrow-arena", time: Date.now() });
      }),
    }),
  });

  return server;
}
