// Funções compartilhadas pelas rotas /api.
// O servidor guarda só o que já estava no link (resultados trancados com o celular de cada um)
// e o controle de quem já viu. Nunca guarda o resultado aberto.
const { webcrypto: crypto, createHash, timingSafeEqual } = require("crypto");
const SORTEIOS = require("./_sorteios.json");
const ITER = 150000;
const LIBERAR_SEG = 5 * 60;
const MAX_ERROS = 20;

const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const temBanco = () => !!(URL && TOKEN);

async function redis(cmds) {
  const r = await fetch(URL + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error("banco " + r.status);
  return (await r.json()).map(x => x.result);
}

function acha(id, s) {
  if (id && SORTEIOS[id]) return [id, SORTEIOS[id]];
  if (s) for (const [k, d] of Object.entries(SORTEIOS)) if (d.s === s) return [k, d];
  return [null, null];
}

const k = (id, tipo, i) => `as:${id}:${tipo}:${i}`;

// situação de cada pessoa: viu, liberado (segundos restantes), erros
async function situacao(id, d) {
  const n = d.p.length, cmds = [];
  for (let i = 0; i < n; i++) cmds.push(["GET", k(id, "viu", i)], ["TTL", k(id, "lib", i)], ["GET", k(id, "erro", i)]);
  const r = await redis(cmds);
  return d.p.map((p, i) => ({
    viu: r[i * 3] === "1",
    liberado: r[i * 3 + 1] > 0 ? r[i * 3 + 1] : 0,
    erros: +(r[i * 3 + 2] || 0),
  }));
}
const bloqueado = s => (s.viu && !s.liberado) || s.erros >= MAX_ERROS;

const b64 = s => Buffer.from(s, "base64url");
async function abre(d, i, phone) {
  const key8 = String(phone || "").replace(/\D/g, "").slice(-8);
  if (key8.length < 8) return null;
  const salt = b64(d.s), extra = d.v === 1 ? [i & 255] : [i & 255, i >> 8];
  const s = new Uint8Array(salt.length + extra.length); s.set(salt); s.set(extra, salt.length);
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(key8), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: s, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const blob = b64(d.p[i][1]);
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: blob.subarray(0, 12) }, key, blob.subarray(12))); }
  catch { return null; }
}

function senhaOk(d, senha) {
  if (!d.senha || typeof senha !== "string") return false;
  const h = createHash("sha256").update(d.senha.sal + senha.trim().toLowerCase()).digest();
  const e = Buffer.from(d.senha.hash, "hex");
  return h.length === e.length && timingSafeEqual(h, e);
}

function corpo(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try { return JSON.parse(req.body || "{}"); } catch { return {}; }
}
function json(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}

module.exports = { redis, acha, situacao, bloqueado, abre, senhaOk, corpo, json, temBanco, k, LIBERAR_SEG, MAX_ERROS };
