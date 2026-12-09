/* Sena Planner online worker.
   The Sites login controls who can reach this worker. A Durable Object keeps
   one shared planner state for the allowlisted account. */
export class PlannerStore {
  constructor(state) { this.state = state; }

  async fetch(request) {
    if (request.method === 'GET') {
      const value = await this.state.storage.get('planner-state');
      if (!value) return new Response('', { status: 404 });
      return Response.json(value, { headers: { 'cache-control': 'no-store' } });
    }
    if (request.method === 'PUT') {
      const body = await request.json();
      await this.state.storage.put('planner-state', body);
      return Response.json({ ok: true });
    }
    return new Response('Method Not Allowed', { status: 405 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/state') {
      const id = env.PLANNER.idFromName('shared-planner');
      return env.PLANNER.get(id).fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};
