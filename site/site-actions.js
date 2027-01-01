// The page's own operations, as actions the agents can call. The rules stay in js/board.js.
import { board } from './js/board.js';
import { DEADLINES } from './js/deadlines.js';

const hoursNeeded = { type: 'number', minimum: 0.1, maximum: 500, description: 'Hours of work the visitor says it needs. Ask, do not guess.' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

export function registerActions(actions) {
  actions.register({
    name: 'get_deadlines',
    description: 'Read the time now, the visitor’s time zone, every deadline on the page with its source link and when it was checked, and the visitor’s plan. Call it before answering about any deadline or the plan.',
    effect: 'read',
    inputSchema: object({}),
    execute: () => board().state(),
  });
  actions.register({
    name: 'check_plan',
    description: 'Work out whether everything in the plan fits, given hours of work a day, and which deadline is the first to fail. Changes nothing.',
    effect: 'read',
    inputSchema: object({ hoursPerDay: { type: 'number', minimum: 0.1, maximum: 24, description: 'Hours the visitor can work each day. Ask, do not guess.' } }),
    execute: ({ hoursPerDay }) => board().check(hoursPerDay),
  });
  actions.register({
    name: 'add_to_plan',
    description: 'Put one of the page’s deadlines in the plan, or change its hours. Call it only when the visitor asks. Remove undoes it.',
    effect: 'write',
    inputSchema: object({ id: { type: 'string', enum: DEADLINES.map((d) => d.id), description: 'Id from website_get_deadlines.' }, hoursNeeded }),
    execute: ({ id, hoursNeeded: hours }) => board().add(id, hours),
  });
  actions.register({
    name: 'add_own_deadline',
    description: 'Put the visitor’s own deadline in the plan. Call it only when the visitor asks and has given the name, the day and the hour. Remove undoes it.',
    effect: 'write',
    inputSchema: object({
      name: { type: 'string', minLength: 1, maxLength: 80, description: 'What it is.' },
      localTime: { type: 'string', minLength: 16, maxLength: 16, description: 'When it closes, in the visitor’s time zone, like 2027-01-20T17:00.' },
      hoursNeeded,
    }),
    execute: ({ name, localTime, hoursNeeded: hours }) => board().addOwn(name, localTime, hours),
  });
  actions.register({
    name: 'remove_from_plan',
    description: 'Take one item out of the plan. Call it only when the visitor asks.',
    effect: 'write',
    inputSchema: object({ id: { type: 'string', minLength: 1, maxLength: 200, description: 'Id from the plan in website_get_deadlines.' } }),
    execute: ({ id }) => board().remove(id),
  });
}
