// POST /api/abrir {id, i, celular}: confere o celular e, se a pessoa ainda pode ver, devolve o nome e trava.
const L = require("./_lib");
module.exports = async (req, res) => {
  if (req.method !== "POST") return L.json(res, 405, { erro: "metodo" });
  const { id: qid, i, celular } = L.corpo(req);
  const [id, d] = L.acha(qid);
  if (!d || !Number.isInteger(i) || i < 0 || i >= d.p.length) return L.json(res, 404, { erro: "nao-encontrado" });
  if (!L.temBanco()) return L.json(res, 503, { erro: "sem-banco" });
  try {
    const st = (await L.situacao(id, d))[i];
    if (st.erros >= L.MAX_ERROS) return L.json(res, 429, { erro: "tentativas" });
    if (st.viu && !st.liberado) return L.json(res, 403, { erro: "ja-viu" });
    const nome = await L.abre(d, i, celular);
    if (!nome) { await L.redis([["INCR", L.k(id, "erro", i)]]); return L.json(res, 401, { erro: "celular" }); }
    await L.redis([["SET", L.k(id, "viu", i), "1"], ["DEL", L.k(id, "erro", i)]]);
    L.json(res, 200, { nome, liberado: st.liberado });
  } catch (e) { L.json(res, 503, { erro: "banco" }); }
};
