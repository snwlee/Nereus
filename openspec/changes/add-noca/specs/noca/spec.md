## ADDED Requirements
### Requirement: Optional isolated QA
Nereus SHALL preserve default routing and require explicit NOCA selection, an approved single existing isolated target and independent verification.
#### Scenario: Default
- **WHEN** no mode is specified
- **THEN** dry-run invokes no CLI
#### Scenario: Unsafe target
- **WHEN** approval, readiness or target identity cannot be established
- **THEN** block without host fallback
#### Scenario: Submitted
- **WHEN** the approved task starts
- **THEN** report unverified and retain only sanitized QA observations
