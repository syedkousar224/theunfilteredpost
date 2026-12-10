// Storage with one small interface and two engines: MongoDB (real) and memory (for local testing).
// Documents use string ids. Only a handful of Mongo operators are needed, and both engines support them.
const crypto = require('crypto');
const config = require('./config');

const newId = () => crypto.randomBytes(8).toString('hex');

// ---------- memory engine ----------
function getPath(doc, key) { return doc[key]; }

function matchValue(v, spec) {
  if (spec instanceof RegExp) return typeof v === 'string' && spec.test(v);
  if (spec && typeof spec === 'object' && !(spec instanceof Date) && !Array.isArray(spec)) {
    return Object.entries(spec).every(([op, arg]) => {
      switch (op) {
        case '$in': return arg.some((a) => eq(v, a));
        case '$nin': return !arg.some((a) => eq(v, a));
        case '$ne': return !eq(v, arg);
        case '$gt': return v != null && v > arg;
        case '$gte': return v != null && v >= arg;
        case '$lt': return v != null && v < arg;
        case '$lte': return v != null && v <= arg;
        case '$exists': return (v !== undefined) === !!arg;
        case '$regex': return typeof v === 'string' && new RegExp(arg, spec.$options || '').test(v);
        case '$options': return true;
        default: throw new Error('Unsupported operator ' + op);
      }
    });
  }
  return eq(v, spec);
}
function eq(a, b) {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) && !Array.isArray(b)) return a.some((x) => eq(x, b));
  return a === b;
}
function matches(doc, filter) {
  return Object.entries(filter || {}).every(([k, spec]) => {
    if (k === '$or') return spec.some((f) => matches(doc, f));
    if (k === '$and') return spec.every((f) => matches(doc, f));
    return matchValue(getPath(doc, k), spec);
  });
}
function applyUpdate(doc, update) {
  for (const [op, fields] of Object.entries(update)) {
    if (op === '$set') Object.assign(doc, fields);
    else if (op === '$inc') for (const [k, n] of Object.entries(fields)) doc[k] = (doc[k] || 0) + n;
    else if (op === '$unset') for (const k of Object.keys(fields)) delete doc[k];
    else throw new Error('Unsupported update ' + op);
  }
}
const clone = (d) => (d == null ? d : Object.assign(Array.isArray(d) ? [] : {}, d));

class MemoryCollection {
  constructor() { this.docs = []; }
  async find(filter, opts = {}) {
    let out = this.docs.filter((d) => matches(d, filter));
    if (opts.sort) {
      const keys = Object.entries(opts.sort);
      out.sort((a, b) => {
        for (const [k, dir] of keys) {
          const x = a[k], y = b[k];
          if (x === y) continue;
          if (x == null) return 1 * dir * -1;
          if (y == null) return -1 * dir * -1;
          return (x < y ? -1 : 1) * dir;
        }
        return 0;
      });
    }
    if (opts.skip) out = out.slice(opts.skip);
    if (opts.limit) out = out.slice(0, opts.limit);
    out = out.map(clone);
    if (opts.projection) {
      const drop = Object.entries(opts.projection).filter(([, v]) => v === 0).map(([k]) => k);
      out.forEach((d) => drop.forEach((k) => delete d[k]));
    }
    return out;
  }
  async findOne(filter, opts = {}) { return (await this.find(filter, { ...opts, limit: 1 }))[0] || null; }
  async insertOne(doc) {
    const d = { _id: newId(), ...doc };
    this.docs.push(clone(d));
    return d;
  }
  async updateOne(filter, update) {
    const d = this.docs.find((x) => matches(x, filter));
    if (d) applyUpdate(d, update);
    return { matchedCount: d ? 1 : 0 };
  }
  async updateMany(filter, update) {
    const list = this.docs.filter((x) => matches(x, filter));
    list.forEach((d) => applyUpdate(d, update));
    return { matchedCount: list.length };
  }
  async deleteOne(filter) {
    const i = this.docs.findIndex((x) => matches(x, filter));
    if (i >= 0) this.docs.splice(i, 1);
    return { deletedCount: i >= 0 ? 1 : 0 };
  }
  async deleteMany(filter) {
    const before = this.docs.length;
    this.docs = this.docs.filter((x) => !matches(x, filter));
    return { deletedCount: before - this.docs.length };
  }
  async countDocuments(filter) { return this.docs.filter((d) => matches(d, filter)).length; }
}

// ---------- MongoDB engine ----------
class MongoCollection {
  constructor(c) { this.c = c; }
  async find(filter, opts = {}) {
    let cur = this.c.find(filter || {}, opts.projection ? { projection: opts.projection } : {});
    if (opts.sort) cur = cur.sort(opts.sort);
    if (opts.skip) cur = cur.skip(opts.skip);
    if (opts.limit) cur = cur.limit(opts.limit);
    return cur.toArray();
  }
  async findOne(filter, opts = {}) { return (await this.find(filter, { ...opts, limit: 1 }))[0] || null; }
  async insertOne(doc) {
    const d = { _id: newId(), ...doc };
    await this.c.insertOne(d);
    return d;
  }
  updateOne(filter, update) { return this.c.updateOne(filter, update); }
  updateMany(filter, update) { return this.c.updateMany(filter, update); }
  deleteOne(filter) { return this.c.deleteOne(filter); }
  deleteMany(filter) { return this.c.deleteMany(filter); }
  countDocuments(filter) { return this.c.countDocuments(filter || {}); }
}

const NAMES = ['users', 'articles', 'categories', 'comments', 'subscribers', 'images', 'settings'];
const db = { newId };

db.connect = async function connect() {
  if (config.useMemory) {
    for (const n of NAMES) db[n] = new MemoryCollection();
    return;
  }
  const { MongoClient } = require('mongodb');
  const client = new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 15000 });
  await client.connect();
  const database = client.db(config.dbName);
  for (const n of NAMES) db[n] = new MongoCollection(database.collection(n));
  const idx = (n, spec, opts) => database.collection(n).createIndex(spec, opts).catch((e) => console.warn('Index warning:', e.message));
  await Promise.all([
    idx('users', { email: 1 }, { unique: true }),
    idx('articles', { slug: 1 }, { unique: true }),
    idx('articles', { status: 1, publishedAt: -1 }),
    idx('articles', { category: 1, status: 1, publishedAt: -1 }),
    idx('comments', { articleId: 1, status: 1, createdAt: 1 }),
    idx('subscribers', { email: 1 }, { unique: true }),
    idx('categories', { slug: 1 }, { unique: true }),
  ]);
};

module.exports = db;
