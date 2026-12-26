// Reads the judgment record out of an AI's reply.

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Accepts plain JSON, or a reply with one JSON code block or one JSON object in it.
 * Throws when there is no record, or when it is unclear which one to use.
 */
export function readRecord(reply) {
  const text = reply.replace(/^\uFEFF/u, '').trim();
  const whole = parse(text);
  if (isRecord(whole)) return whole;

  const blocks = [...text.matchAll(/```[a-z]*\s*\n([\s\S]*?)\n\s*```/giu)]
    .map(([, body]) => parse(body)).filter(isRecord);
  if (blocks.length === 1) return blocks[0];
  if (blocks.length > 1) throw new Error('The reply contains more than one JSON block. Keep only the judgment record.');

  const object = parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  if (isRecord(object)) return object;
  throw new Error('No complete JSON record was found in the reply. It may have been cut off.');
}
