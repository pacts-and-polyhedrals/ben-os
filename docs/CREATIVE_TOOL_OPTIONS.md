# No-cost tool options for B.E.N. development

Developer intake, December 8, 2026. Open-source code is not the same as free hosted
usage, consent to process data or permission to redistribute model weights.
None of the alternatives below has been installed, enabled or given member data.

| Option | Why consider it | Decision and data boundary |
| --- | --- | --- |
| [ONNX Runtime GenAI](https://github.com/microsoft/onnxruntime-genai), [MIT code license](https://github.com/microsoft/onnxruntime-genai/blob/main/LICENSE) | An alternative for local Windows inference if repeatable speed or power measurements justify it. The [Windows ML integration guide](https://github.com/MicrosoftDocs/windows-ai-docs/blob/docs/docs/new-windows-ml/run-genai-onnx-models.md) marks its path as preview. | Keep llama.cpp as the tested route. Compare only after confirming compatible hardware, model terms, exact versions and a local-only network path. No need to run two engines continuously. |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp), MIT code license | Optional local transcription could make a creator's own spoken sketch notes easier to turn into text. Supports Windows and local inference. | Not part of the founder pilot. If approved later, try a synthetic or expressly consented clip, with recording/storage controls and manual accuracy checks in both languages. No ambient recording, participant calls, private chat, crisis triage or audio uploads. |
| [Promptfoo](https://github.com/promptfoo/promptfoo), MIT code license | A possible evaluator when maintainer workload exceeds the existing Node runner; not a substitute for reading actual replies. | Defer. Its [data path FAQ](https://github.com/promptfoo/promptfoo/blob/main/site/docs/faq.md) distinguishes local runs from telemetry and optional hosted features. Do not present defaults as an offline guarantee, use hosted graders, or import private prompts. Require a demonstrated local-only route before a trial. |

## What would change the decision

1. Keep the verified Node + llama.cpp comparison and the isolated founder pilot
   distinct. Preserve exact inputs, no human-worth score and independent
   review of the actual English and Spanish responses.
2. Only trial a second tool for a concrete unmet need. Start with synthetic
   input, pin code and weights, record consent/storage/egress separately, and
   compare with the current baseline before adding it as a dependency.
3. Report a useful outcome, e.g. better Spanish transcription on a small test
   clip or lower latency at similar answer quality, not a list of installs.
   Do not open access, change billing or transfer participant material.
