import { board } from './board.js';

const $ = (id) => document.getElementById(id);
const store = board();

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function left(item) {
  if (item.closed) return ['Closed', ''];
  return item.hoursLeft >= 48 ? [String(Math.floor(item.hoursLeft / 24)), 'days'] : [String(item.hoursLeft), item.hoursLeft === 1 ? 'hour' : 'hours'];
}

function say(result) {
  $('message').textContent = result.ok ? '' : result.reason;
}

function row(item, inPlan) {
  const li = el('li');
  const [number, unit] = left(item);
  const count = el('p', undefined, 'count');
  count.append(el('strong', number), ` ${unit}`);
  const body = el('div');
  const title = el('h3');
  if (item.source) {
    const link = el('a', item.name);
    link.href = item.source;
    title.append(link);
  } else title.textContent = item.name;
  body.append(title, el('p', `${item.organiser ? `${item.organiser}. ` : ''}Closes ${item.closesForVisitor}.`));
  if (item.secondHand) body.append(el('p', item.secondHand, 'doubt'));
  const button = el('button', inPlan ? 'Remove' : 'Add to my plan');
  button.type = 'button';
  button.setAttribute('aria-label', `${button.textContent}: ${item.name}`);
  if (inPlan) {
    body.append(el('p', `${item.hoursNeeded} hours of work`));
    button.onclick = () => say(store.remove(item.id));
  } else {
    button.disabled = item.closed;
    button.onclick = () => say(store.add(item.id, Number($('hours').value)));
  }
  li.append(count, body, button);
  return li;
}

function draw() {
  const { deadlines, plan, visitorTimeZone } = store.state();
  $('zone').textContent = visitorTimeZone;
  const planned = new Set(plan.map((i) => i.id));
  $('deadlines').replaceChildren(...deadlines.filter((d) => !planned.has(d.id)).map((d) => row(d, false)));
  $('plan').replaceChildren(...plan.map((d) => row(d, true)));
  $('empty').hidden = plan.length > 0;
  $('verdict').hidden = plan.length === 0;
  const result = store.check(Number($('per-day').value));
  $('verdict').textContent = !result.ok ? result.reason
    : result.fits ? 'It all fits.'
    : `It does not fit. You are ${result.firstProblem.hoursShort} hours short by ${result.firstProblem.name}.`;
}

$('own').addEventListener('submit', (event) => {
  event.preventDefault();
  const result = store.addOwn($('own-name').value, $('own-time').value, Number($('own-hours').value));
  say(result);
  if (result.ok) event.target.reset();
});
$('per-day').addEventListener('input', draw);
store.onChange(draw);
draw();
setInterval(draw, 60_000);
