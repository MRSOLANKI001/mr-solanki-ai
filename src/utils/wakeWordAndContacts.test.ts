import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeContacts,
  parseVCardContacts,
  parseWakeWordPhrase,
} from './wakeWordAndContacts';
import type { SavedContact } from '../types/chat';

test('parseWakeWordPhrase triggers on English, Gujarati, Hindi, and custom app name wake words', () => {
  const direct = parseWakeWordPhrase('Mr Solanki');
  assert.equal(direct.triggered, true);
  assert.equal(direct.commandAfterWake, '');

  const inlineCmd = parseWakeWordPhrase('Hey Mr Solanki Papa ne call kar');
  assert.equal(inlineCmd.triggered, true);
  assert.equal(inlineCmd.commandAfterWake, 'Papa ne call kar');

  const gujarati = parseWakeWordPhrase('મિસ્ટર સોલંકી YouTube khol');
  assert.equal(gujarati.triggered, true);
  assert.equal(gujarati.commandAfterWake, 'YouTube khol');

  const hindi = parseWakeWordPhrase('मिस्टर सोलंकी कॉल करो');
  assert.equal(hindi.triggered, true);
  assert.equal(hindi.commandAfterWake, 'कॉल करो');

  const custom = parseWakeWordPhrase('Hey Royal Jarvis open maps', 'Royal Jarvis');
  assert.equal(custom.triggered, true);
  assert.equal(custom.commandAfterWake, 'open maps');

  const helloOnly = parseWakeWordPhrase('Hello');
  assert.equal(helloOnly.triggered, true);
  assert.equal(helloOnly.commandAfterWake, '');

  const helloCmd = parseWakeWordPhrase('Hello YouTube khol');
  assert.equal(helloCmd.triggered, true);
  assert.equal(helloCmd.commandAfterWake, 'YouTube khol');

  const guHello = parseWakeWordPhrase('હેલો પાપા ને કોલ કર');
  assert.equal(guHello.triggered, true);
  assert.equal(guHello.commandAfterWake, 'પાપા ને કોલ કર');

  const hiHello = parseWakeWordPhrase('हेलो आज का मौसम बताओ');
  assert.equal(hiHello.triggered, true);
  assert.equal(hiHello.commandAfterWake, 'आज का मौसम बताओ');

  const nonWake = parseWakeWordPhrase('What is the weather in Surat?');
  assert.equal(nonWake.triggered, false);
});

test('parseVCardContacts extracts contacts from standard Android/iOS .vcf files', () => {
  const sampleVcf = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Papa',
    'TEL;TYPE=CELL:+91 98765 43210',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:2.1',
    'N:Solanki;Manoj;;;',
    'TEL;CELL:9123456789',
    'END:VCARD',
  ].join('\r\n');

  const parsed = parseVCardContacts(sampleVcf);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { name: 'Papa', phone: '+919876543210' });
  assert.deepEqual(parsed[1], { name: 'Manoj Solanki', phone: '9123456789' });
});

test('mergeContacts deduplicates by name and phone number cleanly', () => {
  const existing: SavedContact[] = [
    { id: 'c1', name: 'Papa', phone: '9876543210' },
  ];
  let seq = 2;
  const { merged, addedCount } = mergeContacts(
    existing,
    [
      { name: 'Papa', phone: '+91 9876543210' },
      { name: 'Mummy', phone: '9988776655' },
    ],
    () => `c${seq++}`
  );
  assert.equal(merged.length, 2);
  assert.equal(addedCount, 1);
  assert.equal(merged[0].phone, '+919876543210');
  assert.equal(merged[1].name, 'Mummy');
});
