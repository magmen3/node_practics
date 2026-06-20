const express = require("express");
const http = require("http");
const fs = require("fs");
const crypto = require("crypto");
const { WebSocketServer, WebSocket } = require("ws");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static("public"));

const keywords = JSON.parse(
  fs.readFileSync("./keywords.json", "utf8")
);

const clients = new Map();

const wss = new WebSocketServer({
  server
});

wss.on("connection", (ws) => {

  const clientId = crypto.randomUUID();

  clients.set(clientId, ws);

  ws.send(
    JSON.stringify({
      type: "connected",
      clientId
    })
  );

  ws.on("close", () => {
    clients.delete(clientId);
  });

  ws.on("error", console.error);
});

app.get("/api/urls", (req, res) => {

  const keyword = req.query.keyword?.trim();

  if (!keyword) {
    return res.status(400).json({
      error: "Keyword is required"
    });
  }

  const urls =
    keywords[keyword.toLowerCase()];

  if (!urls) {
    return res.status(404).json({
      error: "Keyword not found"
    });
  }

  res.json(urls);
});

app.post("/api/download", async (req, res) => {

  const { url, clientId } = req.body;

  if (!url) {
    return res.status(400).json({
      error: "URL is required"
    });
  }

  if (!clientId) {
    return res.status(400).json({
      error: "Client ID is required"
    });
  }

  const ws = clients.get(clientId);

  if (!ws) {
    return res.status(404).json({
      error: "Client not connected"
    });
  }

  try {

    const response =
      await fetch(url);

    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status}`
      );
    }

    const totalBytes = Number(
      response.headers.get(
        "content-length"
      ) || 0
    );

    const reader =
      response.body.getReader();

    let downloadedBytes = 0;
    let content = "";

    const MAX_SIZE =
      5 * 1024 * 1024;

    while (true) {

      const {
        done,
        value
      } = await reader.read();

      if (done) break;

      downloadedBytes += value.length;

      if (
        downloadedBytes >
        MAX_SIZE
      ) {
        throw new Error(
          "Content exceeds 5MB limit"
        );
      }

      content +=
        Buffer.from(value)
          .toString();

      const percent =
        totalBytes
          ? Math.round(
              downloadedBytes /
                totalBytes *
                100
            )
          : 0;

      if (
        ws.readyState ===
        WebSocket.OPEN
      ) {
        ws.send(
          JSON.stringify({
            type: "progress",
            totalBytes,
            downloadedBytes,
            percent
          })
        );
      }
    }

    if (
      ws.readyState ===
      WebSocket.OPEN
    ) {
      ws.send(
        JSON.stringify({
          type: "complete",
          size: downloadedBytes
        })
      );
    }

    res.json({
      success: true,
      size: downloadedBytes,
      content
    });

  } catch (error) {

    if (
      ws.readyState ===
      WebSocket.OPEN
    ) {
      ws.send(
        JSON.stringify({
          type: "error",
          message: error.message
        })
      );
    }

    res.status(500).json({
      error: error.message
    });
  }
});

server.listen(PORT, () => {
  console.log(
    `Server running on port ${PORT}`
  );
});