import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSpecText } from './check-traceability.mjs';

const REQ = `# Requirements
### Requirement 1: Score
#### Acceptance Criteria
1. WHEN x THE SYSTEM SHALL y
2. THE SYSTEM SHALL z
### Requirement 2: Plan
#### Acceptance Criteria
1. THE SYSTEM SHALL plan
`;

test('valid spec passes, uncovered criterion is a warning', () => {
  const tasks = `- [ ] 1. Score\n  - [x] 1.1 Do it\n    - _Requirements: 1.1, 1.2_\n`;
  const r = checkSpecText(REQ, tasks);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, ['criterion 2.1 is not covered by any task']);
  assert.equal(checkSpecText(REQ, tasks, { strict: true }).errors.length, 1);
});

test('bare requirement number covers all its criteria', () => {
  const r = checkSpecText(REQ, `- [ ] 1. A\n  - _Requirements: 1, 2_\n`, { strict: true });
  assert.deepEqual(r.errors, []);
});

test('unknown ref, duplicate id and malformed checkbox are errors', () => {
  const tasks = `- [ ] 1. A\n  - _Requirements: 9.9_\n- [ ] 1. B\n- [?] 2. C\n`;
  const r = checkSpecText(REQ, tasks);
  assert.equal(r.errors.length, 3);
});
