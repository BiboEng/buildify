import { textParts } from './text-parts';

/** Links in square brackets, so a test reads like the message it is about. */
const marked = (body: string) =>
  textParts(body)
    .map(({ text, url }) => (url ? `[${text}]` : text))
    .join('');

it.each([
  ['No links here.', 'No links here.'],
  ['https://example.com', '[https://example.com]'],
  [
    'See https://github.com/example/arm. It works!',
    'See [https://github.com/example/arm]. It works!',
  ],
  [
    'Two: https://a.example and https://b.example',
    'Two: [https://a.example] and [https://b.example]',
  ],
  ['(from https://example.com/a?b=c#d)', '(from [https://example.com/a?b=c#d])'],
  ['https://example.com/Arm_(robot)', '[https://example.com/Arm_(robot)]'],
])('finds the links in %p', (body, expected) => {
  expect(marked(body)).toBe(expected);
});

it.each([
  'http://example.com',
  'javascript:alert(1)',
  'https://bank.example@evil.example',
  'https://localhost/admin',
  'https://',
])('leaves %p as text', (body) => {
  expect(marked(body)).toBe(body);
});
