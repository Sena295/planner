/* Entrada do Sena Planner na Vercel: todo pedido passa pela porta com login.
   Os dados ficam no Supabase (SUPABASE_URL e SUPABASE_SERVICE_KEY nas variáveis da Vercel). */
const { atenderPublico } = require('../backend/servidor.cjs');
module.exports = (req, res) => atenderPublico(req, res);
