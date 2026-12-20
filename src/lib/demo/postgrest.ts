// DEMO MODE ONLY: a small PostgREST look-alike. It turns the supabase-js
// query-builder calls this app makes (select with embedded relations,
// filters, order, range, single, insert/update/upsert/delete, rpc) into SQL
// for the in-memory database, run as the caller's API role so RLS applies.
import type { Transaction } from "@electric-sql/pglite";
import { asActor, getBaseDb, type DemoActor } from "./db";

export interface PgError {
  message: string;
  code: string;
  details: string | null;
  hint: string | null;
}
export interface PgResponse<T = unknown> {
  data: T | null;
  error: PgError | null;
  count: number | null;
  status: number;
  statusText: string;
}

// ---------------------------------------------------------------------
// Catalog (column types, foreign keys, unique keys, functions)
// ---------------------------------------------------------------------
interface Fk {
  name: string;
  table: string;
  cols: string[];
  ftable: string;
  fcols: string[];
}
interface FnInfo {
  argNames: string[];
  argTypes: string[];
  nDefaults: number;
  returnsSet: boolean;
  returnType: string;
}
interface Catalog {
  cols: Map<string, Map<string, string>>;
  pk: Map<string, string[]>;
  uniques: Map<string, string[][]>;
  fks: Fk[];
  fns: Map<string, FnInfo[]>;
}

const gc = globalThis as unknown as { __demoCatalog?: Promise<Catalog> };

async function loadCatalog(): Promise<Catalog> {
  const db = await getBaseDb();
  const cols = new Map<string, Map<string, string>>();
  const colRows = await db.query<{ t: string; c: string; ty: string }>(`
    select c.relname t, a.attname c, format_type(a.atttypid, a.atttypmod) ty
    from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m') and a.attnum > 0 and not a.attisdropped`);
  for (const r of colRows.rows) {
    if (!cols.has(r.t)) cols.set(r.t, new Map());
    cols.get(r.t)!.set(r.c, r.ty);
  }
  const pk = new Map<string, string[]>();
  const uniques = new Map<string, string[][]>();
  const idx = await db.query<{ t: string; cols: string[]; primary: boolean }>(`
    select c.relname t, i.indisprimary "primary",
      array(select a.attname from unnest(i.indkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.n order by k.o) cols
    from pg_index i join pg_class c on c.oid = i.indrelid
    where c.relnamespace = 'public'::regnamespace and i.indisunique and i.indpred is null`);
  for (const r of idx.rows) {
    if (r.primary) pk.set(r.t, r.cols);
    uniques.set(r.t, [...(uniques.get(r.t) ?? []), r.cols]);
  }
  const fkRows = await db.query<Fk>(`
    select con.conname "name", cl.relname "table", fcl.relname ftable,
      array(select a.attname from unnest(con.conkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n order by k.o) cols,
      array(select a.attname from unnest(con.confkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.n order by k.o) fcols
    from pg_constraint con join pg_class cl on cl.oid = con.conrelid join pg_class fcl on fcl.oid = con.confrelid
    where con.contype = 'f' and con.connamespace = 'public'::regnamespace and fcl.relnamespace = 'public'::regnamespace`);
  const fnRows = await db.query<{ name: string; argnames: string[] | null; argtypes: string[]; ndef: number; retset: boolean; rettype: string }>(`
    select p.proname "name", p.proargnames argnames, p.pronargdefaults ndef, p.proretset retset,
      format_type(p.prorettype, null) rettype,
      array(select format_type(t, null) from unnest(p.proargtypes) t) argtypes
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'`);
  const fns = new Map<string, FnInfo[]>();
  for (const f of fnRows.rows) {
    const info: FnInfo = {
      argNames: (f.argnames ?? []).slice(0, f.argtypes.length),
      argTypes: f.argtypes,
      nDefaults: f.ndef,
      returnsSet: f.retset,
      returnType: f.rettype,
    };
    fns.set(f.name, [...(fns.get(f.name) ?? []), info]);
  }
  return { cols, pk, uniques, fks: fkRows.rows, fns };
}

