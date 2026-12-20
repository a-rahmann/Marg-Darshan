import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSosSmsMessage,
  executeSosAlert,
  normalizePhoneE164,
} from './sosCore';

test('normalizePhoneE164 formats Indian 10-digit and E.164 numbers', () => {
  assert.equal(normalizePhoneE164('9876543210'), '+919876543210');
  assert.equal(normalizePhoneE164('+91 98765 43210'), '+919876543210');
  assert.equal(normalizePhoneE164('invalid'), null);
});

test('buildSosSmsMessage includes sender, contact, and maps link', () => {
  const msg = buildSosSmsMessage({
    senderName: 'Asha',
    contactName: 'Ramesh',
    phoneNumber: '+919876543210',
    latitude: 17.385,
    longitude: 78.4867,
    locationLabel: 'Charminar',
  });
  assert.match(msg, /EMERGENCY SOS from Asha/);
  assert.match(msg, /needs your help/);
  assert.match(msg, /https:\/\/maps\.google\.com\/\?q=17\.385000,78\.486700/);
});

test('executeSosAlert publishes via SNS and handles invalid phone safely', async () => {
  const invalid = await executeSosAlert({
    senderName: 'Asha',
    contactName: 'Ramesh',
    phoneNumber: '123',
  });
  assert.equal(invalid.status, 'ERROR');

  let capturedPhone = '';
  let capturedMsg = '';
  const ok = await executeSosAlert(
    {
      senderName: 'Asha',
      contactName: 'Ramesh',
      phoneNumber: '9876543210',
      latitude: 17.385,
      longitude: 78.4867,
    },
    async ({ phoneNumber, message }) => {
      capturedPhone = phoneNumber;
      capturedMsg = message;
      return { messageId: 'sns-msg-123' };
    }
  );
  assert.equal(ok.status, 'SENT');
  assert.equal(ok.messageId, 'sns-msg-123');
  assert.equal(capturedPhone, '+919876543210');
  assert.match(capturedMsg, /Asha/);
});
