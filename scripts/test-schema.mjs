/* eslint-disable @typescript-eslint/no-unused-expressions -- terse `cond ? ok() : fail()` assertions */
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";

const db = new PGlite({ extensions: { pgcrypto } });
const ok = (m) => console.log("  ✓", m);
const fail = (m) => { console.error("  ✗", m); process.exitCode = 1; };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
`);
for (const f of readdirSync("supabase/migrations").sort()) {
  await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
  ok(`applied ${f}`);
}
await db.exec(`grant all on all tables in schema public to authenticated, service_role; grant select on all tables in schema public to anon;`);

const asUser = async (uid, sql, params) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false); select set_config('request.jwt.claim.role', 'authenticated', false);`);
  try { return await db.query(sql, params); } finally { await db.exec(`reset role;`); }
};

const { rows: [alice] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('alice@x.com', '{"full_name":"Alice","project_name":"Adyant Ayurveda","contact_label":"Patients"}') returning id`);
const { rows: [bob] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('bob@y.com', '{"full_name":"Bob","project_name":"Adyant Ayurveda"}') returning id`);
const { rows: projects } = await db.query(`select slug, contact_label from projects order by created_at`);
projects.length === 2 && projects[0].slug === "adyant-ayurveda" && projects[1].slug.startsWith("adyant-ayurveda-") ? ok(`signup created projects ${projects.map(p=>p.slug).join(", ")}`) : fail(JSON.stringify(projects));

const pa = (await db.query(`select id from projects where created_by=$1`, [alice.id])).rows[0].id;

