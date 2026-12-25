const schemas = require('./commands.schema.json');

function validateCommand(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid workspace command');
  const schema = Object.hasOwn(schemas, input.action) ? schemas[input.action] : undefined;
  if (!schema) return input;
  const legacy = input.version === undefined;
  const command = { ...input, version: legacy ? 1 : input.version };
  if (!legacy && Object.keys(command).some(key => !Object.hasOwn(schema.properties, key))) throw new Error('Unknown command field');
  for (const key of schema.required) if (command[key] === undefined) throw new Error('Missing command field: ' + key);
  for (const [key, rule] of Object.entries(schema.properties)) {
    const value = command[key];
    if (value === undefined) continue;
    if (rule.const !== undefined && value !== rule.const || rule.enum && !rule.enum.includes(value) ||
        rule.type && (typeof value !== rule.type || value === null || Array.isArray(value)) ||
        rule.minLength && value.length < rule.minLength || rule.maxLength && value.length > rule.maxLength ||
        rule.pattern && !new RegExp(rule.pattern).test(value)) throw new Error('Invalid command field: ' + key);
  }
  return command;
}
module.exports = { validateCommand };
