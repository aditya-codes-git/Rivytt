const schemas = require('./commands.schema.json');

function validateValue(value, rule, field, legacy) {
  if (rule.const !== undefined && value !== rule.const || rule.enum && !rule.enum.includes(value)) throw new Error('Invalid command field: ' + field);
  if (rule.type === 'integer' || rule.type === 'number') {
    if (!Number.isFinite(value) || rule.type === 'integer' && !Number.isInteger(value) || rule.minimum !== undefined && value < rule.minimum) throw new Error('Invalid command field: ' + field);
  } else if (rule.type === 'array') {
    if (!Array.isArray(value) || value.length > rule.maxItems) throw new Error('Invalid command field: ' + field);
    value.forEach((item, index) => validateValue(item, rule.items, field + '[' + index + ']', legacy));
  } else if (rule.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid command field: ' + field);
    if (rule.properties) {
      if (!legacy && rule.additionalProperties === false && Object.keys(value).some(key => !Object.hasOwn(rule.properties, key))) throw new Error('Unknown command field in ' + field);
      for (const key of rule.required || []) if (value[key] === undefined) throw new Error('Missing command field: ' + field + '.' + key);
      for (const [key, child] of Object.entries(rule.properties)) if (value[key] !== undefined) validateValue(value[key], child, field + '.' + key, legacy);
    }
  } else if (rule.type && typeof value !== rule.type) throw new Error('Invalid command field: ' + field);
  if (rule.minLength && value.length < rule.minLength || rule.maxLength && value.length > rule.maxLength || rule.pattern && !new RegExp(rule.pattern).test(value)) throw new Error('Invalid command field: ' + field);
}

function validateCommand(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid workspace command');
  const schema = Object.hasOwn(schemas, input.action) ? schemas[input.action] : undefined;
  if (!schema) return input;
  if (schema && (input.action.startsWith('term-')||input.action.startsWith('check-')||['dev','github','delivery-decision','finish-delivery','steer','reset-thread','fork','queue','queue-submit','local-draft','review-draft'].includes(input.action)) && input.version !== 1) throw Error('Invalid command version');
  const legacy = input.version === undefined;
  if(legacy&&input.action.startsWith('goal-'))throw Error('Missing goal command version');
  // Preserve the original validation order for callers predating context command schemas.
  if (legacy && (input.action === 'context' || input.action.startsWith('context-'))) return input;
  const command = { ...input, version: legacy ? 1 : input.version };
  validateValue(command, schema, 'command', legacy);
  return command;
}
module.exports = { validateCommand };