const { rows: [carol] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('carol@z.com', '{"full_name":"Carol","username":"Carol_1"}') returning id`);
const cu = (await db.query(`select username from profiles where id=$1`, [carol.id])).rows[0].username;
cu === "carol_1" ? ok("signup stores lowercased username") : fail("username: " + cu);
(await db.query(`select username from profiles where id=$1`, [alice.id])).rows[0].username === null ? ok("username is optional") : fail("username should be null");
try { await db.query(`insert into auth.users (email, raw_user_meta_data) values ('dup@z.com', '{"username":"carol_1"}')`); fail("duplicate username allowed"); } catch { ok("duplicate username rejected"); }
try { await db.query(`update profiles set username='no spaces!' where id=$1`, [carol.id]); fail("bad username allowed"); } catch { ok("username format enforced"); }

const byName = (await db.query(`select * from find_auth_user(null, 'CAROL_1')`)).rows[0];
const byMail = (await db.query(`select * from find_auth_user('Carol@Z.com')`)).rows[0];
byName?.email === "carol@z.com" && byMail?.id === carol.id ? ok("find_auth_user by username and email") : fail(JSON.stringify([byName, byMail]));
await asUser(carol.id, `update profiles set email='alice@x.com' where id=$1`, [carol.id]);
(await db.query(`select * from find_auth_user('alice@x.com')`)).rows[0]?.id === alice.id ? ok("find_auth_user ignores edited profile emails") : fail("lookup spoofable");
try { await asUser(alice.id, `select * from find_auth_user('carol@z.com')`); fail("users can call find_auth_user"); } catch { ok("find_auth_user is server-only"); }

await db.query(`insert into password_reset_codes (user_id, code_hash, expires_at) values ($1, 'x', now() + interval '10 minutes')`, [alice.id]);
const leaked = await asUser(alice.id, `select count(*)::int n from password_reset_codes`);
leaked.rows[0].n === 0 ? ok("password_reset_codes hidden from users (RLS)") : fail("reset codes readable by users");

const seen = await asUser(alice.id, `select id from projects`);
seen.rows.length === 1 && seen.rows[0].id === pa ? ok("alice sees only her project") : fail("isolation broken: " + JSON.stringify(seen.rows));
const st = await asUser(bob.id, `select count(*)::int n from lead_stages where project_id=$1`, [pa]);
st.rows[0].n === 0 ? ok("bob can't read alice's stages") : fail("stages leak");

const r1 = await asUser(alice.id, `select capture_lead($1, 'Raksha', '+91 97439 17025', null, 'Meta Ads', 'Massage') as r`, [pa]);
const r2 = await asUser(alice.id, `select capture_lead($1, 'Raksha again', '9743917025', null, 'Website') as r`, [pa]);
r2.rows[0].r.repeat && r2.rows[0].r.id === r1.rows[0].r.id ? ok("repeat enquiry detected by phone") : fail(JSON.stringify([r1.rows, r2.rows]));
try { await asUser(bob.id, `select capture_lead($1, 'Hacker', '1234567890')`, [pa]); fail("bob captured into alice's project"); } catch { ok("capture_lead rejects non-members"); }

const leadId = r1.rows[0].r.id;
await asUser(alice.id, `update leads set stage_id = (select id from lead_stages where project_id=$1 and name='Follow-up') where id=$2`, [pa, leadId]);
const contactId = (await asUser(alice.id, `select convert_lead($1) as c`, [leadId])).rows[0].c;
const acts = await asUser(alice.id, `select type, body from lead_activities where lead_id=$1 order by created_at`, [leadId]);
acts.rows.filter(a => a.type === "stage_change").length === 2 ? ok("stage changes logged: " + acts.rows.map(a=>a.body).join(" | ")) : fail(JSON.stringify(acts.rows));
contactId ? ok("lead converted to contact") : fail("convert failed");

const ds = (await asUser(alice.id, `select dashboard_stats($1) as s`, [pa])).rows[0].s;
ds.total_leads === 1 && ds.converted === 1 && ds.stages.length === 7 ? ok("dashboard_stats") : fail(JSON.stringify(ds));
const rs = (await asUser(alice.id, `select report_stats($1) as s`, [pa])).rows[0].s;
rs.sources.length >= 1 && rs.daily.length === 1 ? ok("report_stats") : fail(JSON.stringify(rs));
const leak = (await asUser(bob.id, `select dashboard_stats($1) as s`, [pa])).rows[0].s;
leak.total_leads === 0 ? ok("stats obey RLS for outsiders") : fail("stats leak");

try { await asUser(alice.id, `update project_members set role='agent' where project_id=$1 and user_id=$2`, [pa, alice.id]); fail("last owner demoted"); } catch { ok("last owner protected"); }
const sec = await asUser(bob.id, `select count(*)::int n from project_secrets where project_id=$1`, [pa]);
sec.rows[0].n === 0 ? ok("secrets hidden from outsiders") : fail("secret leak");

const np = (await asUser(alice.id, `select (create_project('Second Clinic')).slug as s`)).rows[0].s;
np === "second-clinic" ? ok("create_project rpc") : fail(np);
await asUser(alice.id, `delete from projects where slug='second-clinic'`);
(await db.query(`select count(*)::int n from projects where slug='second-clinic'`)).rows[0].n === 0 ? ok("owner can delete project (cascade passes owner guard)") : fail("delete failed");
await db.query(`delete from auth.users where id=$1`, [bob.id]);
ok("deleting a user cascades cleanly");

const br = await db.query(`select * from get_project_branding('adyant-ayurveda')`);
br.rows[0]?.name === "Adyant Ayurveda" ? ok("public branding lookup") : fail("branding");
const seed = readFileSync("supabase/seed-demo.sql", "utf8").replaceAll("'your-project-slug'", "'adyant-ayurveda'");
await db.exec(seed);
const counts = (await db.query(`select (select count(*) from leads)::int l, (select count(*) from contacts)::int c,
  (select count(*) from appointments)::int a, (select count(*) from call_logs)::int k, (select count(*) from tasks)::int t`)).rows[0];
counts.l > 100 && counts.c > 0 && counts.a > 0 && counts.k > 0 ? ok(`demo seed: ${JSON.stringify(counts)}`) : fail("seed " + JSON.stringify(counts));
const after = (await asUser(alice.id, `select dashboard_stats($1) as s`, [pa])).rows[0].s;
after.total_leads > 100 ? ok(`dashboard after seed: ${after.total_leads} leads, ${after.converted} converted, ${after.no_show} no-shows`) : fail("stats after seed");

const integ = (await asUser(alice.id, `insert into lead_integrations (project_id, kind, name, source) values ($1, 'google_ads', 'Search', 'Google Ads') returning id, public_id, secret`, [pa])).rows[0];
integ?.public_id?.length === 24 && integ.secret.length === 48 ? ok("admin creates integration with generated ids") : fail("integration insert " + JSON.stringify(integ));
const peek = await asUser(carol.id, `select count(*)::int n from lead_integrations where project_id=$1`, [pa]);
peek.rows[0].n === 0 ? ok("integrations hidden from non-members (RLS)") : fail("integration secret leaks");
try { await db.query(`insert into lead_integrations (project_id, kind, name) values ($1, 'zapier', 'x')`, [pa]); fail("unknown integration kind allowed"); } catch { ok("integration kind enforced"); }
const someLead = (await db.query(`select id from leads where project_id=$1 limit 1`, [pa])).rows[0].id;
await db.query(`insert into lead_integration_events (integration_id, project_id, is_test) values ($1, $2, true)`, [integ.id, pa]);
await db.query(`insert into lead_integration_events (integration_id, project_id, external_id, lead_id) values ($1, $2, 'g-1', $3)`, [integ.id, pa, someLead]);
const stats = (await db.query(`select lead_count, last_lead_at, last_test_at from lead_integrations where id=$1`, [integ.id])).rows[0];
stats.lead_count === 1 && stats.last_lead_at && stats.last_test_at ? ok("integration stats trigger counts leads and tests") : fail("stats " + JSON.stringify(stats));
try { await db.query(`insert into lead_integration_events (integration_id, project_id, external_id, lead_id) values ($1, $2, 'g-1', $3)`, [integ.id, pa, someLead]); fail("duplicate external lead id allowed"); } catch { ok("duplicate external lead ids rejected"); }

console.log(process.exitCode ? "\nFAILED" : "\nAll schema checks passed");
