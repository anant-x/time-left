// The page's buttons and the assistant both call this class, so there is one set of rules. It never touches the page.
import { DEADLINES } from './deadlines.js';

const HOUR = 3_600_000;
const MAX_ITEMS = 30;
const LOCAL_TIME = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/;
const refuse = (reason) => ({ ok: false, reason });

export class Board {
  constructor({ storage = null, now = () => Date.now(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
    Object.assign(this, { storage, now, zone, listeners: [], plan: [] });
    this.forPeople = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    this.forClock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    try {
      const saved = JSON.parse(storage?.getItem('time-left-plan') ?? '[]');
      if (Array.isArray(saved)) {
        this.plan = saved
          .filter((i) => i && typeof i.id === 'string' && typeof i.name === 'string' && Number.isFinite(Date.parse(i.closesAt)) && Number.isFinite(i.hoursNeeded) && i.hoursNeeded > 0)
          .slice(0, MAX_ITEMS);
      }
    } catch {
      // A damaged plan must not stop the page. Start with an empty one.
    }
  }

  onChange(listener) {
    this.listeners.push(listener);
  }

  #changed() {
    try {
      this.storage?.setItem('time-left-plan', JSON.stringify(this.plan));
    } catch {
      // Storage can be full or blocked. The plan still works until the page closes.
    }
    for (const listener of this.listeners) listener();
    return { ok: true, ...this.state() };
  }

  local(closesAt) {
    return this.forPeople.format(new Date(closesAt));
  }

  #describe(item) {
    const hoursLeft = Math.floor((Date.parse(item.closesAt) - this.now()) / HOUR);
    return { ...item, closesForVisitor: this.local(item.closesAt), closed: Date.parse(item.closesAt) <= this.now(), hoursLeft: Math.max(0, hoursLeft) };
  }

  state() {
    const byDate = (a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt);
    return {
      now: new Date(this.now()).toISOString(),
      visitorTimeZone: this.zone,
      deadlines: DEADLINES.map((d) => this.#describe(d)).sort(byDate),
      plan: this.plan.map((d) => this.#describe(d)).sort(byDate),
    };
  }

  add(id, hoursNeeded) {
    const found = DEADLINES.find((d) => d.id === id);
    if (!found) return refuse('That deadline is not on this page.');
    return this.#put({ id, name: found.name, closesAt: found.closesAt, hoursNeeded });
  }

  addOwn(name, localTime, hoursNeeded) {
    const title = String(name ?? '').trim().slice(0, 80);
    if (!title) return refuse('Give it a name.');
    const closesAt = this.#fromLocal(localTime);
    if (!closesAt) return refuse('That is not a real date and time. Write it like 2027-01-20T17:00.');
    const id = `own-${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}-${closesAt.slice(0, 16)}`;
    return this.#put({ id, name: title, closesAt, hoursNeeded, own: true });
  }

  remove(id) {
    if (!this.plan.some((i) => i.id === id)) return refuse('That is not in the plan.');
    this.plan = this.plan.filter((i) => i.id !== id);
    return this.#changed();
  }

  /** Does everything fit? Work on whatever closes first, and see where the hours run out. */
  check(hoursPerDay) {
    if (!(hoursPerDay > 0 && hoursPerDay <= 24)) return refuse('Hours a day must be more than 0 and at most 24.');
    const open = this.state().plan.filter((i) => !i.closed);
    if (!open.length) return refuse('There is nothing open in the plan yet.');
    let needed = 0;
    const steps = open.map((item) => {
      needed += item.hoursNeeded;
      const available = ((Date.parse(item.closesAt) - this.now()) / (24 * HOUR)) * hoursPerDay;
      const short = Math.max(0, Math.ceil((needed - available) * 10) / 10);
      return { id: item.id, name: item.name, closesForVisitor: item.closesForVisitor, hoursNeededByThen: needed, hoursAvailableByThen: Math.floor(available * 10) / 10, hoursShort: short };
    });
    return { ok: true, hoursPerDay, fits: steps.every((s) => s.hoursShort === 0), firstProblem: steps.find((s) => s.hoursShort > 0) ?? null, steps };
  }

  #put(item) {
    if (!(item.hoursNeeded > 0 && item.hoursNeeded <= 500)) return refuse('Hours of work must be more than 0 and at most 500.');
    if (Date.parse(item.closesAt) <= this.now()) return refuse('That deadline has already passed.');
    const rest = this.plan.filter((i) => i.id !== item.id);
    if (rest.length >= MAX_ITEMS) return refuse(`The plan is full at ${MAX_ITEMS} items.`);
    this.plan = [...rest, item];
    return this.#changed();
  }

  /** A wall-clock time in the visitor's zone, as UTC. Null when the clock never shows it. */
  #fromLocal(text) {
    if (!LOCAL_TIME.test(text ?? '')) return null;
    const shown = (ms) => {
      const p = Object.fromEntries(this.forClock.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
      return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
    };
    const wanted = Date.parse(`${text}Z`);
    if (Number.isNaN(wanted)) return null;
    for (const around of [wanted - 14 * HOUR, wanted + 14 * HOUR]) {
      const offset = Date.parse(`${shown(around)}Z`) - around;
      if (shown(wanted - offset) === text) return new Date(wanted - offset).toISOString();
    }
    return null;
  }
}

let shared;
/** One board for the page and its assistant. */
export const board = () => (shared ??= new Board({ storage: globalThis.localStorage ?? null }));
