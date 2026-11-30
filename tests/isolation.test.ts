import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
// In-memory PostgreSQL only. No network, secrets or production connection.
const sql = readFileSync(
  new URL("../supabase/schema.sql", import.meta.url),
  "utf8",
);
test("optional installer is repeatable and RLS isolates two authenticated owners", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select current_setting('agot.test_uid')::uuid$$;grant usage on schema auth to authenticated;`,
    );
    await db.exec(sql);
    await db.exec(sql);
    await db.exec(
      `set role authenticated;set agot.test_uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';insert into public.agot_game_saves(state) values ('{"round":1}');set agot.test_uid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'`,
    );
    assert.equal(
      (await db.query("select * from public.agot_game_saves")).rows.length,
      0,
    );
    await assert.rejects(
      db.exec(
        `insert into public.agot_game_saves(owner,state) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','{}')`,
      ),
    );
    await db.exec("reset role;set role anon");
    await assert.rejects(db.exec("select * from public.agot_game_saves"));
  } finally {
    await db.close();
  }
});
test("an existing relation with the reserved name is left untouched", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create table public.agot_game_saves (sentinel text);insert into public.agot_game_saves values ('unchanged')`,
    );
    await db.exec(sql);
    assert.deepEqual(
      (await db.query("select * from public.agot_game_saves")).rows,
      [{ sentinel: "unchanged" }],
    );
    assert.deepEqual(
      (
        await db.query(
          `select relrowsecurity from pg_class where oid='public.agot_game_saves'::regclass`,
        )
      ).rows,
      [{ relrowsecurity: false }],
    );
  } finally {
    await db.close();
  }
});
