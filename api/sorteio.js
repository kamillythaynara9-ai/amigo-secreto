// GET /api/sorteio?id=familia (ou ?s=<sal do link>): nomes e quem já está travado. Nunca manda resultados.
const L = require("./_lib");
module.exports = async (req, res) => {
  const [id, d] = L.acha(req.query.id, req.query.s);
  if (!d) return L.json(res, 404, { erro: "nao-encontrado" });
  if (!L.temBanco()) return L.json(res, 503, { erro: "sem-banco" });
  try {
    const st = await L.situacao(id, d);
    L.json(res, 200, { id, v: d.v, t: d.t, d: d.d, val: d.val, pessoas: d.p.map((p, i) => ({ nome: p[0], resp: p[2] || "", travado: L.bloqueado(st[i]) })) });
  } catch (e) { L.json(res, 503, { erro: "banco" }); }
};
