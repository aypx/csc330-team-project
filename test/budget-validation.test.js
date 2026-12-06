'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {parseMoney, validateIncome, validateSignup, validEntryId, totalIncome} = require('../lib/budget-validation');

test('valid monetary inputs including minimum and maximum', () => {
  for (const [input, expected] of [['0.01', 0.01], ['25', 25], [' 15.50 ', 15.5], ['.5', 0.5], ['9999999999.99', 9999999999.99]]) {
    assert.equal(parseMoney(input), expected);
  }
});
test('reject missing, malformed, negative, excessive or sub-cent monetary inputs', () => {
  for (const input of [undefined, null, '', ' ', 'abc', '-5', '0', '0.001', '1.234', '1e3', '0x10', 'Infinity', '10000000000', ['5'], 5]) {
    assert.equal(parseMoney(input), null, String(input));
  }
});
test('expected income permits explicit zero, but not missing values', () => {
  assert.equal(parseMoney('0', {allowZero: true}), 0);
  assert.equal(parseMoney('0.00', {allowZero: true}), 0);
  for (const input of ['', ' ', undefined, '-1']) assert.equal(parseMoney(input, {allowZero: true}), null);
});
test('income description is trimmed and valid income is returned', () => {
  assert.deepEqual(validateIncome({description: ' Paycheck ', amount: '150.25'}), {description: 'Paycheck', amount: 150.25});
  assert.ok(validateIncome({description: 'x'.repeat(100), amount: '1'}));
});
test('invalid descriptions and amounts are rejected', () => {
  for (const description of ['', ' ', 'x'.repeat(101), ['paycheck'], undefined]) {
    assert.equal(validateIncome({description, amount: '1'}), null);
  }
  assert.equal(validateIncome({description: 'Paycheck', amount: '-1'}), null);
});
test('registration normalizes name and email without altering password', () => {
  assert.deepEqual(validateSignup({name: ' Student ', email: ' STUDENT@example.com ', password: ' secret12 '}), {name: 'Student', email: 'student@example.com', password: ' secret12 ', valid: true});
});
test('registration rejects invalid fields', () => {
  const good = {name: 'Student', email: 'student@example.com', password: 'secret12'};
  for (const bad of [{name: ''}, {name: 'x'.repeat(81)}, {email: 'a@@b.com'}, {email: 'a b@example.com'}, {email: 'a@b'}, {email: 'a'.repeat(250)+'@b.com'}, {password: 'short'}, {password: 'x'.repeat(129)}]) {
    assert.equal(validateSignup({...good, ...bad}).valid, false);
  }
});
test('deletion ID is a positive PostgreSQL integer', () => {
  for (const id of ['1', '2147483647']) assert.equal(validEntryId(id), true);
  for (const id of ['0', '-1', '1.1', 'abc', '2147483648', '1 OR 1=1']) assert.equal(validEntryId(id), false);
});
test('income totals have correct empty, decimal and multiple-entry outputs', () => {
  assert.equal(totalIncome([]), 0);
  assert.equal(totalIncome([{amount: '0.10'}, {amount: '0.20'}]), 0.3);
  assert.equal(totalIncome([{amount: 100.25}, {amount: 50.75}, {amount: 25}]), 176);
});
