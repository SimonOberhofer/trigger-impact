// Shared by the tests of the account: a database with the real migrations, and a server that answers like Supabase and Google together.
import { PGlite } from '@electric-sql/pglite';
import { createHash, randomUUID } from 'crypto';
import fs from 'fs';
import http from 'http';
import { ROOT } from './_page.mjs';

/** what Supabase has before the first migration, with the rights it gives away by itself */
const BEFORE = `
  create role anon; create role authenticated;
  create schema auth; grant usage on schema auth, public to anon, authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid $$;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;`;
export async function database() {
  const db = await PGlite.create(),
    dir = ROOT + '/supabase/migrations/';
  await db.exec(BEFORE);
  for (const f of fs.readdirSync(dir).sort()) await db.exec(fs.readFileSync(dir + f, 'utf8'));
  return {
    db,
    /** a new account; returns its id */
    async user(id = randomUUID()) {
      await db.query('insert into auth.users values ($1) on conflict do nothing', [id]);
      return id;
    },
    /** a query with the rights of somebody signed in, or of nobody */
    as: (id, sql, args) =>
      db.transaction(async t => {
        await t.query(`select set_config('request.jwt.claims', $1, true)`, [id ? JSON.stringify({ sub: id }) : '']);
        await t.exec(`set local role ${id ? 'authenticated' : 'anon'}`);
        return (await t.query(sql, args)).rows;
      })
  };
}
/** who: id of the Google account that is chosen next, or null for somebody who cancels; down: nothing answers any more; html: another page than the game */
export async function supabase(data) {
  const codes = new Map(),
    self = { who: null, down: false, calls: [], html: null };
  const session = id => ({
    access_token: id,
    refresh_token: id,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' }
  });
  const answer = async (q, body, r) => {
    const { pathname: path, searchParams: s } = q;
    if (path === '/auth/v1/authorize') {
      const to = new URL(s.get('redirect_to'));
      if (self.who) {
        const code = randomUUID();
        codes.set(code, [self.who, s.get('code_challenge')]);
        to.searchParams.set('code', code);
      } else to.searchParams.set('error', 'access_denied');
      return [302, null, { location: to.href }];
    }
    if (path === '/auth/v1/token') {
      if (s.get('grant_type') === 'refresh_token') return [200, session(body.refresh_token)];
      const [id, challenge] = codes.get(body.auth_code) || [];
      codes.delete(body.auth_code);
      const right = id && createHash('sha256').update(body.code_verifier).digest('base64url') === challenge;
      return right ? [200, session(await data.user(id))] : [400, { code: 'bad_code_verifier', message: 'no' }];
    }
    if (path === '/auth/v1/logout') return [204];
    const id = r.headers.authorization?.slice(7),
      [, fn] = path.match(/^\/rest\/v1\/rpc\/(\w+)$/) || [];
    try {
      if (fn) {
        const keys = Object.keys(body),
          args = keys.map((k, i) => `${k} => $${i + 1}`).join(', '),
          [row] = await data.as(id, `select to_json(${fn}(${args})) as out`, Object.values(body));
        return row.out === null || row.out === '' ? [204] : [200, row.out];
      }
      const table = path.match(/^\/rest\/v1\/(\w+)$/)[1];
      return [200, await data.as(id, `select ${s.get('select')} from ${table}`)];
    } catch (x) {
      const status = /^PT(\d{3})$/.exec(x.code)?.[1]; // PostgREST answers with the number in a code like PT422
      return [status ? +status : x.code === '42501' ? 403 : 400, { code: x.code, message: x.message }];
    }
  };
  const server = http.createServer(async (r, w) => {
    const q = new URL(r.url, self.url);
    if (q.pathname === '/') return w.writeHead(200, { 'content-type': 'text/html' }).end(self.html || fs.readFileSync(ROOT + '/dist/dev.html'));
    if (q.pathname.startsWith('/sound/')) return w.writeHead(200).end(fs.readFileSync(ROOT + q.pathname));
    let text = '';
    for await (const part of r) text += part;
    if (self.down) return r.socket.destroy();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'content-type': 'application/json' };
    if (r.method === 'OPTIONS') return w.writeHead(204, cors).end();
    self.calls.push(q.pathname);
    const [status, out, more] = await answer(q, text ? JSON.parse(text) : {}, r);
    if (status >= 400) console.log('refused', q.pathname, JSON.stringify(out));
    w.writeHead(status, { ...cors, ...more }).end(out ? JSON.stringify(out) : undefined);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  self.url = `http://127.0.0.1:${server.address().port}`;
  /** the address of the game with this server for its accounts */
  self.page = `${self.url}/?account=${self.url}`;
  self.close = () => (server.closeAllConnections(), server.close());
  return self;
}
