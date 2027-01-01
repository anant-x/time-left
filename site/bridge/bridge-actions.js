// What other agent sites may read: the public list of deadlines. Never the visitor's plan.
import { Board } from '../js/board.js';

export function registerActions(actions) {
  actions.register({
    name: 'get_deadlines',
    description: 'Read the time now and every deadline on the page, with its source link and when it was checked. Changes nothing.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: ['*'],
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: () => {
      const { plan, ...publicPart } = new Board().state();
      return publicPart;
    },
  });
}
