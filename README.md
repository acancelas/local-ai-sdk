# Local AI SDK

Version 0.2.0, experimental developer preview. Optional client and module contract for [Local AI Harness](https://github.com/acancelas/local-ai-harness). The core itself does not depend on this repository. No npm dependencies; Node.js 22+.

Clone next to the CLI module checkout. Run `node --test`. Use the session token printed by a native harness in a trusted local shell, never in Git or a shared terminal.

```js
import { createClient } from "../local-ai-sdk/index.mjs";
const ai = createClient();
const result = await ai.chat(undefined, [{role:"user",content:"Summarise this synthetic example."}]);
console.log(result.content);
```

Undefined model selects the active registered GGUF; explicit IDs are chosen by the operator (e.g. qwen3-4b-q4), not Ollama tags. The SDK performs HTTP only to 127.0.0.1:4178. Use `infer({messages,schema,modelSha256,temperature,maxTokens,seed})` for structured requests. The harness independently validates the supported schema subset and output. A module remains responsible for task-specific correctness.

The optional `createServiceClient(keyFile)` is server-side only, for a trusted Docker network with service DNS local-ai-harness and a separate key file. It has no model-list endpoint; use status to identify the active model. `configuredClient()` selects it only if LOCAL_AI_SERVICE_KEY_FILE is explicitly set. No generic remote URL, redirects or fallback.

Browser modules use same-origin fetch directly and the token injected into their manifest-declared HTML; never expose service credentials in browser code. See [module contract](https://github.com/acancelas/local-ai-harness/blob/main/docs/modules.md). The schema describes metadata; the core performs additional checks (safe paths, actual assets, hashes). A manifest is not a sandbox.

Breaking changes from 0.1.0: no Ollama tag dependency, no fixed list of module capabilities, no hardcoded module lookup. Use matching 0.2.0 core and module versions. Apache-2.0 is a proposed license pending owner approval; upstream terms are independent.

## Optional browser connector (web-v1)

Import `createBrowserConnector` from `browser.mjs` into an authorized HTTPS application. Use only after the matching Harness connector is reviewed and enabled locally. Trigger health/pair from a user click; retain the client only in memory. Display the returned code, then let the user approve the requested scopes in local Explorer and explicitly claim. No internal Harness key, cookie, arbitrary endpoint or automatic fallback. Call disconnect when leaving a business context; if unreachable, revoke locally or wait for expiry. Do not feed real confidential data from an Internet-hosted page; its scripts can read inputs and outputs. A module launch request does not transfer documents or grant export. Run `node --test` and real HTTPS browser tests before activation.
