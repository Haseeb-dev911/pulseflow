"use client";

import { io, type Socket } from "socket.io-client";
import { API_BASE_URL } from "./api-client";

let socketInstance: Socket | null = null;
let hasLoggedConnectWarning = false;

function resolveSocketOrigin(): string {
  // Strip trailing /api/v1 (or /api) from NEXT_PUBLIC_API_URL to get server origin
  const stripped = API_BASE_URL.replace(/\/api(?:\/v\d+)?\/?$/i, "");
  if (stripped) return stripped;
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return "http://localhost:5000";
}

export function getSocketClient(): Socket {
  if (!socketInstance) {
    socketInstance = io(resolveSocketOrigin(), {
      withCredentials: true,
      transports: ["polling", "websocket"],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
    });

    socketInstance.on("connect", () => {
      hasLoggedConnectWarning = false;
    });

    socketInstance.on("connect_error", (err) => {
      if (!hasLoggedConnectWarning) {
        hasLoggedConnectWarning = true;
        console.warn(
          `[Socket] Unable to connect to ${resolveSocketOrigin()}: ${err.message}`
        );
      }
    });
  } else if (!socketInstance.connected) {
    socketInstance.connect();
  }

  return socketInstance;
}

export function disconnectSocketClient(): void {
  if (!socketInstance) return;
  socketInstance.disconnect();
  socketInstance = null;
  hasLoggedConnectWarning = false;
}