// The schema never changes at runtime, so one catalogue serves every rebuild.
function catalog(): Promise<Catalog> {
  if (!gc.__demoCatalog) gc.__demoCatalog = loadCatalog().catch((e) => {
    gc.__demoCatalog = undefined;
    throw e;
  });
  return gc.__demoCatalog;
}

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
const IDENT = /^[a-z_][a-z0-9_]*$/;
function ident(name: string): string {
  if (!IDENT.test(name)) throw pgErr(`Invalid identifier "${name}"`, "PGRST100");
  return `"${name}"`;
}

function pgErr(message: string, code = "PGRST000", details: string | null = null, hint: string | null = null): PgError {
  return { message, code, details, hint };
}

function toPgError(e: unknown): PgError {
  if (e && typeof e === "object" && "message" in e) {
    const x = e as { message: string; code?: string; detail?: string; hint?: string; details?: string | null };
    if (typeof x.code === "string" && x.code.startsWith("PGRST")) return x as PgError;
    let message = x.message;
    if (x.code === "25006") message = "Guest preview is read-only. Sign in with a demo account to make changes.";
    return { message, code: x.code ?? "XX000", details: x.detail ?? x.details ?? null, hint: x.hint ?? null };
  }
  return pgErr(String(e));
}

/** Serialises a JS value as Postgres text input for the given type. */
function toText(value: unknown, type: string): string | null {
  if (value === null || value === undefined) return null;
  if (type === "jsonb" || type === "json") return typeof value === "string" && (type === "json" || looksJson(value)) ? value : JSON.stringify(value);
  if (type.endsWith("[]")) {
    const arr = Array.isArray(value) ? value : [value];
    return `{${arr.map((v) => (v === null ? "NULL" : `"${String(typeof v === "object" ? JSON.stringify(v) : v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)).join(",")}}`;
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
function looksJson(s: string) {
  const t = s.trim();
  return t.startsWith("{") || t.startsWith("[") || t.startsWith('"') || t === "null" || t === "true" || t === "false" || /^-?\d/.test(t);
}

class Params {
  values: (string | null)[] = [];
  add(value: unknown, type: string): string {
    this.values.push(toText(value, type));
    return `$${this.values.length}::${type}`;
  }
}

// ---------------------------------------------------------------------
// Select parsing
// ---------------------------------------------------------------------
type SelectNode =
  | { kind: "star" }
  | { kind: "col"; expr: string; alias: string; cast?: string }
  | { kind: "embed"; table: string; alias: string; hint?: string; inner: boolean; children: SelectNode[] };

function splitTop(s: string, sep = ","): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === sep && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function parseSelect(s: string): SelectNode[] {
  return splitTop(s.replace(/\s+/g, "")).map((tok): SelectNode => {
    if (tok === "*") return { kind: "star" };
    const paren = tok.indexOf("(");
    let head = paren >= 0 ? tok.slice(0, paren) : tok;
    let alias: string | undefined;
    const am = head.match(/^([a-z_][a-z0-9_]*):(?!:)(.*)$/);
    if (am) {
      alias = am[1];
      head = am[2];
    }
    if (paren >= 0) {
      const [table, ...mods] = head.split("!");
      const inner = mods.includes("inner");
      const hint = mods.find((m) => m !== "inner" && m !== "left");
      return { kind: "embed", table, alias: alias ?? table, hint, inner, children: parseSelect(tok.slice(paren + 1, -1)) };
    }
    let cast: string | undefined;
    if (head.includes("::")) [head, cast] = head.split("::");
    if (cast && !/^[a-z_][a-z0-9_]*$/.test(cast)) throw pgErr(`Invalid cast "${cast}"`, "PGRST100");
    const json = parseJsonPath(head);
    return { kind: "col", expr: head, alias: alias ?? (json.path.length ? json.path[json.path.length - 1] : json.col), cast };
  });
}

function parseJsonPath(expr: string): { col: string; path: string[]; asText: boolean } {
  const parts = expr.split(/(->>|->)/);
  if (parts.length === 1) return { col: expr, path: [], asText: false };
  const path: string[] = [];
  let asText = false;
  for (let i = 1; i < parts.length; i += 2) {
    path.push(parts[i + 1]);
    asText = parts[i] === "->>";
  }
  return { col: parts[0], path, asText };
}

// ---------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------
type Filter =
  | { kind: "op"; col: string; op: string; value: unknown; negate?: boolean }
  | { kind: "or"; expr: string }
  | { kind: "raw_not"; col: string; op: string; value: unknown };

interface Ctx {
  cat: Catalog;
  params: Params;
  aliasN: number;
}

function colRef(ctx: Ctx, table: string, alias: string, colExpr: string): { sql: string; type: string } {
  const { col, path, asText } = parseJsonPath(colExpr);
  const type = ctx.cat.cols.get(table)?.get(col);
  if (!type) throw pgErr(`column ${table}.${col} does not exist`, "42703");
  if (!path.length) return { sql: `${alias}.${ident(col)}`, type };
  let sql = `${alias}.${ident(col)}`;
  path.forEach((key, i) => {
    const last = i === path.length - 1;
    sql += `${last && asText ? "->>" : "->"}'${key.replace(/'/g, "''")}'`;
  });
  return { sql: `(${sql})`, type: asText ? "text" : "jsonb" };
}

function parseList(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  const s = String(v).trim();
  const inner = s.startsWith("(") && s.endsWith(")") ? s.slice(1, -1) : s;
  return splitTop(inner).map((x) => x.replace(/^"(.*)"$/, "$1"));
}

function opSql(ctx: Ctx, table: string, alias: string, colExpr: string, op: string, value: unknown): string {
  const { sql, type } = colRef(ctx, table, alias, colExpr);
  const elem = type.endsWith("[]") ? type.slice(0, -2) : type;
  switch (op) {
    case "eq":
      return `${sql} = ${ctx.params.add(value, type)}`;
    case "neq":
      return `${sql} <> ${ctx.params.add(value, type)}`;
    case "gt":
      return `${sql} > ${ctx.params.add(value, type)}`;
    case "gte":
      return `${sql} >= ${ctx.params.add(value, type)}`;
    case "lt":
      return `${sql} < ${ctx.params.add(value, type)}`;
    case "lte":
      return `${sql} <= ${ctx.params.add(value, type)}`;
    case "like":
    case "ilike":
      return `${sql}::text ${op} ${ctx.params.add(String(value).replace(/\*/g, "%"), "text")}`;
    case "is": {
      const v = String(value).toLowerCase();
      if (v === "null") return `${sql} is null`;
      if (v === "true") return `${sql} is true`;
      if (v === "false") return `${sql} is false`;
      throw pgErr(`Unsupported is value ${v}`, "PGRST100");
    }
    case "in": {
      const list = parseList(value);
      if (!list.length) return "false";
      return `${sql} = any(${ctx.params.add(list, `${elem}[]`)})`;
    }
    case "cs":
    case "contains":
      return `${sql} @> ${ctx.params.add(value, type)}`;
    case "cd":
    case "containedBy":
      return `${sql} <@ ${ctx.params.add(value, type)}`;
    case "ov":
    case "overlaps":
      return `${sql} && ${ctx.params.add(type.endsWith("[]") ? parseList(value) : value, type)}`;
    default:
      throw pgErr(`Unsupported filter operator "${op}"`, "PGRST100");
  }
}

/** Parses PostgREST logic trees such as "a.eq.1,b.ilike.*x*,and(c.is.null,d.in.(x,y))". */
function logicSql(ctx: Ctx, table: string, alias: string, expr: string, joiner: "or" | "and"): string {
  const parts = splitTop(expr).map((p) => {
    const nested = p.match(/^(not\.)?(and|or)\((.*)\)$/);
    if (nested) {
      const s = logicSql(ctx, table, alias, nested[3], nested[2] as "and" | "or");
      return nested[1] ? `not (${s})` : s;
    }
    const firstDot = p.indexOf(".");
    const col = p.slice(0, firstDot);
    let rest = p.slice(firstDot + 1);
    let negate = false;
    if (rest.startsWith("not.")) {
      negate = true;
      rest = rest.slice(4);
    }
    const dot = rest.indexOf(".");
    const op = rest.slice(0, dot);
    const value = rest.slice(dot + 1);
    const s = opSql(ctx, table, alias, col, op, value);
    return negate ? `not (${s})` : s;
  });
  return `(${parts.join(` ${joiner} `)})`;
}

function filterSql(ctx: Ctx, table: string, alias: string, filters: Filter[]): string[] {
  return filters.map((f) => {
    if (f.kind === "or") return logicSql(ctx, table, alias, f.expr, "or");
    if (f.kind === "raw_not") return `not coalesce(${opSql(ctx, table, alias, f.col, f.op, f.value)}, false)`;
    const s = opSql(ctx, table, alias, f.col, f.op, f.value);
    return f.negate ? `not (${s})` : s;
  });
}

// ---------------------------------------------------------------------
// Projection (rows are built as jsonb, like PostgREST's output)
// ---------------------------------------------------------------------
function resolveEmbed(cat: Catalog, parent: string, node: Extract<SelectNode, { kind: "embed" }>) {
  const matches = (fk: Fk) => !node.hint || fk.name === node.hint || (fk.cols.length === 1 && fk.cols[0] === node.hint);
  const m2o = cat.fks.filter((fk) => fk.table === parent && fk.ftable === node.table && matches(fk));
  if (m2o.length) return { fk: m2o[0], many: false, parentCols: m2o[0].cols, childCols: m2o[0].fcols };
  const o2m = cat.fks.filter((fk) => fk.table === node.table && fk.ftable === parent && matches(fk));
  if (o2m.length) {
    const fk = o2m[0];
    const unique = (cat.uniques.get(node.table) ?? []).some((u) => u.length === fk.cols.length && u.every((c) => fk.cols.includes(c)));
    return { fk, many: !unique, parentCols: fk.fcols, childCols: fk.cols };
  }
  throw pgErr(`Could not find a relationship between '${parent}' and '${node.table}' in the schema cache`, "PGRST200");
}

function rowJson(ctx: Ctx, table: string, alias: string, nodes: SelectNode[], embedFilters: Map<string, Filter[]>): { sql: string; inner: string[] } {
  const pieces: string[] = [];
  const pairs: string[] = [];
  const inner: string[] = [];
  for (const n of nodes) {
    if (n.kind === "star") pieces.push(`to_jsonb(${alias})`);
    else if (n.kind === "col") {
      const ref = colRef(ctx, table, alias, n.expr).sql;
      pairs.push(`'${n.alias}', ${n.cast ? `(${ref})::${n.cast}` : ref}`);
    } else {
      const rel = resolveEmbed(ctx.cat, table, n);
      const a = `t${++ctx.aliasN}`;
      const join = rel.childCols.map((c, i) => `${a}.${ident(c)} = ${alias}.${ident(rel.parentCols[i])}`).join(" and ");
      const sub = rowJson(ctx, n.table, a, n.children, embedFilters);
      const where = [join, ...sub.inner, ...filterSql(ctx, n.table, a, embedFilters.get(n.alias) ?? [])].join(" and ");
      const expr = rel.many
        ? `coalesce((select jsonb_agg(${sub.sql}) from public.${ident(n.table)} ${a} where ${where}), '[]'::jsonb)`
        : `(select ${sub.sql} from public.${ident(n.table)} ${a} where ${where} limit 1)`;
      pairs.push(`'${n.alias}', ${expr}`);
      if (n.inner) inner.push(rel.many ? `jsonb_array_length(${expr}) > 0` : `${expr} is not null`);
    }
  }
  for (let i = 0; i < pairs.length; i += 40) pieces.push(`jsonb_build_object(${pairs.slice(i, i + 40).join(", ")})`);
  return { sql: pieces.length ? pieces.join(" || ") : "'{}'::jsonb", inner };
}

// ---------------------------------------------------------------------
// Query builder
// ---------------------------------------------------------------------
type Mode = "select" | "insert" | "update" | "upsert" | "delete";

export class DemoQuery<T = unknown> implements PromiseLike<PgResponse<T>> {
  private mode: Mode = "select";
  private columns: string | null = null;
  private wantReturn = false;
  private countMode: "exact" | null = null;
  private head = false;
  private filters: Filter[] = [];
  private embedFilters = new Map<string, Filter[]>();
  private orders: { col: string; asc: boolean; nullsFirst?: boolean }[] = [];
  private lim: number | null = null;
  private off: number | null = null;
  private one: "single" | "maybe" | null = null;
  private payload: Record<string, unknown>[] = [];
  private onConflict: string | null = null;
  private ignoreDuplicates = false;

  constructor(
    private actor: DemoActor,
    private table: string,
  ) {}

  select(columns = "*", opts?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) {
    this.columns = columns;
    if (this.mode !== "select") this.wantReturn = true;
    if (opts?.count) this.countMode = "exact";
    if (opts?.head) this.head = true;
    return this;
  }
  insert(values: Record<string, unknown> | Record<string, unknown>[]) {
    this.mode = "insert";
    this.payload = Array.isArray(values) ? values : [values];
    return this;
  }
  upsert(values: Record<string, unknown> | Record<string, unknown>[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
    this.mode = "upsert";
    this.payload = Array.isArray(values) ? values : [values];
    this.onConflict = opts?.onConflict ?? null;
    this.ignoreDuplicates = !!opts?.ignoreDuplicates;
    return this;
  }
  update(values: Record<string, unknown>) {
    this.mode = "update";
    this.payload = [values];
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }

  private add(col: string, op: string, value: unknown, negate = false) {
    const dot = col.indexOf(".");
    if (dot > 0 && !col.includes("->")) {
      const rel = col.slice(0, dot);
      this.embedFilters.set(rel, [...(this.embedFilters.get(rel) ?? []), { kind: "op", col: col.slice(dot + 1), op, value, negate }]);
    } else this.filters.push({ kind: "op", col, op, value, negate });
    return this;
  }
  eq(col: string, v: unknown) { return this.add(col, "eq", v); }
  neq(col: string, v: unknown) { return this.add(col, "neq", v); }
  gt(col: string, v: unknown) { return this.add(col, "gt", v); }
  gte(col: string, v: unknown) { return this.add(col, "gte", v); }
  lt(col: string, v: unknown) { return this.add(col, "lt", v); }
  lte(col: string, v: unknown) { return this.add(col, "lte", v); }
  like(col: string, v: string) { return this.add(col, "like", v); }
  ilike(col: string, v: string) { return this.add(col, "ilike", v); }
  is(col: string, v: null | boolean) { return this.add(col, "is", String(v)); }
  in(col: string, v: readonly unknown[]) { return this.add(col, "in", [...v]); }
  contains(col: string, v: unknown) { return this.add(col, "cs", v); }
  containedBy(col: string, v: unknown) { return this.add(col, "cd", v); }
  overlaps(col: string, v: unknown) { return this.add(col, "ov", v); }
  match(obj: Record<string, unknown>) {
    for (const [k, v] of Object.entries(obj)) this.add(k, "eq", v);
    return this;
  }
  not(col: string, op: string, v: unknown) {
    if (op === "is") return this.add(col, "is", String(v), true);
    this.filters.push({ kind: "raw_not", col, op, value: v });
    return this;
  }
  or(expr: string, opts?: { referencedTable?: string; foreignTable?: string }) {
    const rel = opts?.referencedTable ?? opts?.foreignTable;
    if (rel) this.embedFilters.set(rel, [...(this.embedFilters.get(rel) ?? []), { kind: "or", expr }]);
    else this.filters.push({ kind: "or", expr });
    return this;
  }
  filter(col: string, op: string, v: unknown) { return this.add(col, op, v); }
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending ?? true, nullsFirst: opts?.nullsFirst });
    return this;
  }
  limit(n: number) {
    this.lim = n;
    return this;
  }
  range(from: number, to: number) {
    this.off = from;
    this.lim = to - from + 1;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }
  returns() {
    return this;
  }
  abortSignal() {
    return this;
  }
  throwOnError() {
    return this;
  }

  then<R1 = PgResponse<T>, R2 = never>(ok?: ((v: PgResponse<T>) => R1 | PromiseLike<R1>) | null, fail?: ((e: unknown) => R2 | PromiseLike<R2>) | null): PromiseLike<R1 | R2> {
    return this.run().then(ok, fail);
  }

  private async run(): Promise<PgResponse<T>> {
    try {
      const cat = await catalog();
      if (!cat.cols.has(this.table)) throw pgErr(`relation "public.${this.table}" does not exist`, "42P01");
      const result = await asActor(this.actor, (tx) => this.exec(tx, cat));
      return result as PgResponse<T>;
    } catch (e) {
      return { data: null, error: toPgError(e), count: null, status: 400, statusText: "Bad Request" };
    }
  }

  private async exec(tx: Transaction, cat: Catalog): Promise<PgResponse> {
    const ctx: Ctx = { cat, params: new Params(), aliasN: 0 };
    const T = `public.${ident(this.table)}`;
    let rows: unknown[] = [];
    let count: number | null = null;

    if (this.mode === "select") {
      const nodes = parseSelect(this.columns ?? "*");
      const proj = rowJson(ctx, this.table, "t0", nodes, this.embedFilters);
      const where = [...filterSql(ctx, this.table, "t0", this.filters), ...proj.inner];
      const whereSql = where.length ? ` where ${where.join(" and ")}` : "";
      if (this.countMode) {
        const r = await tx.query<{ n: number }>(`select count(*)::int n from ${T} t0${whereSql}`, ctx.params.values);
        count = r.rows[0].n;
      }
      if (!this.head) {
        const order = this.orders.map((o) => `${colRef(ctx, this.table, "t0", o.col).sql} ${o.asc ? "asc" : "desc"}${o.nullsFirst === undefined ? (o.asc ? " nulls last" : " nulls first") : o.nullsFirst ? " nulls first" : " nulls last"}`);
        const sql = `select ${proj.sql} as r from ${T} t0${whereSql}${order.length ? ` order by ${order.join(", ")}` : ""}${this.lim !== null ? ` limit ${Math.max(0, Math.floor(this.lim))}` : ""}${this.off ? ` offset ${Math.floor(this.off)}` : ""}`;
        rows = (await tx.query<{ r: unknown }>(sql, ctx.params.values)).rows.map((r) => r.r);
      }
    } else {
      const returning = this.wantReturn || this.one !== null;
      const nodes = parseSelect(this.columns ?? "*");
      const statements: string[] = [];
      const paramSets: (string | null)[][] = [];
      const colsOf = cat.cols.get(this.table)!;

      const build = (mutation: string, p: Params) => {
        if (!returning) return mutation;
        const pctx: Ctx = { cat, params: p, aliasN: 100 };
        const proj = rowJson(pctx, this.table, "t0", nodes, this.embedFilters);
        return `with m as (${mutation} returning *) select ${proj.sql} as r from m t0`;
      };

      if (this.mode === "insert" || this.mode === "upsert") {
        for (const row of this.payload) {
          const p = new Params();
          const keys = Object.keys(row).filter((k) => colsOf.has(k));
          const unknown = Object.keys(row).find((k) => !colsOf.has(k));
          if (unknown) throw pgErr(`Could not find the '${unknown}' column of '${this.table}' in the schema cache`, "PGRST204");
          const values = keys.map((k) => p.add(row[k], colsOf.get(k)!));
          let sql = keys.length ? `insert into ${T} as t0 (${keys.map(ident).join(", ")}) values (${values.join(", ")})` : `insert into ${T} as t0 default values`;
          if (this.mode === "upsert") {
            const conflict = this.onConflict ? this.onConflict.split(",").map((c) => c.trim()) : (cat.pk.get(this.table) ?? ["id"]);
            const updates = keys.filter((k) => !conflict.includes(k));
            sql += ` on conflict (${conflict.map(ident).join(", ")}) do ${this.ignoreDuplicates || !updates.length ? "nothing" : `update set ${updates.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(", ")}`}`;
          }
          statements.push(build(sql, p));
          paramSets.push(p.values);
        }
      } else if (this.mode === "update") {
        const row = this.payload[0] ?? {};
        const keys = Object.keys(row);
        const unknown = keys.find((k) => !colsOf.has(k));
        if (unknown) throw pgErr(`Could not find the '${unknown}' column of '${this.table}' in the schema cache`, "PGRST204");
        const sets = keys.map((k) => `${ident(k)} = ${ctx.params.add(row[k], colsOf.get(k)!)}`);
        const where = filterSql(ctx, this.table, "t0", this.filters);
        if (!sets.length) throw pgErr("Nothing to update", "PGRST100");
        statements.push(build(`update ${T} as t0 set ${sets.join(", ")}${where.length ? ` where ${where.join(" and ")}` : ""}`, ctx.params));
        paramSets.push(ctx.params.values);
      } else {
        const where = filterSql(ctx, this.table, "t0", this.filters);
        if (!where.length) throw pgErr("DELETE requires a WHERE clause", "21000");
        statements.push(build(`delete from ${T} as t0 where ${where.join(" and ")}`, ctx.params));
        paramSets.push(ctx.params.values);
      }
      for (let i = 0; i < statements.length; i++) {
        const r = await tx.query<{ r: unknown }>(statements[i], paramSets[i]);
        if (returning) rows.push(...r.rows.map((x) => x.r));
      }
      if (!returning) return { data: null, error: null, count: null, status: this.mode === "insert" ? 201 : 204, statusText: "OK" };
    }

    if (this.one) {
      if (rows.length === 1) return { data: rows[0], error: null, count, status: 200, statusText: "OK" };
      if (rows.length === 0 && this.one === "maybe") return { data: null, error: null, count, status: 200, statusText: "OK" };
      return {
        data: null,
        error: pgErr("JSON object requested, multiple (or no) rows returned", "PGRST116", `The result contains ${rows.length} rows`),
        count,
        status: 406,
        statusText: "Not Acceptable",
      };
    }
    return { data: this.head ? null : rows, error: null, count, status: 200, statusText: "OK" };
  }
}

