const test = require('node:test');
const assert = require('node:assert/strict');

const {
  NOTIFICATION_TYPES,
  ADMIN_EVENT_TYPES,
  eventContent,
  isAdminEventType,
  normalizeEventType,
  validateCreateEventRequest,
} = require('../src/modules/notifications/notificationService');

const report = {
  report_id: 'REP-001',
  resident_id: 'RES-001',
  admin_response: 'Please keep the area clear.',
};

test('server owns every required report notification message', () => {
  assert.deepEqual(
    Object.values(NOTIFICATION_TYPES),
    [
      'PERSONNEL_ASSIGNED',
      'PERSONNEL_UNASSIGNED',
      'CLEANING_STARTED',
      'ADMIN_RESPONSE_UPDATED',
      'REPORT_DENIED',
      'REPORT_COMPLETED',
      'NEW_REPORT',
      'AWAITING_APPROVAL',
      'REPORT_DUPLICATE',
    ]
  );

  // The duplicate copy must not read as a rejection: a resident whose report
  // matched an existing one still deserves to know why it was not processed.
  const duplicate = eventContent(NOTIFICATION_TYPES.REPORT_DUPLICATE, report);
  assert.equal(duplicate.title, 'Report Update');
  assert.match(duplicate.message, /duplicate/i);
  assert.doesNotMatch(duplicate.message, /rejected/i);
  assert.match(duplicate.message, /already been submitted/i);

  for (const type of Object.values(NOTIFICATION_TYPES)) {
    const content = eventContent(type, report);
    assert.ok(content.title.length > 0);
    assert.match(content.message, /REP-001/);
  }
});

// Phase 3A — NEW_REPORT and AWAITING_APPROVAL are the administrator-facing
// events; every other type is still delivered to the resident who owns the report.
test('only the administrator events are addressed to administrators', () => {
  assert.deepEqual(ADMIN_EVENT_TYPES, ['NEW_REPORT', 'AWAITING_APPROVAL']);
  assert.equal(isAdminEventType('NEW_REPORT'), true);
  assert.equal(isAdminEventType('AWAITING_APPROVAL'), true);

  for (const type of Object.values(NOTIFICATION_TYPES).filter(
    (value) => value !== 'NEW_REPORT' && value !== 'AWAITING_APPROVAL'
  )) {
    assert.equal(isAdminEventType(type), false);
  }
});

test('NEW_REPORT content is server-authored and names the report', () => {
  const content = eventContent('NEW_REPORT', report);
  assert.equal(content.title, 'New Report Submitted');
  assert.match(content.message, /resident submitted a new report/i);
  assert.match(content.message, /REP-001/);
});

test('AWAITING_APPROVAL content tells the admin the work needs a decision', () => {
  const content = eventContent('AWAITING_APPROVAL', report);
  assert.equal(content.title, 'Cleaning Awaiting Approval');
  assert.match(content.message, /waiting for your approval/i);
  assert.match(content.message, /REP-001/);
});

test('admin event endpoint accepts only reportId and type', () => {
  assert.deepEqual(
    validateCreateEventRequest({ reportId: 'REP-001', type: 'report_denied' }),
    { reportId: 'REP-001', type: 'REPORT_DENIED' }
  );

  assert.throws(
    () => validateCreateEventRequest({
      reportId: 'REP-001',
      type: 'REPORT_DENIED',
      residentId: 'RES-OTHER',
      title: 'Client title',
      message: 'Client message',
    }),
    /server-owned/
  );
});

test('unsupported client event types are rejected', () => {
  assert.throws(() => normalizeEventType('NOT_A_REAL_EVENT'), /supported/);
});
