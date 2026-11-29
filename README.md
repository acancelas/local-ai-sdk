# Local AI SDK

Version 0.1.0 — experimental developer preview. Shared contract for Local AI by Alejandro Cancelas.

Node.js 22+; no npm dependencies. Clone as a sibling of the harness and modules. This is a source-checkout workflow, not an npm registry package. All modules are trusted local code; a manifest is **not** a sandbox.

```sh
git clone https://github.com/acancelas/local-ai-sdk.git
cd local-ai-sdk
node --test
```

## API

- `validateModel(name)`: explicit local model tag (cloud-named tags rejected).
- `validateMessages(messages)`: text messages, bounded length, roles system/user/assistant.
- `validateManifest(manifest)`: version 0.1.0 contract and declared capabilities.
- `createClient(token)`: client for the harness on 127.0.0.1:4178. Read the current session token in the harness terminal and set LOCAL_AI_TOKEN in your own shell. Never commit it.
- `requestLocal`: direct HTTP to fixed loopback ports and known paths; no external endpoint or redirect support.

```js
import { createClient } from "../local-ai-sdk/index.mjs";
const ai = createClient();
console.log(await ai.models());
const result = await ai.chat("qwen3:4b", [{role:"user",content:"Summarise this synthetic example."}]);
console.log(result.content);
```

See [harness](https://github.com/acancelas/local-ai-harness) and [chat example](https://github.com/acancelas/local-ai-module-chat). Version manifests are descriptive; no automatic installation or enforcement. The host OS must enforce access/egress policies. No credentials, real client data, or model weights belong in this repository.

Licensing: Apache-2.0 proposed for original source, pending explicit owner approval; no open-source license grant has been applied by this initial commit. Dependencies and model weights keep their own terms.
