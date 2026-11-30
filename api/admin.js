// POST /api/admin {id, senha, acao, i}: painel da organizadora.
// acao: "ver" (lista), "liberar" (5 minutos), "travar" (marca como já viu), "zerar" (volta a não ter visto)
const L = require("./_lib");
module.exports = async (req, res) => {
  if (req.method !== "POST") return L.json(res, 405, { erro: "metodo" });
  const { id: qid, senha, acao, i } = L.corpo(req);
  const [id, d] = L.acha(qid || "familia");
  if (!d) return L.json(res, 404, { erro: "nao-encontrado" });
  if (!L.senhaOk(d, senha)) { await new Promise(r => setTimeout(r, 800)); return L.json(res, 401, { erro: "senha" }); }
  if (!L.temBanco()) return L.json(res, 503, { erro: "sem-banco" });
  try {
    if (acao !== "ver") {
      if (!Number.isInteger(i) || i < 0 || i >= d.p.length) return L.json(res, 400, { erro: "pessoa" });
      const cmds = {
        liberar: [["SET", L.k(id, "lib", i), "1", "EX", L.LIBERAR_SEG], ["DEL", L.k(id, "erro", i)]],
        travar: [["SET", L.k(id, "viu", i), "1"], ["DEL", L.k(id, "lib", i)], ["DEL", L.k(id, "erro", i)]],
        zerar: [["DEL", L.k(id, "viu", i)], ["DEL", L.k(id, "lib", i)], ["DEL", L.k(id, "erro", i)]],
      }[acao];
      if (!cmds) return L.json(res, 400, { erro: "acao" });
      await L.redis(cmds);
    }
    const st = await L.situacao(id, d);
    L.json(res, 200, { id, t: d.t, pessoas: d.p.map((p, j) => ({ i: j, nome: p[0], resp: p[2] || "", ...st[j], travado: L.bloqueado(st[j]) })) });
  } catch (e) { L.json(res, 503, { erro: "banco" }); }
};
