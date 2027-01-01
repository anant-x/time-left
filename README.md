# Time Left

**Hackathon deadlines in your own time, and an agent that tells you whether the work fits.**

A page lists deadlines, each with a link to where it came from and a note when the source is second-hand. Put some in a
plan, say how many hours a day you can work, and it tells you which one you will miss first. You can click, or ask the
assistant. Both use the same rules, so they cannot disagree.

**Live: https://anant-x.github.io/time-left/**

Built for Cognizant's Open Agentic Web Challenge with Claude Code.

## Run it

Node 22 or later. Nothing to install.

```bash
npm test
npm run serve       # http://localhost:8080
```

The page works without a key. The assistant needs your own key from an AI provider, typed into the page. It is saved in
your browser and sent to that provider only.

## How it works

Two agents run in the visitor's browser. There is no server.

| Agent | Can use |
|---|---|
| `deadline_guide`, the one you talk to | read the deadlines, add, add your own, remove, ask `plan_checker` |
| `plan_checker` | the page's own "does it fit" check. It does no arithmetic itself |

They are described as data in [`site/time_left.hocon`](site/time_left.hocon). Another agent site may read the public
deadlines through the bridge. It never sees your plan.

| Path | What |
|---|---|
| `site/js/board.js` | all the rules: time zones, the plan, whether it fits |
| `site/site-actions.js` | the same rules, offered to the agents |
| `site/runtime/`, `tools/`, `tests/official/`, `site/assistant.css`, most of `site/site.js` | Cognizant AI Lab's, from [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) at `e6dff3d`, Apache-2.0. Colours, the greeting and the dialogs were changed in the last two |

After editing the `.hocon` or the manifest, run `npm run build`.

## Results

1 January 2027, Linux, Node 22.24.

- `npm test`: 14 tests, 14 passed. One of them compares the "does it fit" check with working through the days hour by hour,
  on 2,000 random plans.
- Cognizant's own judging script, on this computer, with a scripted model: **PASS**. No failures, one reminder that the
  published site must use https, and one that "remove" can sound final. Here it can be undone.
- The script's last step sends one request to a real model. The machine used here blocks that provider, so the full run ends
  "nothing failed, but couldn't make its one real model request". Cognizant's own example site ends the same way here.
- **No real AI model has answered on this page yet.**

## Limits

- The dates were typed in on 1 January 2027 and do not update themselves.
- The check assumes you work the same hours every day and always on what closes first.
- It sends no reminders and submits nothing.

MIT, except the parts named above.