// ---------------------------------------------------------------------
// RPC
// ---------------------------------------------------------------------
export class DemoRpc<T = unknown> implements PromiseLike<PgResponse<T>> {
  private one: "single" | "maybe" | null = null;
  constructor(
    private actor: DemoActor,
    private name: string,
    private args: Record<string, unknown>,
  ) {}
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }
  returns() {
    return this;
  }
  then<R1 = PgResponse<T>, R2 = never>(ok?: ((v: PgResponse<T>) => R1 | PromiseLike<R1>) | null, fail?: ((e: unknown) => R2 | PromiseLike<R2>) | null): PromiseLike<R1 | R2> {
    return this.run().then(ok, fail);
  }
  private async run(): Promise<PgResponse<T>> {
    try {
      const cat = await catalog();
      const keys = Object.keys(this.args ?? {}).filter((k) => this.args[k] !== undefined);
      const fn = (cat.fns.get(this.name) ?? []).find((f) => keys.every((k) => f.argNames.includes(k)) && f.argNames.length - f.nDefaults <= keys.length);
      if (!fn) throw pgErr(`Could not find the function public.${this.name}(${keys.join(", ")}) in the schema cache`, "PGRST202");
      const p = new Params();
      const call = `public.${ident(this.name)}(${keys.map((k) => `${ident(k)} => ${p.add(this.args[k], fn.argTypes[fn.argNames.indexOf(k)])}`).join(", ")})`;
      const sql = fn.returnsSet ? `select to_jsonb(x) as r from ${call} x` : fn.returnType === "void" ? `select ${call} as r` : `select to_jsonb(${call}) as r`;
      const rows = await asActor(this.actor, async (tx) => (await tx.query<{ r: unknown }>(sql, p.values)).rows.map((x) => x.r));
      let data: unknown = fn.returnsSet ? rows : fn.returnType === "void" ? null : rows[0];
      if (this.one && Array.isArray(data)) {
        if (data.length > 1 || (data.length === 0 && this.one === "single")) throw pgErr("JSON object requested, multiple (or no) rows returned", "PGRST116");
        data = data[0] ?? null;
      }
      return { data: data as T, error: null, count: null, status: 200, statusText: "OK" };
    } catch (e) {
      return { data: null, error: toPgError(e), count: null, status: 400, statusText: "Bad Request" };
    }
  }
}
