// The real runtime and the real actions, with a scripted model in place of an AI provider.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ActionRegistry } from '../site/runtime/actions.js';
import { AgentNetwork, validateNetwork } from '../site/runtime/kernel.js';
import { buildToolTable, dispatchToolCall, runAgent } from '../site/runtime/runner.js';
import { TraceBus } from '../site/runtime/trace.js';
import { registerActions } from '../site/site-actions.js';
import { registerActions as registerShared } from '../site/bridge/bridge-actions.js';
import { ScriptedModel } from './official/scripted_model.mjs';

const json = async (path) => JSON.parse(await readFile(new URL(`../site/${path}`, import.meta.url), 'utf8'));
const config = await json('time_left.network.json');
const manifest = await json('agent-manifest.json');
const network = new AgentNetwork(config, 'time_left');
const base = 'http://localhost:8080';

function context(script) {
  const actions = new ActionRegistry();
  registerActions({ register: (d) => actions.register({ base, network: 'time_left' }, d) });
  return {
    network, manifest, actions, baseOrigin: base, displayOrigin: 'localhost:8080', trace: new TraceBus(), isTop: true,
    frontMan: network.findFrontMan(), history: [], llm: new ScriptedModel(script), confirmWebsiteActions: async () => true,
  };
}
const toolsOf = async (ctx, agent) => (await buildToolTable(ctx, network.getAgentSpec(agent), [], null)).toolByName;

test('the network is valid and the front agent is the one in the manifest', () => {
  assert.deepEqual(validateNetwork(network).errors, []);
  assert.equal(network.findFrontMan(), manifest.networks[0].front_man);
});

test('each agent gets only its own tools', async () => {
  const ctx = context([]);
  assert.deepEqual([...(await toolsOf(ctx, 'plan_checker')).keys()], ['website_check_plan']);
  const front = [...(await toolsOf(ctx, 'deadline_guide')).keys()];
  assert.ok(front.includes('plan_checker') && !front.includes('website_check_plan'));
});

test('the agent reads, adds and removes through the page’s own rules', async () => {
  const ctx = context([{ tool: 'website_get_deadlines', arguments: {} }, { text: 'Six are left.' }]);
  assert.match((await runAgent(ctx, ctx.frontMan, 'What is left?', null, [])).text, /Six/);
  const tools = await toolsOf(ctx, 'deadline_guide');
  const added = await dispatchToolCall(ctx, tools.get('website_add_own_deadline'), { name: 'Far away', localTime: '2099-01-01T10:00', hoursNeeded: 2 }, null, []);
  assert.equal(added.status, 'succeeded');
  assert.equal(added.result.plan[0].name, 'Far away');
  const check = await dispatchToolCall(ctx, (await toolsOf(ctx, 'plan_checker')).get('website_check_plan'), { hoursPerDay: 1 }, null, []);
  assert.equal(check.result.fits, true);
  const gone = await dispatchToolCall(ctx, tools.get('website_remove_from_plan'), { id: added.result.plan[0].id }, null, []);
  assert.deepEqual(gone.result.plan, []);
});

test('made-up ids and wrong types never reach the page', async () => {
  const ctx = context([]);
  const add = (await toolsOf(ctx, 'deadline_guide')).get('website_add_to_plan');
  for (const args of [{ id: 'made-up', hoursNeeded: 5 }, { id: 'future-agi', hoursNeeded: -1 }, { id: 'future-agi' }]) {
    await assert.rejects(dispatchToolCall(ctx, add, args, null, []), /Invalid arguments|Missing arguments/);
  }
});

test('other sites can read the deadlines but never the plan', () => {
  const shared = [];
  registerShared({ register: (d) => shared.push(d) });
  assert.deepEqual(shared.map((d) => [d.name, d.effect]), [['get_deadlines', 'read']]);
  const result = shared[0].execute();
  assert.ok(result.deadlines.length > 0);
  assert.equal('plan' in result, false);
});
