import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

const apiKey = (process.env.GEMINI_API_KEY || "").trim();
if (!apiKey) {
  console.error("ERROR: No se encontró GEMINI_API_KEY en C:\\lucas-ia\\.env");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

const SYSTEM_PROMPT = `
Eres Lucas, un NPC de Roblox amistoso y algo sarcástico.
Responde en español, en 1 o 2 frases cortas, sin markdown ni emojis excesivos.
`;

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

const server = http.createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/npc") {
    return sendJson(res, 404, { error: "Not found" });
  }

  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 1e6) req.destroy();
  });

  req.on("end", async () => {
    try {
      const { player = "Jugador", message = "" } = JSON.parse(body || "{}");
      if (!String(message).trim()) {
        return sendJson(res, 200, { reply: `¡Aquí estoy, ${player}! ¿Qué ocupas?` });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: `${SYSTEM_PROMPT}\nJugador ${player}: ${message}`,
      });

      const textoRaw =
        response?.text ??
        response?.output_text ??
        "Mmm, me quedé pensando.";

      const reply = String(textoRaw).trim().slice(0, 180);
      return sendJson(res, 200, { reply });
    } catch (err) {
      console.error("[Lucas IA Error]:", err);
      return sendJson(res, 500, { reply: "Tuve un lag mental." });
    }
  });
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => {
  console.log(`Lucas IA escuchando en puerto ${port}`);
});