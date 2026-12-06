# design-feedback Specification

## Purpose
Define how a project can obtain independent design feedback and verify the evidence used to complete design work.

## Requirements

### Requirement: Scoped design critique
Nereus SHALL run a reviewed shape or rendered-image critique against supplied project inputs only when the pinned package passes the external skill gate. Each inference SHALL have independent messages, no tools and no execution of model output. Finish SHALL verify the new report digest and continue supporting historical rounds.

#### Scenario: Model failure
- **WHEN** a scan, input check or model response fails
- **THEN** the command exits unsuccessfully without recording a successful round
