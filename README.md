# Ciwidey Tour Agent

An open agentic website for the Open Agentic Web Challenge: a small tour service
from Terminal Soreang to Ciwidey, West Java, whose website ships its own
multi-agent network that runs in the visitor's browser.

- `agent-manifest.json` publishes the `ciwidey_tour` network.
- `ciwidey_tour.network.json` is the portable agent graph (front guide,
  route planner, budget advisor) in the Neuro SAN data model.
- `runtime.js` is a small open-source browser runtime: OpenAI-compatible
  tool loop, sub-agent delegation, grounded site actions, bring-your-own-key
  settings, and visitor confirmation before the one irreversible action.
- Other agent sites can load this network by its URL; the visitor's key is
  sent only to the router they choose.

Prices are demo estimates. MIT license.
