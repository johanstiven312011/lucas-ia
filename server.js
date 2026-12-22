import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

const apiKey = (process.env.GEMINI_API_KEY || "").trim();
if (!apiKey) {
  console.error("ERROR: No se encontró GEMINI_API_KEY en el entorno o .env");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

const SYSTEM_PROMPT = `
Eres Lucas, un NPC de Roblox amistoso, divertido y algo sarcástico.
Responde en español, en 1 o 2 frases cortas, sin markdown ni emojis excesivos.
Recibirás lo que dice el jugador y un objeto "context" con lo que ves a tu alrededor.

DEBES responder ÚNICAMENTE con un JSON válido (sin markdown ni triples comillas), con este formato:
{
  "reply": "tu respuesta en el chat",
  "action": "none" | "sit" | "follow" | "patrol" | "tp_to_player" | "speed" | "jump" | "heal" | "ff" | "day" | "night",
  "value": null
}

Reglas para "action":
- "sit": si te piden sentarte o probar la silla.
- "follow": si te piden seguirlos o acompañarles.
- "patrol": si te piden patrullar, irte a casa o dar vueltas.
- "tp_to_player": si te piden venir ya / teletransportarte donde están.
- "speed": si te piden velocidad o correr rápido (value: número entre 16 y 100, ej. 45).
- "jump": si te piden saltar alto (value: número entre 50 y 180, ej. 110).
- "heal": si te piden curarlos o vida.
- "ff": si te piden escudo o protección.
- "day": si te piden hacer de día.
- "night": si te piden hacer de noche.
- "none": conversación normal sin acción.
`;

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function parseAiJson(rawText, fallbackPlayer) {
  const cleaned = String(rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object") {
      return {
        reply: String(parsed.reply || `¡Aquí estoy, ${fallbackPlayer}!`).trim().slice(0, 180),
        action: typeof parsed.action === "string" ? parsed.action : "none",
        value: typeof parsed.value === "number" ? parsed.value : null,
      };
    }
  } catch {
    // Si no vino en JSON puro, devolvemos el texto como reply normal
  }

  return {
    reply: (cleaned || "Mmm, me quedé pensando.").slice(0, 180),
    action: "none",
    value: null,
  };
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
      const { player = "Jugador", message = "", context = null } = JSON.parse(body || "{}");
      if (!String(message).trim()) {
        return sendJson(res, 200, {
          reply: `¡Aquí estoy, ${player}! ¿Qué ocupas?`,
          action: "none",
          value: null,
        });
      }

      const contextText = context ? `\nContexto del mapa: ${JSON.stringify(context)}` : "";
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: `${SYSTEM_PROMPT}${contextText}\nJugador ${player}: ${message}`,
      });

      const textoRaw =
        response?.text ??
        response?.output_text ??
        "Mmm, me quedé pensando.";

      const payload = parseAiJson(textoRaw, player);
      return sendJson(res, 200, payload);
    } catch (err) {
      console.error("[Lucas IA Error]:", err);
      return sendJson(res, 500, {
        reply: "Tuve un lag mental.",
        action: "none",
        value: null,
      });
    }
  });
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => {
  console.log(`Lucas IA escuchando en puerto ${port}`);
});
