// A small JSON Schema validator for the subset that Parrotomy's schemas use.
// It refuses keywords it does not know, so a schema can never rely on a rule
// that is silently skipped.

const ANNOTATIONS = new Set(['$schema', '$id', '$defs', 'title', 'description']);
const KEYWORDS = new Set([
  '$ref', 'type', 'enum', 'const', 'required', 'properties', 'additionalProperties',
  'items', 'minItems', 'minLength', 'minimum', 'pattern',
]);

const typeOf = (value) => {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
};

const matchesType = (value, type) => {
  const actual = typeOf(value);
  return actual === type || (type === 'number' && actual === 'integer');
};

function resolveRef(root, ref) {
  if (!ref.startsWith('#/')) throw new Error(`Unsupported $ref: ${ref}`);
  const target = ref.slice(2).split('/').reduce((node, key) => node?.[key], root);
  if (!target) throw new Error(`Unresolved $ref: ${ref}`);
  return target;
}

/** Returns a list of { path, message }. An empty list means the value is valid. */
export function validateSchema(root, value) {
  const problems = [];
  const report = (path, message) => problems.push({ path: path || '/', message });

  const visit = (schema, node, path) => {
    for (const key of Object.keys(schema)) {
      if (!ANNOTATIONS.has(key) && !KEYWORDS.has(key)) {
        throw new Error(`Unsupported schema keyword "${key}"`);
      }
    }
    if (schema.$ref) visit(resolveRef(root, schema.$ref), node, path);

    if (schema.type) {
      const types = [schema.type].flat();
      if (!types.some((type) => matchesType(node, type))) {
        report(path, `expected ${types.join(' or ')}, found ${typeOf(node)}`);
        return;
      }
    }
    if ('const' in schema && node !== schema.const) report(path, `must be ${JSON.stringify(schema.const)}`);
    if (schema.enum && !schema.enum.includes(node)) {
      report(path, `must be one of ${schema.enum.join(', ')}`);
    }
    if (typeof node === 'string') {
      if (schema.minLength && node.trim().length < schema.minLength) report(path, 'must not be empty');
      if (schema.pattern && !new RegExp(schema.pattern, 'u').test(node)) report(path, `has an invalid format: ${JSON.stringify(node)}`);
    }
    if (typeof node === 'number' && 'minimum' in schema && node < schema.minimum) {
      report(path, `must be at least ${schema.minimum}`);
    }
    if (Array.isArray(node)) {
      if (node.length < (schema.minItems ?? 0)) report(path, `needs at least ${schema.minItems} item(s)`);
      if (schema.items) node.forEach((item, index) => visit(schema.items, item, `${path}/${index}`));
    } else if (typeOf(node) === 'object') {
      for (const key of schema.required ?? []) {
        if (!Object.hasOwn(node, key)) report(path, `is missing "${key}"`);
      }
      for (const [key, child] of Object.entries(node)) {
        const known = schema.properties && Object.hasOwn(schema.properties, key);
        if (known) visit(schema.properties[key], child, `${path}/${key}`);
        else if (schema.additionalProperties === false) report(path, `has an unknown field "${key}"`);
        else if (typeof schema.additionalProperties === 'object') visit(schema.additionalProperties, child, `${path}/${key}`);
      }
    }
  };

  visit(root, value, '');
  return problems;
}
