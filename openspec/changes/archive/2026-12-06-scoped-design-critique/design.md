The official CLI selects providers and installation scope. Its 4.13.2 project skill contains one dispatcher. Shape references new-work, and web critique requires the detector and live inspection. The historical split skills at 8531503f2 also invoke the shared Impeccable context and npm detector. Project registration alone cannot limit these capabilities.

This explicit alternative runs a derived shape rubric and a Nereus screenshot review in separate stateless local inference requests. The trusted host sends explicit project files as data. The server must be an owner-operated inference service with no agent or tool execution. Do not point it at an agent or paid API proxy. The client addresses IPv4 loopback only, rejects redirects, passes no credentials and dispatches no tools. No external skill is registered in either harness.

The three-file package in design/assets/scoped-review carries an adapted shape from pbakaus/impeccable cli-v4.13.2, commit 179c3919db60d1b097268e241c96cd198698a929, plus the upstream Apache license and third-party notices. Phase 2 is replaced with a decision on the supplied evidence; there are no external runtime references. Visual assessment is authored by Nereus. The runner pins every file, stages an exact copy and invokes SkillSpector and the existing scan gate. Its remaining dependencies are Node 22 standard libraries and the local trusted vision service. Each successful response is stored verbatim next to its scan; the round names both the requested model and the model reported by inference.

## Distribution and runtime

| File in the scanned package | Origin | SHA-256 |
|---|---|---|
| SKILL.md | Adaptation of the upstream Shape playbook and a Nereus screenshot assessment | 89fce76f417b3f929ed55bc5d3f9438d858c58e1de57b00e5f16381ab3911a1e |
| LICENSE | Upstream Apache License 2.0 verbatim | 02bb8c3b4e70190e3986c0404ad2fd8d639b4f534252d82379cc1b502b6d1812 |
| NOTICE.md | Complete upstream notices verbatim | 01bf53e5d24d64e19e9e1c33b24c37cef0d314323df7bf678c6ba22d4528a115 |

The upstream input is `skill/reference/shape.md`, SHA-256 `a55f016c046cb6a27c55bd7f346375aeb506a755c4fbca19a5f92dbd42309c23`. Nereus adapts the interview to the supplied brief and replaces the new-work handoff. The original notices describe components of the full distribution. The scoped runtime reads only the rubric. [Upstream source](https://github.com/pbakaus/impeccable/tree/179c3919db60d1b097268e241c96cd198698a929)

Nereus supplies the trusted runner, feedback axes and parser, executable lookup, project ledger and scan gate. Runtime prerequisites are Node 22+, an independently installed SkillSpector 2.13.7 or 2.13.9 on PATH outside the project, and an owner-operated OpenAI-compatible vision inference service. The latter must accept screenshots and structured JSON replies without tools or paid forwarding. Port and model must be supplied explicitly. On Windows use the native SkillSpector executable. A project lock serializes ledger writes; an interrupted write can leave a lock file. After confirming no writer is active, remove only that ledger lock and rerun the phase.

## Audit scope

Official 4.13.2 had 14 HIGH findings in a clean project. Applying the seven previously reviewed fingerprints with 2.13.9 left seven blocking findings. The scoped package is audited independently on every run without a baseline. The host skill CI uses its existing 2.13.7 policy. Of its document-source fingerprints, only six previously reviewed HIGH locations were rebound after comparing the actual findings, source snippets, and referenced code against main:

- Design's note on blocking axes references the byte-identical legacy feedback CLI. SHA-256 `30d63712b7c0adb120f23b45108757703205952d98d04c4e000d3079f76c3998`.
- Setup's existing detect command still references the identical detect implementation. Its four unchanged settings references are the optional status line, autocompact, MCP toggle, and Codex setup instructions. The scoped runner uses none of them.

The new runner has no parser coverage exception in the host skill scan. Network warnings correspond to the operator-selected loopback inference endpoint. The installation and runtime package use no suppressions.
